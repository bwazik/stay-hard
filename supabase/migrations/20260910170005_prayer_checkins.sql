-- Migration: prayer_checkins (per-prayer raw rows).
-- Spec: docs/02-database-schema.md ("Raw daily activity") and
-- docs/03-scoring-rules.md ("Prayer scoring": location is null when
-- status = 'not_prayed').

create table public.prayer_checkins (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid not null references public.daily_checkins (id),
  prayer_name text not null,
  status text not null,
  location text,
  unique (checkin_id, prayer_name),
  constraint prayer_checkins_prayer_name
    check (prayer_name in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')),
  constraint prayer_checkins_status
    check (status in ('not_prayed', 'late', 'on_time')),
  constraint prayer_checkins_location
    check (
      (status = 'not_prayed' and location is null)
      or (
        status in ('late', 'on_time')
        -- "location is not null" is required explicitly: without it a NULL
        -- location would make this branch evaluate to NULL, and CHECK
        -- constraints accept NULL as passing.
        and location is not null
        and location in ('home', 'congregation')
      )
    )
);

create index prayer_checkins_checkin_id_idx
  on public.prayer_checkins (checkin_id);
