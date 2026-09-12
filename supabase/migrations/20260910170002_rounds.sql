-- Migration: rounds (challenge rounds).
-- Spec: docs/02-database-schema.md ("Identity & rounds").
-- A reset starts a new round; historical rounds are never deleted.

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null,
  ended_at timestamptz,
  is_active boolean not null default true
);
