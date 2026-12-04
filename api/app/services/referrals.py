"""Referral codes, qualified referrals, milestones and reward entitlements.

The launch promo and referrals are separate. A referral qualifies when the
referred account saves its profile with a valid code and then saves a completed
scan. Milestones stack at 2, 4, 6, 8 and 10 qualified referrals.

Rewards are claimed by the user, then auto-applied by the payment initializer:
free recipes first, then the highest available discount. A reserved reward is
released automatically after 30 minutes if the checkout is abandoned.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import threading
from uuid import uuid4

from . import entitlements as store
from ..config import get_settings

settings = get_settings()

MAX_QUALIFIED_REFERRALS = 10
RESERVATION_MINUTES = 30
FRIEND_DISCOUNT_NGN = 200
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

MILESTONES = (
    {
        "milestone": 2,
        "title": "Glow Starter",
        "reward_type": "discount",
        "amount_ngn": 500,
        "quantity": 1,
        "vendor_discount_pct": 0,
    },
    {
        "milestone": 4,
        "title": "Routine Regular",
        "reward_type": "discount",
        "amount_ngn": 1000,
        "quantity": 1,
        "vendor_discount_pct": 0,
    },
    {
        "milestone": 6,
        "title": "Ingredient Insider",
        "reward_type": "free_recipe",
        "amount_ngn": 2000,
        "quantity": 1,
        "vendor_discount_pct": 5,
    },
    {
        "milestone": 8,
        "title": "Skin Curator",
        "reward_type": "free_recipe",
        "amount_ngn": 2000,
        "quantity": 1,
        "vendor_discount_pct": 10,
    },
    {
        "milestone": 10,
        "title": "Glow Alchemist",
        "reward_type": "free_recipe",
        "amount_ngn": 2000,
        "quantity": 2,
        "vendor_discount_pct": 15,
    },
)
MILESTONE_BY_NUMBER = {item["milestone"]: item for item in MILESTONES}

_lock = threading.RLock()
_memory_codes: dict[str, str] = {}
_memory_referrals: dict[str, dict[str, object]] = {}
_memory_rewards: dict[tuple[str, int], dict[str, object]] = {}


def reset_referrals() -> None:
    """Test helper; clears the process-local referral store only."""
    with _lock:
        _memory_codes.clear()
        _memory_referrals.clear()
        _memory_rewards.clear()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value) -> str | None:
    return value.isoformat() if value else None


def hash_context(value: str | None) -> str | None:
    raw = (value or "").strip()
    if not raw:
        return None
    salted = f"{settings.referral_hash_salt}:{raw}".encode("utf-8")
    return hashlib.sha256(salted).hexdigest()


def _new_referral_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(7))


def _new_vendor_code(milestone: int) -> str:
    return f"SKIN{milestone}-{''.join(secrets.choice(CODE_ALPHABET) for _ in range(6))}"


def _code_for(uid: str) -> str | None:
    with _lock:
        return _memory_codes.get(uid)


def _find_memory_referrer(code: str) -> str | None:
    for uid, value in _memory_codes.items():
        if value == code:
            return uid
    return None


def _reward_from_row(row) -> dict[str, object]:
    return {
        "id": str(row[0]),
        "milestone": int(row[1]),
        "title": row[2],
        "reward_type": row[3],
        "amount_ngn": int(row[4]),
        "quantity": int(row[5]),
        "uses_remaining": int(row[6]),
        "vendor_discount_pct": int(row[7]),
        "vendor_code": row[8],
        "status": row[9],
        "recipe_id": str(row[10]) if row[10] else None,
        "claimed_at": _iso(row[11]),
    }


def ensure_referral_code(firebase_uid: str) -> str:
    if not store._db_enabled():
        with _lock:
            if firebase_uid not in _memory_codes:
                _memory_codes[firebase_uid] = _new_referral_code()
            return _memory_codes[firebase_uid]

    with store._connect() as connection:
        store._ensure_schema(connection)
        row = connection.execute(
            "select referral_code from users where firebase_uid = %s",
            (firebase_uid,),
        ).fetchone()
        if row and row[0]:
            return str(row[0])
        for _ in range(8):
            code = _new_referral_code()
            try:
                connection.execute(
                    """
                    update users
                    set referral_code = %s
                    where firebase_uid = %s and referral_code is null
                    """,
                    (code, firebase_uid),
                )
            except Exception as error:  # noqa: BLE001
                if error.__class__.__name__ != "UniqueViolation":
                    raise
                continue
            row = connection.execute(
                "select referral_code from users where firebase_uid = %s",
                (firebase_uid,),
            ).fetchone()
            if row and row[0]:
                return str(row[0])
    raise RuntimeError("Could not allocate a referral code.")


def record_signup_context(
    firebase_uid: str,
    ip_hash: str | None,
    ua_hash: str | None,
) -> None:
    if not ip_hash and not ua_hash:
        return
    if not store._db_enabled():
        with _lock:
            user = store._memory_users.setdefault(
                firebase_uid, {"firebase_uid": firebase_uid}
            )
            user["signup_ip_hash"] = user.get("signup_ip_hash") or ip_hash
            user["signup_ua_hash"] = user.get("signup_ua_hash") or ua_hash
        return

    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            """
            update users
            set signup_ip_hash = coalesce(signup_ip_hash, %s),
                signup_ua_hash = coalesce(signup_ua_hash, %s)
            where firebase_uid = %s
            """,
            (ip_hash, ua_hash, firebase_uid),
        )


def apply_referral_code(
    *,
    firebase_uid: str,
    email: str | None,
    code: str | None,
    ip_hash: str | None,
    ua_hash: str | None,
) -> bool:
    normalized = (code or "").strip().upper()
    if not normalized:
        return False

    if not store._db_enabled():
        with _lock:
            if firebase_uid in _memory_referrals:
                return False
            referrer_uid = _find_memory_referrer(normalized)
            if not referrer_uid or referrer_uid == firebase_uid:
                return False
            referrer = store._memory_users.get(referrer_uid) or {}
            mine = store._memory_users.get(firebase_uid) or {}
            if (
                email
                and referrer.get("email")
                and str(email).lower() == str(referrer["email"]).lower()
            ):
                return False
            same_device = bool(
                ip_hash
                and ua_hash
                and referrer.get("signup_ip_hash") == ip_hash
                and referrer.get("signup_ua_hash") == ua_hash
            )
            status = "PENDING_INVITE_OR_SIGNUP"
            reason = None
            if same_device:
                status = "FLAGGED_FOR_REVIEW"
                reason = "same_device"
            _memory_referrals[firebase_uid] = {
                "referred_uid": firebase_uid,
                "referrer_uid": referrer_uid,
                "code": normalized,
                "status": status,
                "signup_ip_hash": ip_hash,
                "signup_ua_hash": ua_hash,
                "flagged_reason": reason,
                "scan_id": None,
                "qualified_at": None,
                "friend_discount_used_at": None,
                "friend_discount_recipe_id": None,
                "friend_discount_reserved_at": None,
                "created_at": _now().isoformat(),
            }
            mine["signup_ip_hash"] = mine.get("signup_ip_hash") or ip_hash
            mine["signup_ua_hash"] = mine.get("signup_ua_hash") or ua_hash
            return True

    with store._connect() as connection:
        store._ensure_schema(connection)
        mine = connection.execute(
            "select email from users where firebase_uid = %s",
            (firebase_uid,),
        ).fetchone()
        if not mine:
            return False
        referrer = connection.execute(
            """
            select firebase_uid, email, signup_ip_hash, signup_ua_hash
            from users where referral_code = %s
            """,
            (normalized,),
        ).fetchone()
        if not referrer or referrer[0] == firebase_uid:
            return False
        if (
            email
            and referrer[1]
            and str(email).strip().lower() == str(referrer[1]).strip().lower()
        ):
            return False
        same_device = bool(
            ip_hash
            and ua_hash
            and referrer[2] == ip_hash
            and referrer[3] == ua_hash
        )
        status = "PENDING_INVITE_OR_SIGNUP"
        reason = None
        if same_device:
            status = "FLAGGED_FOR_REVIEW"
            reason = "same_device"
        inserted = connection.execute(
            """
            insert into referrals
                (referred_uid, referrer_uid, code, status, signup_ip_hash,
                 signup_ua_hash, flagged_reason)
            values (%s, %s, %s, %s, %s, %s, %s)
            on conflict (referred_uid) do nothing
            returning referred_uid
            """,
            (
                firebase_uid,
                referrer[0],
                normalized,
                status,
                ip_hash,
                ua_hash,
                reason,
            ),
        ).fetchone()
        connection.execute(
            """
            update users
            set signup_ip_hash = coalesce(signup_ip_hash, %s),
                signup_ua_hash = coalesce(signup_ua_hash, %s)
            where firebase_uid = %s
            """,
            (ip_hash, ua_hash, firebase_uid),
        )
        return bool(inserted)


def _count_qualified(connection, referrer_uid: str) -> int:
    row = connection.execute(
        """
        select count(*) from referrals
        where referrer_uid = %s and status = 'QUALIFIED'
        """,
        (referrer_uid,),
    ).fetchone()
    return int(row[0]) if row else 0


def _create_milestone_rewards(connection, uid: str, qualified: int) -> None:
    for item in MILESTONES:
        if qualified < item["milestone"]:
            continue
        connection.execute(
            """
            insert into referral_rewards
                (id, firebase_uid, milestone, badge_title, reward_type,
                 amount_ngn, quantity, uses_remaining, vendor_discount_pct,
                 status)
            values (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'READY_TO_CLAIM')
            on conflict (firebase_uid, milestone) do nothing
            """,
            (
                str(uuid4()),
                uid,
                item["milestone"],
                item["title"],
                item["reward_type"],
                item["amount_ngn"],
                item["quantity"],
                item["quantity"],
                item["vendor_discount_pct"],
            ),
        )


def sync_milestones(firebase_uid: str) -> None:
    if not store._db_enabled():
        with _lock:
            qualified = len(
                [
                    row
                    for row in _memory_referrals.values()
                    if row.get("referrer_uid") == firebase_uid
                    and row.get("status") == "QUALIFIED"
                ]
            )
            for item in MILESTONES:
                key = (firebase_uid, item["milestone"])
                if qualified >= item["milestone"] and key not in _memory_rewards:
                    _memory_rewards[key] = {
                        "id": str(uuid4()),
                        "milestone": item["milestone"],
                        "title": item["title"],
                        "reward_type": item["reward_type"],
                        "amount_ngn": item["amount_ngn"],
                        "quantity": item["quantity"],
                        "uses_remaining": item["quantity"],
                        "vendor_discount_pct": item["vendor_discount_pct"],
                        "vendor_code": None,
                        "status": "READY_TO_CLAIM",
                        "recipe_id": None,
                        "reserved_at": None,
                        "claimed_at": None,
                    }
        return

    with store._connect() as connection:
        store._ensure_schema(connection)
        qualified = _count_qualified(connection, firebase_uid)
        _create_milestone_rewards(connection, firebase_uid, qualified)


def qualify_referral(referred_uid: str, scan_id: str) -> str | None:
    """Qualify a referred account after its first completed scan."""
    referrer_uid = None
    status = None

    if not store._db_enabled():
        with _lock:
            row = _memory_referrals.get(referred_uid)
            if not row or row.get("status") not in {
                "PENDING_INVITE_OR_SIGNUP",
                "SCAN_IN_PROGRESS",
            }:
                return None
            referrer_uid = str(row["referrer_uid"])
            recent = sum(
                1
                for item in _memory_referrals.values()
                if item.get("referrer_uid") == referrer_uid
                and item.get("status") == "QUALIFIED"
                and item.get("signup_ip_hash")
                and item.get("signup_ip_hash") == row.get("signup_ip_hash")
                and item.get("qualified_at")
                and datetime.fromisoformat(str(item["qualified_at"]))
                >= _now() - timedelta(hours=24)
            )
            if recent >= 5:
                row["status"] = "PENDING_VERIFICATION"
                row["flagged_reason"] = "rate_limit"
                status = "PENDING_VERIFICATION"
            else:
                row["status"] = "QUALIFIED"
                row["scan_id"] = str(scan_id)
                row["qualified_at"] = _now().isoformat()
                status = "QUALIFIED"
        if status == "QUALIFIED" and referrer_uid:
            sync_milestones(referrer_uid)
        return status

    with store._connect() as connection:
        store._ensure_schema(connection)
        with connection.transaction():
            row = connection.execute(
                """
                select referrer_uid, status, signup_ip_hash
                from referrals where referred_uid = %s
                for update
                """,
                (referred_uid,),
            ).fetchone()
            if not row or row[1] not in {
                "PENDING_INVITE_OR_SIGNUP",
                "SCAN_IN_PROGRESS",
            }:
                return None
            referrer_uid = str(row[0])
            recent_row = connection.execute(
                """
                select count(*) from referrals
                where referrer_uid = %s
                  and status = 'QUALIFIED'
                  and signup_ip_hash = %s
                  and signup_ip_hash is not null
                  and qualified_at >= now() - interval '24 hours'
                """,
                (referrer_uid, row[2]),
            ).fetchone()
            if int(recent_row[0]) >= 5:
                connection.execute(
                    """
                    update referrals
                    set status = 'PENDING_VERIFICATION',
                        flagged_reason = 'rate_limit',
                        scan_id = %s,
                        updated_at = now()
                    where referred_uid = %s
                    """,
                    (scan_id, referred_uid),
                )
                status = "PENDING_VERIFICATION"
            else:
                connection.execute(
                    """
                    update referrals
                    set status = 'QUALIFIED', scan_id = %s,
                        qualified_at = now(), updated_at = now()
                    where referred_uid = %s
                    """,
                    (scan_id, referred_uid),
                )
                status = "QUALIFIED"
    if status == "QUALIFIED" and referrer_uid:
        sync_milestones(referrer_uid)
    return status


def _reward_row(row) -> dict[str, object]:
    return _reward_from_row(row)


def _memory_rewards_for(uid: str) -> list[dict[str, object]]:
    with _lock:
        rows = [
            dict(value)
            for (owner, _), value in _memory_rewards.items()
            if owner == uid
        ]
    return sorted(rows, key=lambda item: int(item["milestone"]))


def _db_rewards_for(uid: str) -> list[dict[str, object]]:
    with store._connect() as connection:
        store._ensure_schema(connection)
        rows = connection.execute(
            """
            select id, milestone, badge_title, reward_type, amount_ngn,
                   quantity, uses_remaining, vendor_discount_pct, vendor_code,
                   status, recipe_id, claimed_at
            from referral_rewards
            where firebase_uid = %s
            order by milestone
            """,
            (uid,),
        ).fetchall()
    return [_reward_row(row) for row in rows]


def _reward_summary(uid: str) -> dict[str, object]:
    rewards = (
        _db_rewards_for(uid) if store._db_enabled() else _memory_rewards_for(uid)
    )
    badge = None
    for reward in rewards:
        if reward["status"] in {"CLAIMED", "USED"}:
            badge = {
                "milestone": reward["milestone"],
                "title": reward["title"],
            }
    return {"rewards": rewards, "badge": badge}


def get_summary(firebase_uid: str) -> dict[str, object]:
    code = ensure_referral_code(firebase_uid)
    sync_milestones(firebase_uid)
    reward_data = _reward_summary(firebase_uid)
    friend_discount = get_friend_discount(firebase_uid)

    if not store._db_enabled():
        with _lock:
            rows = [
                dict(item)
                for item in _memory_referrals.values()
                if item.get("referrer_uid") == firebase_uid
            ]
    else:
        with store._connect() as connection:
            store._ensure_schema(connection)
            rows = [
                {
                    "status": row[0],
                    "qualified_at": row[1],
                }
                for row in connection.execute(
                    """
                    select status, qualified_at from referrals
                    where referrer_uid = %s
                    """,
                    (firebase_uid,),
                ).fetchall()
            ]

    qualified = sum(1 for row in rows if row.get("status") == "QUALIFIED")
    pending = sum(
        1
        for row in rows
        if row.get("status")
        in {
            "PENDING_INVITE_OR_SIGNUP",
            "SCAN_IN_PROGRESS",
            "PENDING_VERIFICATION",
        }
    )
    flagged = sum(
        1 for row in rows if row.get("status") == "FLAGGED_FOR_REVIEW"
    )
    counted = min(qualified, MAX_QUALIFIED_REFERRALS)
    next_milestone = next(
        (
            item["milestone"]
            for item in MILESTONES
            if item["milestone"] > counted
        ),
        None,
    )
    rewards_by_milestone = {
        int(reward["milestone"]): reward for reward in reward_data["rewards"]
    }
    milestones = []
    for item in MILESTONES:
        reward = rewards_by_milestone.get(item["milestone"])
        milestones.append(
            {
                **item,
                "reached": counted >= item["milestone"],
                "reward": reward,
            }
        )

    share_url = (
        f"{settings.app_public_url.rstrip('/')}/?ref={code}"
    )
    return {
        "code": code,
        "share_url": share_url,
        "qualified": qualified,
        "counted": counted,
        "pending": pending,
        "flagged": flagged,
        "max": MAX_QUALIFIED_REFERRALS,
        "next_milestone": next_milestone,
        "badge": reward_data["badge"],
        "rewards": reward_data["rewards"],
        "milestones": milestones,
        "friend_discount_ngn": (
            int(friend_discount["amount_ngn"]) if friend_discount else 0
        ),
    }


def claim_reward(firebase_uid: str, milestone: int) -> dict[str, object] | None:
    sync_milestones(firebase_uid)
    if not store._db_enabled():
        with _lock:
            reward = _memory_rewards.get((firebase_uid, int(milestone)))
            if not reward or reward["status"] != "READY_TO_CLAIM":
                return None
            reward["status"] = "CLAIMED"
            reward["claimed_at"] = _now().isoformat()
            if reward["vendor_discount_pct"] and not reward["vendor_code"]:
                reward["vendor_code"] = _new_vendor_code(int(milestone))
            return dict(reward)

    with store._connect() as connection:
        store._ensure_schema(connection)
        with connection.transaction():
            row = connection.execute(
                """
                select id, milestone, badge_title, reward_type, amount_ngn,
                       quantity, uses_remaining, vendor_discount_pct,
                       vendor_code, status, recipe_id, claimed_at
                from referral_rewards
                where firebase_uid = %s and milestone = %s
                for update
                """,
                (firebase_uid, int(milestone)),
            ).fetchone()
            if not row or row[9] != "READY_TO_CLAIM":
                return None
            vendor_code = row[8]
            if int(row[7]) and not vendor_code:
                vendor_code = _new_vendor_code(int(milestone))
            connection.execute(
                """
                update referral_rewards
                set status = 'CLAIMED', claimed_at = now(), vendor_code = %s
                where firebase_uid = %s and milestone = %s
                """,
                (vendor_code, firebase_uid, int(milestone)),
            )
        row = connection.execute(
            """
            select id, milestone, badge_title, reward_type, amount_ngn,
                   quantity, uses_remaining, vendor_discount_pct, vendor_code,
                   status, recipe_id, claimed_at
            from referral_rewards
            where firebase_uid = %s and milestone = %s
            """,
            (firebase_uid, int(milestone)),
        ).fetchone()
        return _reward_row(row) if row else None


def _release_stale_memory(rewards: list[dict[str, object]], uid: str) -> None:
    cutoff = _now() - timedelta(minutes=RESERVATION_MINUTES)
    for reward in rewards:
        reserved = reward.get("reserved_at")
        if (
            reward.get("status") == "RESERVED"
            and not reward.get("recipe_id")
            and reserved
            and datetime.fromisoformat(str(reserved)) < cutoff
        ):
            reward["status"] = "CLAIMED"
            reward["reserved_at"] = None
            reward["recipe_id"] = None


def reserve_referral_reward(
    firebase_uid: str,
    *,
    allow_free: bool = True,
) -> dict[str, object] | None:
    """Reserve the best claimed reward for this unlock, or return None."""
    if not store._db_enabled():
        with _lock:
            rewards = [
                value
                for (owner, _), value in _memory_rewards.items()
                if owner == firebase_uid
            ]
            _release_stale_memory(rewards, firebase_uid)
            available = [
                reward
                for reward in rewards
                if reward["status"] == "CLAIMED"
                and int(reward.get("uses_remaining") or 0) > 0
                and (
                    allow_free
                    or reward.get("reward_type") != "free_recipe"
                )
            ]
            if not available:
                return None
            available.sort(
                key=lambda reward: (
                    0 if reward["reward_type"] == "free_recipe" else 1,
                    -int(reward["amount_ngn"]),
                    int(reward["milestone"]),
                )
            )
            reward = available[0]
            reward["status"] = "RESERVED"
            reward["reserved_at"] = _now().isoformat()
            return dict(reward)

    with store._connect() as connection:
        store._ensure_schema(connection)
        with connection.transaction():
            connection.execute(
                "select pg_advisory_xact_lock(hashtext(%s))",
                (f"referral_reward:{firebase_uid}",),
            )
            connection.execute(
                """
                update referral_rewards
                set status = 'CLAIMED', reserved_at = null, recipe_id = null
                where firebase_uid = %s and status = 'RESERVED'
                  and recipe_id is null
                  and reserved_at < now() - interval '30 minutes'
                """,
                (firebase_uid,),
            )
            row = connection.execute(
                """
                select id, milestone, badge_title, reward_type, amount_ngn,
                       quantity, uses_remaining, vendor_discount_pct,
                       vendor_code, status, recipe_id, claimed_at
                from referral_rewards
                where firebase_uid = %s and status = 'CLAIMED'
                  and uses_remaining > 0
                  and (reward_type != 'free_recipe' or %s)
                order by
                    case when reward_type = 'free_recipe' then 0 else 1 end,
                    amount_ngn desc,
                    milestone asc
                limit 1
                for update
                """,
                (firebase_uid, allow_free),
            ).fetchone()
            if not row:
                return None
            connection.execute(
                """
                update referral_rewards
                set status = 'RESERVED', reserved_at = now()
                where id = %s
                """,
                (row[0],),
            )
            row = connection.execute(
                """
                select id, milestone, badge_title, reward_type, amount_ngn,
                       quantity, uses_remaining, vendor_discount_pct,
                       vendor_code, status, recipe_id, claimed_at
                from referral_rewards where id = %s
                """,
                (row[0],),
            ).fetchone()
            return _reward_row(row) if row else None


def attach_reward_to_recipe(reward_id: str, recipe_id: str) -> None:
    if not store._db_enabled():
        with _lock:
            for reward in _memory_rewards.values():
                if reward.get("id") == reward_id:
                    reward["recipe_id"] = str(recipe_id)
                    return
        return
    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            "update referral_rewards set recipe_id = %s where id = %s",
            (recipe_id, reward_id),
        )


def release_reward(reward_id: str) -> None:
    if not store._db_enabled():
        with _lock:
            for reward in _memory_rewards.values():
                if reward.get("id") == reward_id and reward.get("status") == "RESERVED":
                    reward["status"] = "CLAIMED"
                    reward["reserved_at"] = None
                    reward["recipe_id"] = None
                    return
        return
    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            """
            update referral_rewards
            set status = 'CLAIMED', reserved_at = null, recipe_id = null
            where id = %s and status = 'RESERVED'
            """,
            (reward_id,),
        )


def confirm_reward_for_recipe(recipe_id: str) -> None:
    if not store._db_enabled():
        with _lock:
            for reward in _memory_rewards.values():
                if reward.get("recipe_id") == str(recipe_id) and reward.get("status") == "RESERVED":
                    if reward["reward_type"] == "free_recipe":
                        remaining = int(reward.get("uses_remaining") or 1) - 1
                        reward["uses_remaining"] = max(0, remaining)
                        reward["status"] = "USED" if remaining <= 0 else "CLAIMED"
                    else:
                        reward["uses_remaining"] = 0
                        reward["status"] = "USED"
                    reward["recipe_id"] = None
                    reward["reserved_at"] = None
                    return
        return
    with store._connect() as connection:
        store._ensure_schema(connection)
        with connection.transaction():
            row = connection.execute(
                """
                select id, reward_type, uses_remaining
                from referral_rewards
                where recipe_id = %s and status = 'RESERVED'
                for update
                """,
                (recipe_id,),
            ).fetchone()
            if not row:
                return
            if row[1] == "free_recipe":
                remaining = int(row[2]) - 1
                status = "USED" if remaining <= 0 else "CLAIMED"
                connection.execute(
                    """
                    update referral_rewards
                    set uses_remaining = %s, status = %s, recipe_id = null,
                        reserved_at = null
                    where id = %s
                    """,
                    (max(0, remaining), status, row[0]),
                )
            else:
                connection.execute(
                    """
                    update referral_rewards
                    set uses_remaining = 0, status = 'USED', recipe_id = null,
                        reserved_at = null
                    where id = %s
                    """,
                    (row[0],),
                )


def get_friend_discount(firebase_uid: str) -> dict[str, object] | None:
    """Return the invited friend's one-time 10% discount, if unused."""
    if not store._db_enabled():
        with _lock:
            row = _memory_referrals.get(firebase_uid)
            if (
                not row
                or row.get("status") != "QUALIFIED"
                or row.get("friend_discount_used_at")
            ):
                return None
            reserved_at = row.get("friend_discount_reserved_at")
            if row.get("friend_discount_recipe_id"):
                if (
                    reserved_at
                    and datetime.fromisoformat(str(reserved_at))
                    < _now() - timedelta(minutes=RESERVATION_MINUTES)
                ):
                    row["friend_discount_recipe_id"] = None
                    row["friend_discount_reserved_at"] = None
                else:
                    return None
            return {
                "amount_ngn": FRIEND_DISCOUNT_NGN,
                "label": "10% friend referral",
            }

    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            """
            update referrals
            set friend_discount_recipe_id = null, updated_at = now()
            where referred_uid = %s and friend_discount_used_at is null
              and friend_discount_recipe_id is not null
              and updated_at < now() - interval '30 minutes'
            """,
            (firebase_uid,),
        )
        row = connection.execute(
            """
            select referred_uid from referrals
            where referred_uid = %s and status = 'QUALIFIED'
              and friend_discount_used_at is null
              and friend_discount_recipe_id is null
            """,
            (firebase_uid,),
        ).fetchone()
        if not row:
            return None
        return {
            "amount_ngn": FRIEND_DISCOUNT_NGN,
            "label": "10% friend referral",
        }


