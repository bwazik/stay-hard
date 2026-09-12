-- Migration: participants (identity table).
-- Spec: docs/02-database-schema.md ("Identity & rounds").
-- The Latin/numeric username check comes from docs/04-auth.md
-- ("Enforce the Latin/numeric constraint on username with a simple check
-- constraint or validation regex (e.g. ^[a-zA-Z0-9_]+$) at signup").
-- role/status value sets come from docs/02-database-schema.md.

create extension if not exists "pgcrypto";

create table public.participants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  username text unique not null,
  pin_hash text not null,
  role text not null default 'participant',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  constraint participants_username_format check (username ~ '^[a-zA-Z0-9_]+$'),
  constraint participants_role check (role in ('participant', 'admin')),
  constraint participants_status check (status in ('active', 'disabled'))
);
