-- Migration: participant_bad_habits (per-participant opt-in per habit).
-- Spec: docs/02-database-schema.md ("Bad habits").
-- Each participant chooses which of the globally visible habits to track;
-- each selected habit is scored on its own independent streak.

create table public.participant_bad_habits (
  participant_id uuid not null references public.participants (id),
  bad_habit_id uuid not null references public.bad_habits (id),
  selected_at timestamptz not null default now(),
  active boolean not null default true,
  primary key (participant_id, bad_habit_id)
);

create index participant_bad_habits_bad_habit_id_idx
  on public.participant_bad_habits (bad_habit_id);
