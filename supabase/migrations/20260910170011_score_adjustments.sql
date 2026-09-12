-- Migration: score_adjustments (audited admin manual point corrections).
-- Spec: docs/02-database-schema.md ("Manual point adjustments").
-- Every admin correction is an insert here (amount may be negative) — never
-- a direct edit of daily_scores or a raw check-in row.

create table public.score_adjustments (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants (id),
  round_id uuid not null references public.rounds (id),
  amount numeric not null,
  reason text not null,
  created_by uuid not null references public.participants (id),
  created_at timestamptz not null default now()
);

create index score_adjustments_participant_round_idx
  on public.score_adjustments (participant_id, round_id);

create index score_adjustments_round_id_idx
  on public.score_adjustments (round_id);
