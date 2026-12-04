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
