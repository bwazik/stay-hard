-- Migration: bad-habit violation catalog + hits (word-level slips).
-- Spec: docs/02-database-schema.md ("Bad habits + violation catalog") and
-- docs/03-scoring-rules.md ("Streak ledger").
-- Generic reusable design (swearing first): the admin configures the actual
-- words/acts per habit; the participant picks what happened on a slip day.
-- Replay semantics (engine, migration 39): slip day earns 0 for that habit;
-- any hit with breaks_streak discards the open segment (confirmed untouched);
-- all-mild hits are neutral days (0 points, run continues, consecutiveness
-- unbroken). RLS: catalog mirrors bad_habits (select-all, admin-write); hits
-- mirror the ledger (own rows under the same date/round/status gates, verified
-- against the parent check-in row so hits cannot be attached to another
-- participant's ledger). No participant DELETE anywhere.

create table public.bad_habit_violations (
  id uuid primary key default gen_random_uuid(),
  bad_habit_id uuid not null references public.bad_habits (id),
  phrase text not null,
  breaks_streak boolean not null default true,
  active boolean not null default true
);

create index bad_habit_violations_habit_id_idx
  on public.bad_habit_violations (bad_habit_id);

create table public.bad_habit_violation_hits (
  checkin_id uuid not null references public.bad_habit_checkins (id),
  violation_id uuid not null references public.bad_habit_violations (id),
  primary key (checkin_id, violation_id)
);

create index bad_habit_violation_hits_violation_id_idx
  on public.bad_habit_violation_hits (violation_id);

alter table public.bad_habit_violations enable row level security;
alter table public.bad_habit_violation_hits enable row level security;

grant select, insert, update, delete on public.bad_habit_violations to authenticated;
grant select, insert, update, delete on public.bad_habit_violation_hits to authenticated;

create policy bad_habit_violations_select_all
  on public.bad_habit_violations
  for select
  to authenticated
  using (true);

create policy bad_habit_violations_admin_all
  on public.bad_habit_violations
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Hits resolve ownership through the parent ledger row: the caller must own the
-- check-in, and the check-in must be on an editable date in a writable round
-- while the caller is active — the exact gates as the ledger itself.
create policy bad_habit_violation_hits_select_own
  on public.bad_habit_violation_hits
  for select
  to authenticated
  using (
    exists (
      select 1 from public.bad_habit_checkins bhc
      where bhc.id = checkin_id
        and bhc.participant_id = public.current_participant_id()
    )
  );

create policy bad_habit_violation_hits_insert_own_current
  on public.bad_habit_violation_hits
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.bad_habit_checkins bhc
      where bhc.id = checkin_id
        and bhc.participant_id = public.current_participant_id()
        and public.is_active_participant()
        and public.checkin_date_is_editable(bhc.date)
        and public.round_is_writable(bhc.round_id)
    )
  );

create policy bad_habit_violation_hits_update_own_current
  on public.bad_habit_violation_hits
  for update
  to authenticated
  using (
    exists (
      select 1 from public.bad_habit_checkins bhc
      where bhc.id = checkin_id
        and bhc.participant_id = public.current_participant_id()
        and public.is_active_participant()
        and public.checkin_date_is_editable(bhc.date)
        and public.round_is_writable(bhc.round_id)
    )
  )
  with check (
    exists (
      select 1 from public.bad_habit_checkins bhc
      where bhc.id = checkin_id
        and bhc.participant_id = public.current_participant_id()
        and public.is_active_participant()
        and public.checkin_date_is_editable(bhc.date)
        and public.round_is_writable(bhc.round_id)
    )
  );

create policy bad_habit_violation_hits_admin_all
  on public.bad_habit_violation_hits
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
