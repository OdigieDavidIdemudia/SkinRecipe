"""Admin analytics, user management and audit helpers."""

from __future__ import annotations

from datetime import datetime, timezone
import json

from . import entitlements as store

_memory_audit: list[dict[str, object]] = []


def _iso(value):
    return value.isoformat() if value else None


def _all_recipes(include_deleted: bool = True) -> list[dict[str, object]]:
    if not store._db_enabled():
        with store._lock:
            return [
                dict(recipe)
                for recipe in sorted(
                    store._memory_recipes.values(),
                    key=lambda item: item.get("created_at") or "",
                    reverse=True,
                )
                if include_deleted or not recipe.get("deleted_at")
            ]

    with store._connect() as connection:
        store._ensure_schema(connection)
        where = "" if include_deleted else "where deleted_at is null"
        rows = connection.execute(
            f"""
            select id, firebase_uid, email, guest_token, reference, status,
                   amount_ngn, payload, created_at, paid_at, deleted_at
            from recipes
            {where}
            order by created_at desc
            limit 500
            """
        ).fetchall()
        return [store._row_to_recipe(row) for row in rows]


def summary() -> dict[str, object]:
    today = datetime.now(timezone.utc)
    if not store._db_enabled():
        with store._lock:
            recipes = list(store._memory_recipes.values())
            users = list(store._memory_users.values())
            scans = list(store._memory_scans.values())
            paid = [r for r in recipes if r.get("status") == "paid"]
            free = [r for r in recipes if r.get("status") == "free"]
            return {
                "users": len(users),
                "users_7d": len(users),
                "users_30d": len(users),
                "profiles_completed": len(
                    [u for u in users if u.get("onboarding_completed_at")]
                ),
                "terms_accepted": len(
                    [u for u in users if u.get("terms_accepted_at")]
                ),
                "disabled_users": len(
                    [u for u in users if u.get("disabled_at")]
                ),
                "scans": len(scans),
                "scans_7d": len(scans),
                "scans_30d": len(scans),
                "recipes": len(recipes),
                "free_recipes": len(free),
                "paid_recipes": len(paid),
                "revenue_ngn": sum(int(r.get("amount_ngn") or 0) for r in paid),
                "promo": store.promo_status(),
                "scan_to_recipe_pct": (
                    round((len(recipes) / len(scans)) * 100, 1)
                    if scans
                    else 0
                ),
                "generated_at": today.isoformat(),
            }

    with store._connect() as connection:
        store._ensure_schema(connection)

        def one(sql: str) -> int:
            row = connection.execute(sql).fetchone()
            return int(row[0]) if row else 0

        users = one("select count(*) from users")
        users_7d = one(
            "select count(*) from users where created_at >= now() - interval '7 days'"
        )
        users_30d = one(
            "select count(*) from users where created_at >= now() - interval '30 days'"
        )
        profiles = one(
            "select count(*) from users where onboarding_completed_at is not null"
        )
        terms = one(
            "select count(*) from users where terms_accepted_at is not null"
        )
        disabled = one(
            "select count(*) from users where disabled_at is not null"
        )
        scans = one("select count(*) from scans")
        scans_7d = one(
            "select count(*) from scans where created_at >= now() - interval '7 days'"
        )
        scans_30d = one(
            "select count(*) from scans where created_at >= now() - interval '30 days'"
        )
        recipes = one(
            "select count(*) from recipes where deleted_at is null"
        )
        free = one(
            "select count(*) from recipes where deleted_at is null and status = 'free'"
        )
        paid = one(
            "select count(*) from recipes where deleted_at is null and status = 'paid'"
        )
        revenue = one(
            "select coalesce(sum(amount_ngn), 0) from recipes where deleted_at is null and status = 'paid'"
        )
        return {
            "users": users,
            "users_7d": users_7d,
            "users_30d": users_30d,
            "profiles_completed": profiles,
            "terms_accepted": terms,
            "disabled_users": disabled,
            "scans": scans,
            "scans_7d": scans_7d,
            "scans_30d": scans_30d,
            "recipes": recipes,
            "free_recipes": free,
            "paid_recipes": paid,
            "revenue_ngn": revenue,
            "promo": store.promo_status(),
            "scan_to_recipe_pct": (
                round((recipes / scans) * 100, 1) if scans else 0
            ),
            "generated_at": today.isoformat(),
        }


