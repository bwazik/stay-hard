-- Migration: notifications (in-app inbox, Fadebook parity).
-- Full-page list at /notifications + bell badge in the nav. Event catalog
-- (reminder / streak / leaderboard / admin) is decided later; this migration
-- only builds the pipe.
--
-- Writes are server-side only (service_role bypasses RLS, or admin):
-- participants get NO insert/delete policy. Participants may UPDATE their own
-- rows, but the trigger below restricts that to flipping read_at (mark read)
-- — title/body/type/action_url are immutable (AGENTS.md #5: history is
-- immutable and never deleted).

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants (id),
  round_id uuid references public.rounds (id),
  type text not null default 'general',
  title text not null,
  body text,
  action_url text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_type
    check (type in ('general', 'reminder', 'streak', 'leaderboard', 'admin', 'test'))
);

create index notifications_participant_created_idx
  on public.notifications (participant_id, created_at desc);

create index notifications_participant_unread_idx
  on public.notifications (participant_id) where read_at is null;

alter table public.notifications enable row level security;

grant select, insert, update, delete on public.notifications to authenticated;

-- Own inbox, any date, any round.
create policy notifications_select_own
  on public.notifications
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

-- Mark-read only (see trigger below for the column guard).
create policy notifications_update_own_read
  on public.notifications
  for update
  to authenticated
  using (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
  )
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
  );

create policy notifications_admin_all
  on public.notifications
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Participants may only flip read_at; every other column is immutable.
-- Admins (server-side writers) bypass the check.
create function public.notifications_guard_immutable()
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
    or NEW.title is distinct from OLD.title
    or NEW.body is distinct from OLD.body
    or NEW.action_url is distinct from OLD.action_url
    or NEW.created_at is distinct from OLD.created_at then
    raise exception 'notifications: only read_at may be updated';
  end if;
  return NEW;
end;
$$;

create trigger notifications_guard_immutable_trg
  before update on public.notifications
  for each row execute function public.notifications_guard_immutable();
