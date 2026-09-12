-- Migration: weekly_exercise (Saturday -> Friday, Africa/Cairo).
-- Spec: docs/02-database-schema.md ("Raw daily activity") and
-- docs/05-timezone-and-deadlines.md ("Weekly exercise").
-- week_start_date is always the Saturday starting the week (see
-- current_cairo_week_start()); committed stays nullable per the spec.

create table public.weekly_exercise (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants (id),
  round_id uuid not null references public.rounds (id),
  week_start_date date not null,
  committed boolean,
  unique (participant_id, round_id, week_start_date)
);

create index weekly_exercise_round_id_idx
  on public.weekly_exercise (round_id);