def users(search: str = "", limit: int = 50, offset: int = 0) -> dict[str, object]:
    search = (search or "").strip()
    if not store._db_enabled():
        with store._lock:
            items = []
            for user in store._memory_users.values():
                haystack = f"{user.get('email') or ''} {user.get('name') or ''} {user.get('firebase_uid') or ''}".lower()
                if search and search.lower() not in haystack:
                    continue
                recipes = [
                    r
                    for r in store._memory_recipes.values()
                    if r.get("firebase_uid") == user.get("firebase_uid")
                    and not r.get("deleted_at")
                ]
                items.append(
                    {
                        **{k: v for k, v in user.items() if k != "profile"},
                        "recipe_count": len(recipes),
                        "paid_ngn": sum(
                            int(r.get("amount_ngn") or 0)
                            for r in recipes
                            if r.get("status") == "paid"
                        ),
                    }
                )
            return {"users": items[offset : offset + limit], "total": len(items)}

    with store._connect() as connection:
        store._ensure_schema(connection)
        pattern = f"%{search}%"
        rows = connection.execute(
            """
            select u.firebase_uid, u.email, u.name, u.created_at,
                   u.last_seen_at, u.onboarding_completed_at,
                   u.terms_accepted_at, u.disabled_at,
                   (select count(*) from recipes r
                    where r.firebase_uid = u.firebase_uid
                      and r.deleted_at is null) as recipe_count,
                   (select coalesce(sum(r.amount_ngn), 0) from recipes r
                    where r.firebase_uid = u.firebase_uid
                      and r.deleted_at is null
                      and r.status = 'paid') as paid_ngn
            from users u
            where %s = ''
               or u.email ilike %s
               or u.name ilike %s
               or u.firebase_uid = %s
            order by u.created_at desc
            limit %s offset %s
            """,
            (search, pattern, pattern, search, limit, offset),
        ).fetchall()
        total = connection.execute(
            """
            select count(*) from users u
            where %s = ''
               or u.email ilike %s
               or u.name ilike %s
               or u.firebase_uid = %s
            """,
            (search, pattern, pattern, search),
        ).fetchone()[0]
        return {
            "users": [
                {
                    "firebase_uid": row[0],
                    "email": row[1],
                    "name": row[2],
                    "created_at": _iso(row[3]),
                    "last_seen_at": _iso(row[4]),
                    "onboarding_completed_at": _iso(row[5]),
                    "terms_accepted_at": _iso(row[6]),
                    "disabled_at": _iso(row[7]),
                    "recipe_count": int(row[8]),
                    "paid_ngn": int(row[9]),
                }
                for row in rows
            ],
            "total": int(total),
        }


def _top_zone(values: object) -> tuple[str | None, float]:
    if not isinstance(values, dict) or not values:
        return None, 0.0
    zone, value = max(values.items(), key=lambda item: float(item[1] or 0))
    return str(zone), round(float(value or 0), 3)


def scan_details(payload: object) -> dict[str, object] | None:
    """A compact 'why did it read like this' view of a stored scan payload."""
    if isinstance(payload, str):
        try:
            payload = json.loads(payload)
        except ValueError:
            return None
    if not isinstance(payload, dict):
        return None
    lighting = payload.get("lighting") or {}
    pigment = payload.get("hyperpigmentation_flags") or {}
    shine = payload.get("oiliness_zones") or {}
    regions = payload.get("region_metrics") or {}
    redness_zone, redness = _top_zone(regions.get("redness"))
    spots_zone, spots = _top_zone(regions.get("blemish"))
    rough_zone, rough = _top_zone(regions.get("texture"))
    return {
        "brightness": lighting.get("brightness"),
        "glare": lighting.get("glare"),
        "sharpness": lighting.get("sharpness"),
        "side_light": lighting.get("side_light"),
        "cheek_light_difference": lighting.get("cheek_light_difference"),
        "face_span": payload.get("face_span"),
        "pigment_assessed": pigment.get("pigment_assessed"),
        "pigment_severity": pigment.get("severity"),
        "pigment_zones": pigment.get("affected_zones") or [],
        "t_zone_shine": shine.get("t_zone_shine_index"),
        "u_zone_shine": shine.get("u_zone_shine_index"),
        "roughest_zone": rough_zone,
        "roughest_value": rough,
        "redness_zone": redness_zone,
        "redness_value": redness,
        "red_spots_zone": spots_zone,
        "red_spots_value": spots,
        "used_views": payload.get("used_views") or [],
        "summary": payload.get("plain_language_summary"),
    }


