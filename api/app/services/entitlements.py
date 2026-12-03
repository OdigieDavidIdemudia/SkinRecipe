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
    created_at timestamptz not null default now(),
    last_seen_at timestamptz not null default now()
);

alter table users add column if not exists profile jsonb;
alter table users add column if not exists onboarding_completed_at timestamptz;
alter table users add column if not exists terms_version text;
alter table users add column if not exists terms_accepted_at timestamptz;
alter table users add column if not exists privacy_version text;
alter table users add column if not exists privacy_accepted_at timestamptz;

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
    paid_at timestamptz
);

create index if not exists recipes_firebase_uid_idx
    on recipes (firebase_uid);
"""

_lock = threading.Lock()
_schema_ready = False
_schema_lock = threading.Lock()
_memory_users: dict[str, dict[str, object]] = {}
_memory_promo: set[str] = set()
_memory_recipes: dict[str, dict[str, object]] = {}
_memory_refs: dict[str, str] = {}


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
                   terms_accepted_at, privacy_version, privacy_accepted_at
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
        }


def claim_promo(firebase_uid: str) -> tuple[bool, int]:
    """Claim one of the launch slots for this account.

    Returns ``(entitled, remaining)``. An account that already claimed keeps
    the entitlement even after the counter reaches zero.
    """
    total = max(0, settings.promo_free_slots)
    if not _db_enabled():
        with _lock:
            if firebase_uid in _memory_promo:
                return True, max(0, total - len(_memory_promo))
            if len(_memory_promo) < total:
                _memory_promo.add(firebase_uid)
                return True, max(0, total - len(_memory_promo))
            return False, 0

    with _connect() as connection:
        _ensure_schema(connection)
        # The main SELECT cannot see rows inserted by the data-modifying CTE
        # (both share the statement snapshot), so entitlement must come from
        # the CTE's RETURNING rows plus any row that already existed.
        row = connection.execute(
            """
            with inserted as (
                insert into promo_claims (firebase_uid)
                select %s
                where (select count(*) from promo_claims) < %s
                on conflict (firebase_uid) do nothing
                returning firebase_uid
            ),
            existing as (
                select firebase_uid
                from promo_claims
                where firebase_uid = %s
            )
            select
                (select count(*) from inserted)
                    + (select count(*) from existing) > 0 as entitled,
                (select count(*) from promo_claims)
                    + (select count(*) from inserted) as claimed
            """,
            (firebase_uid, total, firebase_uid),
        ).fetchone()
        entitled = bool(row[0])
        claimed = int(row[1])
        return entitled, max(0, total - claimed)


def promo_status() -> dict[str, int]:
    total = max(0, settings.promo_free_slots)
    if not _db_enabled():
        with _lock:
            claimed = len(_memory_promo)
            return {
                "total": total,
                "claimed": claimed,
                "remaining": max(0, total - claimed),
            }

    with _connect() as connection:
        _ensure_schema(connection)
        row = connection.execute(
            "select count(*) from promo_claims"
        ).fetchone()
        claimed = int(row[0])
        return {
            "total": total,
            "claimed": claimed,
            "remaining": max(0, total - claimed),
        }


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
                   amount_ngn, payload, created_at, paid_at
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
