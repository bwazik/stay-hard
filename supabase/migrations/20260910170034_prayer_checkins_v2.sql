-- Migration: prayer_checkins v2 (prayed-at time + official-window snapshot).
-- Spec: docs/02-database-schema.md ("prayer_checkins") and
-- docs/05-timezone-and-deadlines.md ("Prayer windows").
-- The static status/location matrix is gone: the participant reports the actual
-- prayed_at time (+ location), and the server snapshots official_start/end from
-- prayer_times_cache at write time. The engine (migration 39) scores from the
-- snapshot, so cache refreshes never rewrite history. "Not prayed" = no row,
-- or a row with prayed_at null (0 points either way).
-- Friday: prayer_name stays 'dhuhr' on Cairo Fridays (rendered as Jumuah);
-- mosque sets location='congregation' with no time + khutbah asked, home
-- requires prayed_at scored against the Friday window.

alter table public.prayer_checkins
  drop constraint prayer_checkins_status,
  drop constraint prayer_checkins_location;

alter table public.prayer_checkins
  add column prayed_at time,
  add column official_start timestamptz,
  add column official_end timestamptz,
  add column khutbah boolean;

-- Coherency: unprayed rows carry no location/khutbah; prayed rows carry location.
-- Friday-vs-weekday and khutbah-vs-home rules are enforced in server actions
-- and the engine (they need the Cairo date, unavailable in a CHECK).
-- NOT VALID: legacy v1 rows (status/location, no prayed_at) are grandfathered;
-- all new writes are checked. Old rounds are disposable; the fresh round will
-- only ever contain v2 rows.
alter table public.prayer_checkins
  add constraint prayer_checkins_v2_coherency check (
    (prayed_at is null and location is null and khutbah is null)
    or (
      prayed_at is not null
      and location is not null
      and location in ('home', 'congregation')
    )
  ) not valid;

-- Snapshot trigger: BEFORE insert/update fills official_start/end from the cache
-- for this row's (date, prayer). Missing cache row → snapshots stay null and the
-- engine scores 0 until backfill (migration 39's cache trigger replays then).
create function public.trg_prayer_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date;
  v_c public.prayer_times_cache%rowtype;
begin
  if new.prayed_at is null then
    new.official_start := null;
    new.official_end := null;
    return new;
  end if;
  select dc.date into v_date
  from public.daily_checkins dc
  where dc.id = new.checkin_id;
  if not found then
    return new;
  end if;
  select * into v_c
  from public.prayer_times_cache
  where date = v_date;
  if not found then
    new.official_start := null;
    new.official_end := null;
    return new;
  end if;
  case new.prayer_name
    when 'fajr' then
      new.official_start := v_c.fajr;
      new.official_end := v_c.sunrise;
    when 'dhuhr' then
      new.official_start := v_c.dhuhr;
      new.official_end := v_c.asr;
    when 'asr' then
      new.official_start := v_c.asr;
      new.official_end := v_c.maghrib;
    when 'maghrib' then
      new.official_start := v_c.maghrib;
      new.official_end := v_c.isha;
    when 'isha' then
      new.official_start := v_c.isha;
      -- 12:00 AM local Cairo clock (NOT astronomical midnight): midnight wall
      -- time interpreted in Africa/Cairo, so DST transitions stay correct.
      new.official_end := timezone('Africa/Cairo', ((v_date + 1)::text || ' 00:00')::timestamp);
    else
      new.official_start := null;
      new.official_end := null;
  end case;
  return new;
end;
$$;

create trigger prayer_checkins_snapshot_trg
  before insert or update of prayed_at, prayer_name, checkin_id on public.prayer_checkins
  for each row execute function public.trg_prayer_snapshot();
