"""Users, recipes and the 100-slot launch promo.

Neon is used when ``SKINRECIPE_DATABASE_URL`` is set. Without it, a
process-local store keeps local development and tests working; it is not
durable and must not be used in production.

A paid recipe belongs to a Firebase user. The guest token is kept only as the
origin of the scan that produced it.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import threading
from uuid import uuid4

from ..config import get_settings

settings = get_settings()


class StorageLimitReached(RuntimeError):
    """Raised when the recipe store has reached its configured size cap."""


SCHEMA = """
create table if not exists users (
    firebase_uid text primary key,
    email text,
    name text,
    profile jsonb,
    onboarding_completed_at timestamptz,
    terms_version text,
    terms_accepted_at timestamptz,
    privacy_version text,
    privacy_accepted_at timestamptz,
    disabled_at timestamptz,
    referral_code text,
    signup_ip_hash text,
    signup_ua_hash text,
    created_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now()
);

alter table users add column if not exists profile jsonb;
alter table users add column if not exists onboarding_completed_at timestamptz;
alter table users add column if not exists terms_version text;
alter table users add column if not exists terms_accepted_at timestamptz;
alter table users add column if not exists privacy_version text;
alter table users add column if not exists privacy_accepted_at timestamptz;
alter table users add column if not exists disabled_at timestamptz;
alter table users add column if not exists referral_code text;
alter table users add column if not exists signup_ip_hash text;
alter table users add column if not exists signup_ua_hash text;

create unique index if not exists users_referral_code_idx
    on users (referral_code)
    where referral_code is not null;

create table if not exists scans (
    scan_id uuid primary key,
    firebase_uid text not null,
    email text,
    texture_score integer,
    pore_visibility text,
    payload jsonb not null,
    created_at timestamptz not null default now()
);

create table if not exists app_settings (
    key text primary key,
    value jsonb not null
);

create table if not exists admin_audit (
    id bigserial primary key,
    admin_uid text not null,
    admin_email text,
    action text not null,
    target_uid text,
    detail jsonb,
    created_at timestamptz not null default now()
);

create table if not exists promo_claims (
    firebase_uid text primary key,
    created_at timestamptz not null default now()
);

create table if not exists recipes (
    id uuid primary key,
    firebase_uid text not null,
    email text,
    guest_token text,
    reference text unique,
    status text not null,
    amount_ngn integer not null,
    payload jsonb not null,
    created_at timestamptz not null default now(),
    paid_at timestamptz,
    deleted_at timestamptz
);

alter table recipes add column if not exists deleted_at timestamptz;

create index if not exists recipes_firebase_uid_idx
    on recipes (firebase_uid);

