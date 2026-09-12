-- Migration: scoring_config (per-round configurable point values).
-- Spec: docs/02-database-schema.md ("Configurable scoring").
-- Scoped per round so an Admin changing point values mid-round does not
-- retroactively alter a settled round's history. Activity keys:
-- 'diet' | 'sleep' | 'quran' | 'study' | 'reels' | 'exercise_week'
-- | 'prayer_<status>_<location>' (e.g. 'prayer_on_time_congregation').
-- Default values are inserted per round by seed_round_scoring_config()
-- (see 20260910170016_seed_round_scoring_config.sql), because the primary
-- key requires a round_id and rounds only exist at runtime.

create table public.scoring_config (
  round_id uuid not null references public.rounds (id),
  activity_key text not null,
  points numeric not null,
  primary key (round_id, activity_key)
);
