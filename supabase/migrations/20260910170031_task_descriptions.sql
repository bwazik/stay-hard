-- Migration: task_descriptions (admin-managed display texts).
-- Daily tasks (diet/sleep/quran/study/reels/exercise) and the five prayers
-- have no catalog table of their own, so their admin-editable descriptions
-- live here, keyed by a fixed documented key set. Display-only: never part
-- of scoring, never required. Empty string = nothing shown.
-- RLS mirrors the bad_habits catalog: readable by all authenticated users,
-- writable by admins only.

create table public.task_descriptions (
  key text primary key,
  description text not null default ''
);

alter table public.task_descriptions enable row level security;

grant select, insert, update, delete on public.task_descriptions to authenticated;

create policy task_descriptions_select_all
  on public.task_descriptions
  for select
  to authenticated
  using (true);

create policy task_descriptions_admin_all
  on public.task_descriptions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into public.task_descriptions (key) values
  ('diet'),
  ('sleep'),
  ('quran'),
  ('study'),
  ('reels'),
  ('exercise'),
  ('prayer_fajr'),
  ('prayer_dhuhr'),
  ('prayer_asr'),
  ('prayer_maghrib'),
  ('prayer_isha');
