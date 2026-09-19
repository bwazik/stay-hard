-- Migration: prayer_times_cache (official prayer times, scoring source).
-- Spec: docs/02-database-schema.md ("Prayer-times cache") and
-- docs/05-timezone-and-deadlines.md ("Prayer windows").
-- Official start times come from Aladhan timingsByCity (Cairo/EG/method 5),
-- refreshed by daily Vercel Cron (rolling 7 days) + lazy single-day backfill.
-- The cache is the scoring source of truth for windows; per-row snapshots on
-- prayer_checkins (migration 34) are what the engine actually scores from, so
-- refreshes never rewrite history. API outages never block check-ins.
-- RLS mirrors task_descriptions/bad_habits catalogs: readable by all
-- authenticated users, writable by admins (the cron uses service_role, which
-- bypasses RLS entirely).

create table public.prayer_times_cache (
  date date primary key,
  fajr timestamptz not null,
  sunrise timestamptz not null,
  dhuhr timestamptz not null,
  asr timestamptz not null,
  maghrib timestamptz not null,
  isha timestamptz not null,
  source text not null default 'aladhan',
  fetched_at timestamptz not null default now()
);

alter table public.prayer_times_cache enable row level security;

grant select, insert, update, delete on public.prayer_times_cache to authenticated;

create policy prayer_times_cache_select_all
  on public.prayer_times_cache
  for select
  to authenticated
  using (true);

create policy prayer_times_cache_admin_all
  on public.prayer_times_cache
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