def user_detail(firebase_uid: str) -> dict[str, object] | None:
    if not store._db_enabled():
        with store._lock:
            user = store._memory_users.get(firebase_uid)
            if not user:
                return None
            recipes = [
                dict(r)
                for r in store._memory_recipes.values()
                if r.get("firebase_uid") == firebase_uid
            ]
            scans = [
                dict(s)
                for s in store._memory_scans.values()
                if s.get("firebase_uid") == firebase_uid
            ]
            return {
                "user": dict(user),
                "recipes": recipes,
                "scans": [
                    {**scan, "details": scan_details(scan.get("payload"))}
                    for scan in scans
                ],
                "audit": [
                    item
                    for item in _memory_audit
                    if item.get("target_uid") == firebase_uid
                ][:50],
            }

    with store._connect() as connection:
        store._ensure_schema(connection)
        row = connection.execute(
            """
            select firebase_uid, email, name, profile, created_at,
                   last_seen_at, onboarding_completed_at, terms_version,
                   terms_accepted_at, privacy_version, privacy_accepted_at,
                   disabled_at
            from users where firebase_uid = %s
            """,
            (firebase_uid,),
        ).fetchone()
        if not row:
            return None
        profile = row[3]
        if isinstance(profile, str):
            profile = json.loads(profile)
        recipes = connection.execute(
            """
            select id, status, amount_ngn, reference, payload, created_at,
                   paid_at, deleted_at
            from recipes where firebase_uid = %s
            order by created_at desc limit 100
            """,
            (firebase_uid,),
        ).fetchall()
        scans = connection.execute(
            """
            select scan_id, texture_score, pore_visibility, created_at,
                   payload
            from scans where firebase_uid = %s
            order by created_at desc limit 50
            """,
            (firebase_uid,),
        ).fetchall()
        audit = connection.execute(
            """
            select admin_email, action, detail, created_at
            from admin_audit where target_uid = %s
            order by created_at desc limit 50
            """,
            (firebase_uid,),
        ).fetchall()
        return {
            "user": {
                "firebase_uid": row[0],
                "email": row[1],
                "name": row[2],
                "profile": profile,
                "created_at": _iso(row[4]),
                "last_seen_at": _iso(row[5]),
                "onboarding_completed_at": _iso(row[6]),
                "terms_version": row[7],
                "terms_accepted_at": _iso(row[8]),
                "privacy_version": row[9],
                "privacy_accepted_at": _iso(row[10]),
                "disabled_at": _iso(row[11]),
            },
            "recipes": [
                {
                    "id": str(recipe[0]),
                    "status": recipe[1],
                    "amount_ngn": recipe[2],
                    "reference": recipe[3],
                    "payload": recipe[4],
                    "created_at": _iso(recipe[5]),
                    "paid_at": _iso(recipe[6]),
                    "deleted_at": _iso(recipe[7]),
                }
                for recipe in recipes
            ],
            "scans": [
                {
                    "scan_id": str(scan[0]),
                    "texture_score": scan[1],
                    "pore_visibility": scan[2],
                    "created_at": _iso(scan[3]),
                    "details": scan_details(scan[4]),
                }
                for scan in scans
            ],
            "audit": [
                {
                    "admin_email": item[0],
                    "action": item[1],
                    "detail": item[2],
                    "created_at": _iso(item[3]),
                }
                for item in audit
            ],
        }


def payments(limit: int = 100, offset: int = 0) -> dict[str, object]:
    if not store._db_enabled():
        with store._lock:
            items = [
                {
                    "id": recipe.get("id"),
                    "email": recipe.get("email"),
                    "status": recipe.get("status"),
                    "amount_ngn": recipe.get("amount_ngn"),
                    "reference": recipe.get("reference"),
                    "created_at": recipe.get("created_at"),
                    "paid_at": recipe.get("paid_at"),
                }
                for recipe in store._memory_recipes.values()
                if recipe.get("reference")
            ]
            return {"payments": items[offset : offset + limit]}

    with store._connect() as connection:
        store._ensure_schema(connection)
        rows = connection.execute(
            """
            select id, email, status, amount_ngn, reference, created_at,
                   paid_at
            from recipes
            where reference is not null or amount_ngn > 0
            order by created_at desc
            limit %s offset %s
            """,
            (limit, offset),
        ).fetchall()
        return {
            "payments": [
                {
                    "id": str(row[0]),
                    "email": row[1],
                    "status": row[2],
                    "amount_ngn": row[3],
                    "reference": row[4],
                    "created_at": _iso(row[5]),
                    "paid_at": _iso(row[6]),
                }
                for row in rows
            ]
        }


