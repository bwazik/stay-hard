-- Migration: daily_checkins v2 (graded quantities + bonus columns).
-- Spec: docs/02-database-schema.md ("Raw daily activity") and
-- docs/03-scoring-rules.md (graded tiers + religious bonus).
-- diet/sleep/study/quran/reels enums stay (study + quran enums are the commit
-- gates: minutes/pages are only meaningful behind a positive gate). New columns
-- inherit the existing RLS policies (own rows, editable dates, active round,
-- active status) — no policy change needed. Bonus has no provisional concept:
-- it adds straight to confirmed (see engine, migration 39).

alter table public.daily_checkins
  add column quran_pages int,
  add column study_minutes int,
  add column reels_minutes int,
  add column qiyam_rakat int,
  add column adhkar text,
  add column duha boolean,
  add column sunnah_fajr_before_2 boolean,
  add column sunnah_dhuhr_before_4 boolean,
  add column sunnah_dhuhr_after_2 boolean,
  add column sunnah_maghrib_after_2 boolean,
  add column sunnah_isha_after_2 boolean;

alter table public.daily_checkins
  add constraint daily_checkins_quran_pages
    check (quran_pages is null or (quran_pages >= 0 and quran_pages <= 604)),
  add constraint daily_checkins_quran_gate
    check (quran_pages is null or quran = 'completed'),
  add constraint daily_checkins_study_minutes
    check (study_minutes is null or (study_minutes >= 0 and study_minutes <= 1440)),
  add constraint daily_checkins_study_gate
    check (study_minutes is null or study = 'done'),
  add constraint daily_checkins_reels_minutes
    check (reels_minutes is null or (reels_minutes >= 0 and reels_minutes <= 1440)),
  add constraint daily_checkins_qiyam
    check (qiyam_rakat is null or (qiyam_rakat between 0 and 20 and qiyam_rakat % 2 = 0)),
  add constraint daily_checkins_adhkar
    check (adhkar is null or adhkar in ('morning', 'evening', 'both'));
