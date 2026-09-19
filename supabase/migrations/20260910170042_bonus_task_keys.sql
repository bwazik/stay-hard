-- Migration: bonus task-description keys (display-only, never scoring).
-- Idempotent inserts; empty string = hidden in the UI.

insert into public.task_descriptions (key)
values ('bonus_qiyam'), ('bonus_adhkar'), ('bonus_duha'), ('bonus_sunnah')
on conflict (key) do nothing;
