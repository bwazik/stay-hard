-- Migration: bad_habit_checkins (the streak ledger).
-- Spec: docs/02-database-schema.md ("Bad habits") and
-- docs/03-scoring-rules.md ("The streak ledger": append-only ledger you
-- replay, never a counter you increment).
--
-- NOTE — deviation from the spec text, agreed during implementation:
-- docs/02 shows a single column "participant_bad_habit_id uuid references
-- participant_bad_habits(participant_id, bad_habit_id)", but a single-column
-- foreign key cannot reference a two-column composite primary key in
-- PostgreSQL. This migration therefore stores the two columns
-- (participant_id, bad_habit_id) with a composite foreign key to
-- participant_bad_habits, and the uniqueness scope becomes
-- (participant_id, bad_habit_id, round_id, date) — the same rows the spec's
-- unique (participant_bad_habit_id, round_id, date) describes.

create table public.bad_habit_checkins (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null,
  bad_habit_id uuid not null,
  round_id uuid not null references public.rounds (id),
  date date not null,
  avoided boolean not null,
  constraint bad_habit_checkins_participant_habit_fk
    foreign key (participant_id, bad_habit_id)
    references public.participant_bad_habits (participant_id, bad_habit_id),
  unique (participant_id, bad_habit_id, round_id, date)
);

create index bad_habit_checkins_round_id_idx
  on public.bad_habit_checkins (round_id);
