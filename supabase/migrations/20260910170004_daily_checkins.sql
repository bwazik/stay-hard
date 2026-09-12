-- Migration: daily_checkins (raw daily activity, append-only once locked).
-- Spec: docs/02-database-schema.md ("Raw daily activity").
-- Column value sets come from docs/02-database-schema.md; nullable columns
-- stay nullable (e.g. sleep is null on day 1, which is N/A per
-- docs/03-scoring-rules.md). CHECK constraints permit NULL (NULL passes),
-- so only non-null values are restricted to the documented sets.

create table public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants (id),
  round_id uuid not null references public.rounds (id),
  date date not null,
  diet text,
  sleep text,
  quran text,
  study text,
  reels text,
  locked_at timestamptz,
  submitted_at timestamptz not null default now(),
  unique (participant_id, round_id, date),
  constraint daily_checkins_diet check (diet in ('committed', 'not_committed')),
  constraint daily_checkins_sleep check (sleep in ('yes', 'no')),
  constraint daily_checkins_quran check (quran in ('completed', 'not_completed')),
  constraint daily_checkins_study check (study in ('done', 'not_done')),
  constraint daily_checkins_reels check (reels in ('yes', 'no'))
);

create index daily_checkins_round_id_idx
  on public.daily_checkins (round_id);