create table if not exists referrals (
    referred_uid text primary key
        references users(firebase_uid) on delete cascade,
    referrer_uid text not null
        references users(firebase_uid) on delete cascade,
    code text not null,
    status text not null,
    signup_ip_hash text,
    signup_ua_hash text,
    flagged_reason text,
    scan_id uuid,
    qualified_at timestamptz,
    friend_discount_used_at timestamptz,
    friend_discount_recipe_id uuid,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

alter table referrals add column if not exists friend_discount_used_at timestamptz;
alter table referrals add column if not exists friend_discount_recipe_id uuid;

create index if not exists referrals_referrer_idx
    on referrals (referrer_uid, status);

create table if not exists referral_rewards (
    id uuid primary key,
    firebase_uid text not null
        references users(firebase_uid) on delete cascade,
    milestone integer not null,
    badge_title text not null,
    reward_type text not null,
    amount_ngn integer not null,
    quantity integer not null default 1,
    uses_remaining integer not null default 1,
    vendor_discount_pct integer not null default 0,
    vendor_code text,
    status text not null,
    recipe_id uuid,
    reserved_at timestamptz,
    claimed_at timestamptz,
    created_at timestamptz not null default now(),
    unique (firebase_uid, milestone)
);

create index if not exists referral_rewards_user_idx
    on referral_rewards (firebase_uid, status);

create unique index if not exists referral_rewards_vendor_code_idx
    on referral_rewards (vendor_code)
    where vendor_code is not null;
"""

_lock = threading.RLock()
_schema_ready = False
_schema_lock = threading.Lock()
_memory_users: dict[str, dict[str, object]] = {}
_memory_promo: set[str] = set()
_memory_recipes: dict[str, dict[str, object]] = {}
_memory_refs: dict[str, str] = {}
_memory_scans: dict[str, dict[str, object]] = {}


def _db_enabled() -> bool:
    return bool(settings.database_url)


def _connect():
    import psycopg

    return psycopg.connect(
        settings.database_url,
        connect_timeout=6,
        autocommit=True,
    )


def _ensure_schema(connection) -> None:
    global _schema_ready
    if _schema_ready:
        return
    with _schema_lock:
        if _schema_ready:
            return
        connection.execute(SCHEMA)
        _schema_ready = True


def _has_storage_room(connection) -> bool:
    limit = max(0, settings.database_size_limit_bytes)
    if not limit:
        return True
    row = connection.execute(
        "select pg_database_size(current_database())"
    ).fetchone()
    return int(row[0]) < limit


def upsert_user(
    firebase_uid: str,
    email: str | None,
    name: str | None = None,
) -> None:
    if not _db_enabled():
        with _lock:
            existing = _memory_users.get(firebase_uid, {})
            _memory_users[firebase_uid] = {
                **existing,
                "firebase_uid": firebase_uid,
                "email": email or existing.get("email"),
                "name": name or existing.get("name"),
                "last_seen_at": datetime.now(timezone.utc).isoformat(),
            }
        return

    with _connect() as connection:
        _ensure_schema(connection)
        connection.execute(
            """
            insert into users (firebase_uid, email, name)
            values (%s, %s, %s)
            on conflict (firebase_uid) do update set
                email = coalesce(excluded.email, users.email),
                name = coalesce(excluded.name, users.name),
                last_seen_at = now()
            """,
            (firebase_uid, email, name),
        )


def save_account_profile(
    *,
    firebase_uid: str,
    email: str | None,
    name: str | None,
    profile: dict[str, object],
    terms_version: str,
    privacy_version: str,
) -> dict[str, object]:
    now = datetime.now(timezone.utc)
    if not _db_enabled():
        with _lock:
            existing = _memory_users.get(firebase_uid, {})
            _memory_users[firebase_uid] = {
                **existing,
                "firebase_uid": firebase_uid,
                "email": email or existing.get("email"),
                "name": name or existing.get("name"),
                "profile": profile,
                "onboarding_completed_at": now.isoformat(),
                "terms_version": terms_version,
                "terms_accepted_at": now.isoformat(),
                "privacy_version": privacy_version,
                "privacy_accepted_at": now.isoformat(),
                "last_seen_at": now.isoformat(),
            }
            return dict(_memory_users[firebase_uid])

    with _connect() as connection:
        _ensure_schema(connection)
        connection.execute(
            """
            insert into users
                (firebase_uid, email, name, profile, onboarding_completed_at,
                 terms_version, terms_accepted_at, privacy_version,
                 privacy_accepted_at)
            values (%s, %s, %s, %s::jsonb, now(), %s, now(), %s, now())
            on conflict (firebase_uid) do update set
                email = coalesce(excluded.email, users.email),
                name = coalesce(excluded.name, users.name),
                profile = excluded.profile,
                onboarding_completed_at = now(),
                terms_version = excluded.terms_version,
                terms_accepted_at = now(),
                privacy_version = excluded.privacy_version,
                privacy_accepted_at = now(),
                last_seen_at = now()
            """,
            (
                firebase_uid,
                email,
                name,
                json.dumps(profile),
                terms_version,
                privacy_version,
            ),
        )
    return get_account_profile(firebase_uid) or {}


def save_skin_tone(firebase_uid: str, skin_tone: str | None) -> None:
    if not _db_enabled():
        with _lock:
            user = _memory_users.get(firebase_uid)
            if not user:
                return
            profile = dict(user.get("profile") or {})
            profile["skin_tone"] = skin_tone or ""
            user["profile"] = profile
        return

    with _connect() as connection:
        _ensure_schema(connection)
        connection.execute(
            """
            update users
            set profile = jsonb_set(
                coalesce(profile, '{}'::jsonb),
                '{skin_tone}',
                to_jsonb(%s::text),
                true
            ), last_seen_at = now()
            where firebase_uid = %s
            """,
            (skin_tone or "", firebase_uid),
        )


def get_account_profile(firebase_uid: str) -> dict[str, object] | None:
    if not _db_enabled():
        with _lock:
            user = _memory_users.get(firebase_uid)
            return dict(user) if user else None

    with _connect() as connection:
        _ensure_schema(connection)
        row = connection.execute(
            """
            select profile, onboarding_completed_at, terms_version,
                   terms_accepted_at, privacy_version, privacy_accepted_at,
                   disabled_at
            from users
            where firebase_uid = %s
            """,
            (firebase_uid,),
        ).fetchone()
        if not row:
            return None
        profile = row[0]
        if isinstance(profile, str):
            profile = json.loads(profile)
        return {
            "profile": profile,
            "onboarding_completed_at": (
                row[1].isoformat() if row[1] else None
            ),
            "terms_version": row[2],
            "terms_accepted_at": row[3].isoformat() if row[3] else None,
            "privacy_version": row[4],
            "privacy_accepted_at": row[5].isoformat() if row[5] else None,
            "disabled_at": row[6].isoformat() if row[6] else None,
        }


def _promo_limit(connection=None) -> int:
    fallback = max(0, settings.promo_free_slots)
    if not _db_enabled():
        return fallback
    if connection is None:
        with _connect() as connection:
            return _promo_limit(connection)
    row = connection.execute(
        "select value from app_settings where key = 'promo_free_slots'"
    ).fetchone()
    if row:
        value = row[0]
        if isinstance(value, str):
            value = json.loads(value)
        try:
            return max(0, int(value))
        except (TypeError, ValueError):
            return fallback
    connection.execute(
        """
        insert into app_settings (key, value)
        values ('promo_free_slots', %s::jsonb)
        on conflict (key) do nothing
        """,
        (json.dumps(fallback),),
    )
    return fallback


def set_promo_limit(total: int) -> dict[str, int]:
    total = max(0, int(total))
    if _db_enabled():
        with _connect() as connection:
            _ensure_schema(connection)
            connection.execute(
                """
                insert into app_settings (key, value)
                values ('promo_free_slots', %s::jsonb)
                on conflict (key) do update set value = excluded.value
                """,
                (json.dumps(total),),
            )
    return promo_status()


def claim_promo(firebase_uid: str) -> tuple[bool, int]:
    """Claim one of the launch slots for this account.

    Returns ``(entitled, remaining)``. The launch promo is one free recipe per
    account; later unlocks are paid.
    """
    if not _db_enabled():
        total = _promo_limit()
        with _lock:
            if firebase_uid in _memory_promo:
                return False, max(0, total - len(_memory_promo))
            if len(_memory_promo) < total:
                _memory_promo.add(firebase_uid)
                return True, max(0, total - len(_memory_promo))
            return False, 0

    with _connect() as connection:
        _ensure_schema(connection)
        total = _promo_limit(connection)
        # Serialise the last-slot check so two accounts cannot both take the
        # final slot.
        with connection.transaction():
            connection.execute(
                "select pg_advisory_xact_lock(hashtext('skinrecipe_promo'))"
            )
            # The main SELECT cannot see rows inserted by the data-modifying
            # CTE (both share the statement snapshot), so entitlement must come
            # from the CTE's RETURNING rows plus any row that already existed.
            row = connection.execute(
                """
                with inserted as (
                    insert into promo_claims (firebase_uid)
                    select %s
                    where (select count(*) from promo_claims) < %s
                    on conflict (firebase_uid) do nothing
                    returning firebase_uid
                )
                select
                    (select count(*) from inserted) > 0 as entitled,
                    (select count(*) from promo_claims)
                        + (select count(*) from inserted) as claimed
                """,
                (firebase_uid, total),
            ).fetchone()
        entitled = bool(row[0])
        claimed = int(row[1])
        return entitled, max(0, total - claimed)


def promo_status(firebase_uid: str | None = None) -> dict[str, object]:
    if not _db_enabled():
        total = _promo_limit()
        with _lock:
            claimed = len(_memory_promo)
            status = {
                "total": total,
                "claimed": claimed,
                "remaining": max(0, total - claimed),
            }
            if firebase_uid is not None:
                status["eligible"] = (
                    claimed < total and firebase_uid not in _memory_promo
                )
            return status

    with _connect() as connection:
        _ensure_schema(connection)
        total = _promo_limit(connection)
        row = connection.execute(
            "select count(*) from promo_claims"
        ).fetchone()
        claimed = int(row[0])
        status = {
            "total": total,
            "claimed": claimed,
            "remaining": max(0, total - claimed),
        }
        if firebase_uid is not None:
            mine = connection.execute(
                "select 1 from promo_claims where firebase_uid = %s",
                (firebase_uid,),
            ).fetchone()
            status["eligible"] = claimed < total and not mine
        return status


def _row_to_recipe(row) -> dict[str, object]:
    payload = row[7]
    if isinstance(payload, str):
        payload = json.loads(payload)
    return {
        "id": str(row[0]),
        "firebase_uid": row[1],
        "email": row[2],
        "guest_token": row[3],
        "reference": row[4],
        "status": row[5],
        "amount_ngn": row[6],
        "payload": payload,
        "created_at": row[8].isoformat() if row[8] else None,
        "paid_at": row[9].isoformat() if row[9] else None,
        "deleted_at": row[10].isoformat() if len(row) > 10 and row[10] else None,
    }


def create_recipe(
    *,
    firebase_uid: str,
    email: str | None,
    guest_token: str | None,
    reference: str | None,
    status: str,
    amount_ngn: int,
    payload: dict[str, object],
) -> str:
    recipe_id = str(uuid4())
    created_at = datetime.now(timezone.utc)
    paid = created_at.isoformat() if status in {"free", "demo", "paid"} else None

    if not _db_enabled():
        with _lock:
            _memory_recipes[recipe_id] = {
                "id": recipe_id,
                "firebase_uid": firebase_uid,
                "email": email,
                "guest_token": guest_token,
                "reference": reference,
                "status": status,
                "amount_ngn": amount_ngn,
                "payload": payload,
                "created_at": created_at.isoformat(),
                "paid_at": paid,
                "deleted_at": None,
            }
            if reference:
                _memory_refs[reference] = recipe_id
        return recipe_id

    with _connect() as connection:
        _ensure_schema(connection)
        if not _has_storage_room(connection):
            raise StorageLimitReached(
                "The recipe store has reached its storage cap."
            )
        connection.execute(
            """
            insert into recipes
                (id, firebase_uid, email, guest_token, reference, status,
                 amount_ngn, payload, paid_at)
            values (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)
            """,
            (
                recipe_id,
                firebase_uid,
                email,
                guest_token,
                reference,
                status,
                amount_ngn,
                json.dumps(payload),
                created_at if paid else None,
            ),
        )
    return recipe_id


def _select_recipe(where: str, value: str) -> dict[str, object] | None:
    if not _db_enabled():
        with _lock:
            if where == "id":
                recipe = _memory_recipes.get(value)
                return dict(recipe) if recipe else None
            recipe_id = _memory_refs.get(value)
            recipe = _memory_recipes.get(recipe_id) if recipe_id else None
            return dict(recipe) if recipe else None

    column = "id" if where == "id" else "reference"
    with _connect() as connection:
        _ensure_schema(connection)
        row = connection.execute(
            f"""
            select id, firebase_uid, email, guest_token, reference, status,
                   amount_ngn, payload, created_at, paid_at, deleted_at
            from recipes
            where {column} = %s
            """,
            (value,),
        ).fetchone()
        return _row_to_recipe(row) if row else None


def get_recipe(recipe_id: str) -> dict[str, object] | None:
    return _select_recipe("id", recipe_id)


def get_recipe_by_reference(reference: str) -> dict[str, object] | None:
    return _select_recipe("reference", reference)


def save_scan_event(
    *,
    scan_id: str,
    firebase_uid: str,
    email: str | None,
    scan: dict[str, object],
) -> None:
    texture = scan.get("texture_score")
    pores = scan.get("pore_visibility")
    if not _db_enabled():
        with _lock:
            existing = _memory_scans.get(scan_id)
            if existing and existing.get("firebase_uid") != firebase_uid:
                return
            _memory_scans[scan_id] = {
                "scan_id": scan_id,
                "firebase_uid": firebase_uid,
                "email": email,
                "texture_score": texture,
                "pore_visibility": pores,
                "payload": scan,
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        return

    with _connect() as connection:
        _ensure_schema(connection)
        connection.execute(
            """
            insert into scans
                (scan_id, firebase_uid, email, texture_score, pore_visibility,
                 payload)
            values (%s, %s, %s, %s, %s, %s::jsonb)
            on conflict (scan_id) do update set
                payload = excluded.payload
            where scans.firebase_uid = excluded.firebase_uid
            """,
            (
                scan_id,
                firebase_uid,
                email,
                int(texture) if texture is not None else None,
                pores,
                json.dumps(scan),
            ),
        )


def get_user_recipes(firebase_uid: str) -> list[dict[str, object]]:
    if not _db_enabled():
        with _lock:
            return [
                dict(recipe)
                for recipe in sorted(
                    _memory_recipes.values(),
                    key=lambda item: item.get("created_at") or "",
                    reverse=True,
                )
                if recipe.get("firebase_uid") == firebase_uid
                and not recipe.get("deleted_at")
            ]

    with _connect() as connection:
        _ensure_schema(connection)
        rows = connection.execute(
            """
            select id, firebase_uid, email, guest_token, reference, status,
                   amount_ngn, payload, created_at, paid_at, deleted_at
            from recipes
            where firebase_uid = %s and deleted_at is null
            order by created_at desc
            limit 100
            """,
            (firebase_uid,),
        ).fetchall()
        return [_row_to_recipe(row) for row in rows]


def delete_user_recipe(firebase_uid: str, recipe_id: str) -> bool:
    if not _db_enabled():
        with _lock:
            recipe = _memory_recipes.get(recipe_id)
            if not recipe or recipe.get("firebase_uid") != firebase_uid:
                return False
            recipe["deleted_at"] = datetime.now(timezone.utc).isoformat()
            return True

    with _connect() as connection:
        _ensure_schema(connection)
        row = connection.execute(
            """
            update recipes
            set deleted_at = now()
            where id = %s and firebase_uid = %s and deleted_at is null
            returning id
            """,
            (recipe_id, firebase_uid),
        ).fetchone()
        return bool(row)


def mark_paid(reference: str) -> dict[str, object] | None:
    paid_at = datetime.now(timezone.utc)
    if not _db_enabled():
        with _lock:
            recipe_id = _memory_refs.get(reference)
            recipe = _memory_recipes.get(recipe_id) if recipe_id else None
            if not recipe:
                return None
            if recipe["status"] not in {"free", "demo"}:
                recipe["status"] = "paid"
            recipe["paid_at"] = paid_at.isoformat()
            return dict(recipe)

    with _connect() as connection:
        _ensure_schema(connection)
        connection.execute(
            """
            update recipes
            set status = 'paid', paid_at = %s
            where reference = %s and status = 'pending'
            """,
            (paid_at, reference),
        )
    return get_recipe_by_reference(reference)


def mark_demo_paid(reference: str) -> dict[str, object] | None:
    if not _db_enabled():
        with _lock:
            recipe_id = _memory_refs.get(reference)
            recipe = _memory_recipes.get(recipe_id) if recipe_id else None
            if not recipe:
                return None
            recipe["status"] = "demo"
            recipe["paid_at"] = datetime.now(timezone.utc).isoformat()
            return dict(recipe)

    with _connect() as connection:
        _ensure_schema(connection)
        connection.execute(
            "update recipes set status = 'demo', paid_at = now() "
            "where reference = %s",
            (reference,),
        )
    return get_recipe_by_reference(reference)


def reset_memory() -> None:
    """Test helper; clears the process-local store only."""
    with _lock:
        _memory_users.clear()
        _memory_promo.clear()
        _memory_recipes.clear()
        _memory_refs.clear()
        _memory_scans.clear()
