-- Migration: 2 AM Africa/Cairo daily lock (grace period after midnight).
--
-- Previous behaviour: check-in editable ONLY if p_date = current Cairo date
--   (strict midnight boundary, no grace).
-- New behaviour: check-in editable if:
--   - p_date = today (Cairo), OR
--   - p_date = yesterday (Cairo) AND current Cairo time is before 02:00 AM
--     (i.e. the 2-hour grace window 00:00–01:59 lets you finish yesterday's entry)

create or replace function public.checkin_date_is_editable(
  p_date date,
  p_now  timestamptz default now()
)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    -- today is always open
    p_date = (p_now at time zone 'Africa/Cairo')::date
    or
    -- yesterday is open until 02:00 AM Cairo
    (
      p_date = (p_now at time zone 'Africa/Cairo')::date - 1
      and (p_now at time zone 'Africa/Cairo')::time < time '02:00:00'
    );
$$;
