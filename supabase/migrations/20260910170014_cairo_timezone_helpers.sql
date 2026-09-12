-- Migration: Cairo timezone helpers (server-side "today").
-- Spec: docs/05-timezone-and-deadlines.md ("Current day", "Weekly exercise").
-- Every date-sensitive operation runs on Africa/Cairo evaluated server-side;
-- RLS policies and triggers call these instead of trusting client dates.
--
-- current_cairo_week_start() resolves to the most recent Saturday on or
-- before current_cairo_date() (weeks run Saturday -> Friday, Cairo time).
-- Offset check: Postgres extract(dow) gives Sunday = 0 .. Saturday = 6, so
-- (dow + 1) % 7 is 0 on Saturday, 1 on Sunday, ..., 6 on Friday — i.e. the
-- exact number of days back to the most recent Saturday. Verified against
-- known dates in the migration verification report.

create function public.current_cairo_date() returns date as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$ language sql stable;

create function public.current_cairo_week_start() returns date as $$
  select public.current_cairo_date() - ((extract(dow from public.current_cairo_date())::int + 1) % 7);
$$ language sql stable;
