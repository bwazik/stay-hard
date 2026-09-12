-- Migration: participant_rounds (round membership / late joiners).
-- Spec: docs/02-database-schema.md ("Identity & rounds").
-- A participant exists once in participants but joins each round explicitly,
-- so late joiners start from the current day with no backfill.

create table public.participant_rounds (
  participant_id uuid not null references public.participants (id),
  round_id uuid not null references public.rounds (id),
  joined_at timestamptz not null default now(),
  primary key (participant_id, round_id)
);

create index participant_rounds_round_id_idx
  on public.participant_rounds (round_id);