def attach_friend_discount(firebase_uid: str, recipe_id: str) -> None:
    if not store._db_enabled():
        with _lock:
            row = _memory_referrals.get(firebase_uid)
            if row and not row.get("friend_discount_used_at"):
                row["friend_discount_recipe_id"] = str(recipe_id)
                row["friend_discount_reserved_at"] = _now().isoformat()
        return
    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            """
            update referrals
            set friend_discount_recipe_id = %s, updated_at = now()
            where referred_uid = %s and friend_discount_used_at is null
            """,
            (recipe_id, firebase_uid),
        )


def release_friend_discount(recipe_id: str) -> None:
    if not store._db_enabled():
        with _lock:
            for row in _memory_referrals.values():
                if (
                    row.get("friend_discount_recipe_id") == str(recipe_id)
                    and not row.get("friend_discount_used_at")
                ):
                    row["friend_discount_recipe_id"] = None
                    row["friend_discount_reserved_at"] = None
        return
    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            """
            update referrals
            set friend_discount_recipe_id = null, updated_at = now()
            where friend_discount_recipe_id = %s
              and friend_discount_used_at is null
            """,
            (recipe_id,),
        )


def confirm_friend_discount(recipe_id: str) -> None:
    if not store._db_enabled():
        with _lock:
            for row in _memory_referrals.values():
                if (
                    row.get("friend_discount_recipe_id") == str(recipe_id)
                    and not row.get("friend_discount_used_at")
                ):
                    row["friend_discount_used_at"] = _now().isoformat()
                    row["friend_discount_recipe_id"] = None
                    row["friend_discount_reserved_at"] = None
        return
    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            """
            update referrals
            set friend_discount_used_at = now(),
                friend_discount_recipe_id = null,
                updated_at = now()
            where friend_discount_recipe_id = %s
              and friend_discount_used_at is null
            """,
            (recipe_id,),
        )


