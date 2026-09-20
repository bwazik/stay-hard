-- Migration: Add current_checkin_date() helper function.
-- This was added to 20260921000000 after it had already been applied,
-- so it needs its own migration to land in the database.
--
-- Returns yesterday during 00:00-01:59 Cairo (grace window),
-- today at 02:00+. The frontend calls this instead of current_cairo_date()
-- to determine which date check-in forms should target.

create or replace function public.current_checkin_date()
returns date
language sql stable security definer set search_path = public
as $$
  select
    case
      when (now() at time zone 'Africa/Cairo')::time < time '02:00:00'
      then (now() at time zone 'Africa/Cairo')::date - 1
      else (now() at time zone 'Africa/Cairo')::date
    end;
$$;

grant execute on function public.current_checkin_date() to authenticated;
