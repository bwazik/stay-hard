-- Migration: description column on bad_habits.
-- Display-only guidance text per habit (Arabic), managed by admins.
-- Nullable: existing rows read as NULL (UI falls back to no description);
-- never part of scoring, never required.

alter table public.bad_habits
  add column description text;