def get_badge(firebase_uid: str) -> dict[str, object] | None:
    return _reward_summary(firebase_uid)["badge"]


def recalculate_rewards(firebase_uid: str) -> None:
    if not store._db_enabled():
        with _lock:
            qualified = len(
                [
                    row
                    for row in _memory_referrals.values()
                    if row.get("referrer_uid") == firebase_uid
                    and row.get("status") == "QUALIFIED"
                ]
            )
            allowed = max(
                [
                    item["milestone"]
                    for item in MILESTONES
                    if qualified >= item["milestone"]
                ],
                default=0,
            )
            for (owner, milestone), reward in _memory_rewards.items():
                if (
                    owner == firebase_uid
                    and milestone > allowed
                    and reward["status"] in {
                        "READY_TO_CLAIM",
                        "CLAIMED",
                        "RESERVED",
                    }
                ):
                    reward["status"] = "VOIDED"
                    reward["reserved_at"] = None
                    reward["recipe_id"] = None
        sync_milestones(firebase_uid)
        return

    with store._connect() as connection:
        store._ensure_schema(connection)
        qualified = _count_qualified(connection, firebase_uid)
        allowed = max(
            [
                item["milestone"]
                for item in MILESTONES
                if qualified >= item["milestone"]
            ],
            default=0,
        )
        connection.execute(
            """
            update referral_rewards
            set status = 'VOIDED', reserved_at = null, recipe_id = null
            where firebase_uid = %s and milestone > %s
              and status in ('READY_TO_CLAIM', 'CLAIMED', 'RESERVED')
            """,
            (firebase_uid, allowed),
        )
    sync_milestones(firebase_uid)


