-- Migration: RLS helper functions (minimal, security-conscious).
-- Spec: docs/02-database-schema.md (RLS permission model; role is "just a
-- column — check it in RLS policies via a helper function reading the
-- authenticated user's row"), docs/04-auth.md (synthetic email + Supabase
-- Auth), docs/05-timezone-and-deadlines.md (3:00 AM Cairo deadline,
-- rounds.started_at gate).
--
-- AUTH MAPPING ASSUMPTION (auth is NOT implemented yet — Phase 3):
-- every policy below identifies the caller as
--   public.current_participant_id() = auth.uid(),
-- i.e. the participant row's primary key EQUALS the Supabase Auth user id
-- (auth.users.id) from the JWT. Phase 3 signup/login MUST create the
-- participant row with id = auth.uid() (or migrate existing rows to match);
-- until then these policies deny everyone except through the test shim
-- described in the verification report. No service_role/secret key is ever
-- used by the application; the anon role is granted nothing.
--
-- RECURSION: is_admin(), is_active_participant() and round_is_writable()
-- read RLS-protected tables, so they are SECURITY DEFINER with a fixed
-- search_path — policy evaluation never re-enters RLS (no infinite
-- recursion). checkin_date_is_editable() reads no tables.
--
-- EDITABLE-DATE RULE (docs/05: "A participant can edit their current day's
-- check-in until [3:00 AM Africa/Cairo]; after 3:00 AM the previous day
-- becomes permanently read-only"): a date is writable when it is today's
-- Cairo date, or yesterday's while Cairo time is still before 03:00. The
-- optional p_now parameter exists ONLY so the deadline boundary is
-- deterministically testable; policies always call it with the default
-- (real server now()).

create function public.current_participant_id() returns uuid
language sql stable security definer set search_path = public
as $$
  select auth.uid();
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.participants
    where id = auth.uid()
      and role = 'admin'
      and status = 'active'
  );
$$;

create function public.is_active_participant() returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.participants
    where id = auth.uid()
      and status = 'active'
  );
$$;

create function public.checkin_date_is_editable(p_date date, p_now timestamptz default now())
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    p_date = (p_now at time zone 'Africa/Cairo')::date
    or (
      p_date = (p_now at time zone 'Africa/Cairo')::date - 1
      and (p_now at time zone 'Africa/Cairo')::time < time '03:00'
    );
$$;

create function public.round_is_writable(p_round_id uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.rounds
    where id = p_round_id
      and is_active
      and started_at <= now()
  );
$$;

-- Base privileges for the app's authenticated role (Supabase default posture:
-- broad grants, RLS policies do the actual restricting; default-deny means
-- anything without a policy is blocked). The anon role is granted nothing.
grant usage on schema public to authenticated;

grant execute on function public.current_participant_id() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_active_participant() to authenticated;
grant execute on function public.checkin_date_is_editable(date, timestamptz) to authenticated;
grant execute on function public.round_is_writable(uuid) to authenticated;
grant execute on function public.current_cairo_date() to authenticated;
grant execute on function public.current_cairo_week_start() to authenticated;
-- NOTE: seed_round_scoring_config() is intentionally NOT granted to
-- authenticated: it is SECURITY DEFINER and would let any participant insert
-- scoring rows. Phase 5 (admin round creation) decides how the admin invokes
-- it; until then only the table owner / service_role can run it.
