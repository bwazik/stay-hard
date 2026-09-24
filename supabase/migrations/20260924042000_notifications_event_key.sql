-- Migration: notifications event_key (competitive anti-spam).
-- The coarse `type` column (general/reminder/streak/leaderboard/admin/test)
-- is the inbox category; `event_key` is the fine-grained identity used for
-- edge-triggering + cooldowns (passed_you:<id>, close_gap:<a>:<b>, top3,
-- rank_first, deadline:<date>, streak:<habit>:<date>, friday:<date>,
-- new_round). Server-side writers set it; participants can never write it
-- (no insert policy) nor change it (immutable trigger, extended below).

alter table public.notifications
  add column event_key text not null default 'general';

create index notifications_round_event_recent_idx
  on public.notifications (round_id, event_key, created_at desc);

create or replace function public.notifications_guard_immutable()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if public.is_admin() then
    return NEW;
  end if;
  if NEW.id is distinct from OLD.id
    or NEW.participant_id is distinct from OLD.participant_id
    or NEW.round_id is distinct from OLD.round_id
    or NEW.type is distinct from OLD.type
    or NEW.event_key is distinct from OLD.event_key
    or NEW.title is distinct from OLD.title
    or NEW.body is distinct from OLD.body
    or NEW.action_url is distinct from OLD.action_url
    or NEW.created_at is distinct from OLD.created_at then
    raise exception 'notifications: only read_at may be updated';
  end if;
  return NEW;
end;
$$;