def list_referrals(limit: int = 100, offset: int = 0) -> dict[str, object]:
    if not store._db_enabled():
        with _lock:
            items = []
            for referred_uid, row in _memory_referrals.items():
                referrer_uid = row["referrer_uid"]
                items.append(
                    {
                        **row,
                        "referred_email": (
                            store._memory_users.get(referred_uid) or {}
                        ).get("email"),
                        "referrer_email": (
                            store._memory_users.get(referrer_uid) or {}
                        ).get("email"),
                    }
                )
            items.sort(key=lambda item: item.get("created_at") or "", reverse=True)
            return {"referrals": items[offset : offset + limit], "total": len(items)}

    with store._connect() as connection:
        store._ensure_schema(connection)
        rows = connection.execute(
            """
            select r.referred_uid, r.referrer_uid,
                   r.code, r.status, r.flagged_reason, r.scan_id,
                   r.qualified_at, r.created_at,
                   ru.email as referred_email, pu.email as referrer_email
            from referrals r
            left join users ru on ru.firebase_uid = r.referred_uid
            left join users pu on pu.firebase_uid = r.referrer_uid
            order by r.created_at desc
            limit %s offset %s
            """,
            (limit, offset),
        ).fetchall()
        total = connection.execute("select count(*) from referrals").fetchone()[0]
        return {
            "referrals": [
                {
                    "referred_uid": row[0],
                    "referrer_uid": row[1],
                    "code": row[2],
                    "status": row[3],
                    "flagged_reason": row[4],
                    "scan_id": str(row[5]) if row[5] else None,
                    "qualified_at": _iso(row[6]),
                    "created_at": _iso(row[7]),
                    "referred_email": row[8],
                    "referrer_email": row[9],
                }
                for row in rows
            ],
            "total": int(total),
        }