def recipes(limit: int = 100, offset: int = 0) -> dict[str, object]:
    if not store._db_enabled():
        with store._lock:
            return {
                "recipes": [
                    {
                        "id": recipe.get("id"),
                        "email": recipe.get("email"),
                        "status": recipe.get("status"),
                        "amount_ngn": recipe.get("amount_ngn"),
                        "created_at": recipe.get("created_at"),
                        "deleted_at": recipe.get("deleted_at"),
                    }
                    for recipe in list(store._memory_recipes.values())[
                        offset : offset + limit
                    ]
                ]
            }

    with store._connect() as connection:
        store._ensure_schema(connection)
        rows = connection.execute(
            """
            select id, email, status, amount_ngn, created_at, deleted_at,
                   payload->'routine'->'products'
            from recipes
            order by created_at desc
            limit %s offset %s
            """,
            (limit, offset),
        ).fetchall()
        return {
            "recipes": [
                {
                    "id": str(row[0]),
                    "email": row[1],
                    "status": row[2],
                    "amount_ngn": row[3],
                    "created_at": _iso(row[4]),
                    "deleted_at": _iso(row[5]),
                    "products": [
                        item.get("name")
                        for item in (row[6] or [])
                        if isinstance(item, dict)
                    ],
                }
                for row in rows
            ]
        }


def audit(limit: int = 100) -> dict[str, object]:
    if not store._db_enabled():
        return {"audit": _memory_audit[:limit]}

    with store._connect() as connection:
        store._ensure_schema(connection)
        rows = connection.execute(
            """
            select admin_email, action, target_uid, detail, created_at
            from admin_audit
            order by created_at desc
            limit %s
            """,
            (limit,),
        ).fetchall()
        return {
            "audit": [
                {
                    "admin_email": row[0],
                    "action": row[1],
                    "target_uid": row[2],
                    "detail": row[3],
                    "created_at": _iso(row[4]),
                }
                for row in rows
            ]
        }


def log_admin_action(
    *,
    admin_uid: str,
    admin_email: str | None,
    action: str,
    target_uid: str | None = None,
    detail: dict[str, object] | None = None,
) -> None:
    entry = {
        "admin_uid": admin_uid,
        "admin_email": admin_email,
        "action": action,
        "target_uid": target_uid,
        "detail": detail or {},
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    if not store._db_enabled():
        _memory_audit.insert(0, entry)
        return
    with store._connect() as connection:
        store._ensure_schema(connection)
        connection.execute(
            """
            insert into admin_audit
                (admin_uid, admin_email, action, target_uid, detail)
            values (%s, %s, %s, %s, %s::jsonb)
            """,
            (
                admin_uid,
                admin_email,
                action,
                target_uid,
                json.dumps(detail or {}),
            ),
        )


def set_user_disabled(firebase_uid: str, disabled: bool) -> bool:
    if not store._db_enabled():
        with store._lock:
            user = store._memory_users.get(firebase_uid)
            if not user:
                return False
            user["disabled_at"] = (
                datetime.now(timezone.utc).isoformat() if disabled else None
            )
            return True
    with store._connect() as connection:
        store._ensure_schema(connection)
        row = connection.execute(
            """
            update users
            set disabled_at = case when %s then now() else null end
            where firebase_uid = %s
            returning firebase_uid
            """,
            (disabled, firebase_uid),
        ).fetchone()
        return bool(row)


def delete_user(firebase_uid: str) -> bool:
    if not store._db_enabled():
        with store._lock:
            if firebase_uid not in store._memory_users:
                return False
            store._memory_users.pop(firebase_uid, None)
            store._memory_promo.discard(firebase_uid)
            for recipe in store._memory_recipes.values():
                if recipe.get("firebase_uid") == firebase_uid:
                    recipe["deleted_at"] = datetime.now(
                        timezone.utc
                    ).isoformat()
                    recipe["email"] = None
                    recipe["firebase_uid"] = f"deleted-{firebase_uid}"
            for scan_id, scan in list(store._memory_scans.items()):
                if scan.get("firebase_uid") == firebase_uid:
                    store._memory_scans.pop(scan_id, None)
            return True

    with store._connect() as connection:
        store._ensure_schema(connection)
        exists = connection.execute(
            "select 1 from users where firebase_uid = %s", (firebase_uid,)
        ).fetchone()
        if not exists:
            return False
        connection.execute(
            "delete from scans where firebase_uid = %s", (firebase_uid,)
        )
        # Keep the payment references for accounting, but anonymise the
        # recipes and remove them from the user's history.
        connection.execute(
            """
            update recipes
            set deleted_at = now(),
                email = null,
                firebase_uid = 'deleted-' || firebase_uid
            where firebase_uid = %s
            """,
            (firebase_uid,),
        )
        connection.execute(
            "delete from promo_claims where firebase_uid = %s", (firebase_uid,)
        )
        connection.execute(
            "delete from users where firebase_uid = %s", (firebase_uid,)
        )
        return True
