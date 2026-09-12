-- Migration: bad_habits (admin-defined list, streak-scored).
-- Spec: docs/02-database-schema.md ("Bad habits") and
-- docs/03-scoring-rules.md ("Bad habits — resolved list and values").
-- points_per_day lives here (per-habit daily value); the six rows are
-- seeded in 20260910170015_seed_bad_habits.sql.

create table public.bad_habits (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  points_per_day numeric not null,
  active boolean not null default true
);