def approve_referral(referred_uid: str) -> bool:
    referrer_uid = None
    if not store._db_enabled():
        with _lock:
            row = _memory_referrals.get(referred_uid)
            if not row:
                return False
            row["status"] = "QUALIFIED"
            row["qualified_at"] = _now().isoformat()
            row["flagged_reason"] = None
            referrer_uid = str(row["referrer_uid"])
        recalculate_rewards(referrer_uid)
        return True

    with store._connect() as connection:
        store._ensure_schema(connection)
        row = connection.execute(
            """
            update referrals
            set status = 'QUALIFIED', qualified_at = now(),
                flagged_reason = null, updated_at = now()
            where referred_uid = %s
            returning referrer_uid
            """,
            (referred_uid,),
        ).fetchone()
        if not row:
            return False
        referrer_uid = str(row[0])
    recalculate_rewards(referrer_uid)
    return True


def void_referral(referred_uid: str) -> bool:
    referrer_uid = None
    if not store._db_enabled():
        with _lock:
            row = _memory_referrals.get(referred_uid)
            if not row:
                return False
            row["status"] = "VOIDED"
            referrer_uid = str(row["referrer_uid"])
        recalculate_rewards(referrer_uid)
        return True

    with store._connect() as connection:
        store._ensure_schema(connection)
        row = connection.execute(
            """
            update referrals
            set status = 'VOIDED', updated_at = now()
            where referred_uid = %s
            returning referrer_uid
            """,
            (referred_uid,),
        ).fetchone()
        if not row:
            return False
        referrer_uid = str(row[0])
    recalculate_rewards(referrer_uid)
    return True
