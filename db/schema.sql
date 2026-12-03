-- Neon / PostgreSQL schema for the Skin Recipe MVP.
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
    paid_at timestamptz
);

create index if not exists recipes_firebase_uid_idx
    on recipes (firebase_uid);

-- No image column on purpose. The API deletes photos after scoring and keeps
-- only the derived scan summary inside payload->'routine'.
