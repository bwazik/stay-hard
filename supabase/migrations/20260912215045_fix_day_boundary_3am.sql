-- Migration: Fix day-boundary cutoff to 3:00 AM Cairo time.
-- Spec: docs/05-timezone-and-deadlines.md ("Daily lock — 3:00 AM Africa/Cairo").
--
-- PROBLEM: The original current_cairo_date() uses plain now()::date in Cairo
-- timezone, which rolls over at midnight.  Between 00:00 and 02:59 Cairo the
-- logical day must still be the *previous* calendar date — users belong to the
-- session they started before the 3 AM lock.
--
-- FIX: Shift the clock back 3 hours before casting to date.
-- (now() - interval '3 hours') at time zone 'Africa/Cairo' maps:
--   00:00–02:59 Cairo  →  the *previous* Cairo calendar date  ✓
--   03:00–23:59 Cairo  →  the *current* Cairo calendar date   ✓
--
-- current_cairo_week_start() calls current_cairo_date(), so it inherits the
-- fix automatically once that function is replaced.
--
-- checkin_date_is_editable() already correctly compares against Cairo time
-- with the 03:00 cutoff — no change needed there.

create or replace function public.current_cairo_date() returns date as $$
  select ((now() - interval '3 hours') at time zone 'Africa/Cairo')::date;
$$ language sql stable;

-- Verification: at 01:00 Cairo on Sept 13 this must return Sept 12.
-- SELECT public.current_cairo_date(),
--        (now() at time zone 'Africa/Cairo')::time AS cairo_clock;
