-- Migration: daily_scores (computed cache layer, rebuildable).
-- Spec: docs/02-database-schema.md ("Computed / cache layer").
-- breakdown holds per-activity contributions and does NOT include weekly
-- exercise or manual adjustments (aggregated separately in round_totals).
-- confirmed_total excludes unconfirmed bad-habit provisional points;
-- displayed_total = confirmed_total + current provisional points.
-- If this table ever disagrees with the raw tables, the raw tables win:
-- it must always be fully rebuildable by replaying daily_checkins +
-- prayer_checkins + bad_habit_checkins against scoring_config.

create table public.daily_scores (
  participant_id uuid not null references public.participants (id),
  round_id uuid not null references public.rounds (id),
  date date not null,
  breakdown jsonb not null,
  confirmed_total numeric not null,
  displayed_total numeric not null,
  primary key (participant_id, round_id, date)
);

create index daily_scores_round_id_idx
  on public.daily_scores (round_id);
