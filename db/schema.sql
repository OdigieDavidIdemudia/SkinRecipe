-- Neon / PostgreSQL schema for the SkinRecipe MVP.
-- Run this once against the Neon branch used by the API.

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

create table if not exists promo_claims (
    firebase_uid text primary key references users(firebase_uid) on delete cascade,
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

-- No image column on purpose. The API deletes photos after scoring and keeps
-- only the derived scan summary inside payload->'routine'.
