-- Migration: Add delete_bad_habit function for permanent habit removal
create or replace function public.delete_bad_habit(p_habit_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if not public.is_admin() then
    raise exception 'غير مصرح';
  end if;

  -- Collect participants and rounds affected by deleting these check-ins
  create temp table if not exists _affected_prs (
    participant_id uuid,
    round_id uuid
  ) on commit drop;

  truncate _affected_prs;

  insert into _affected_prs (participant_id, round_id)
  select distinct participant_id, round_id
  from public.bad_habit_checkins
  where bad_habit_id = p_habit_id;

  -- 1. Delete hits attached to checkins or violations of this habit
  delete from public.bad_habit_violation_hits
  where checkin_id in (
    select id from public.bad_habit_checkins where bad_habit_id = p_habit_id
  ) or violation_id in (
    select id from public.bad_habit_violations where bad_habit_id = p_habit_id
  );

  -- 2. Delete violations of this habit
  delete from public.bad_habit_violations
  where bad_habit_id = p_habit_id;

  -- 3. Delete check-ins of this habit
  delete from public.bad_habit_checkins
  where bad_habit_id = p_habit_id;

  -- 4. Delete participant opt-ins for this habit
  delete from public.participant_bad_habits
  where bad_habit_id = p_habit_id;

  -- 5. Delete the habit itself
  delete from public.bad_habits
  where id = p_habit_id;

  -- 6. Recalculate scores for all affected participants
  for r in select distinct participant_id, round_id from _affected_prs loop
    perform public.recalculate_scores(r.participant_id, r.round_id);
  end loop;
end;
$$;

grant execute on function public.delete_bad_habit(uuid) to authenticated;
