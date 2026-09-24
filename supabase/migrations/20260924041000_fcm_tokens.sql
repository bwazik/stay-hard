-- Migration: fcm_tokens (multi-device push registration).
-- Port of Gymz users.fcm_token, normalized to one row per device token so a
-- participant can be logged in on multiple devices simultaneously
-- (docs/04-auth.md requirement). Tokens are opaque device identifiers —
-- never point values, never trusted for scoring.
--
-- Server-side sending (FCM HTTP v1 via the reused Gymz Firebase project) is
-- wired later once the event catalog is decided; this migration only builds
-- the registration pipe. The service-account secret stays server-only
-- (Vercel env); only the public web config + VAPID key reach the client.

create table public.fcm_tokens (
  token text primary key,
  participant_id uuid not null references public.participants (id),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index fcm_tokens_participant_idx
  on public.fcm_tokens (participant_id);

alter table public.fcm_tokens enable row level security;

grant select, insert, update, delete on public.fcm_tokens to authenticated;

-- A device registers / refreshes / unregisters its own token only.
create policy fcm_tokens_select_own
  on public.fcm_tokens
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

create policy fcm_tokens_insert_own
  on public.fcm_tokens
  for insert
  to authenticated
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
  );

create policy fcm_tokens_update_own
  on public.fcm_tokens
  for update
  to authenticated
  using (participant_id = public.current_participant_id())
  with check (participant_id = public.current_participant_id());

create policy fcm_tokens_delete_own
  on public.fcm_tokens
  for delete
  to authenticated
  using (participant_id = public.current_participant_id());

create policy fcm_tokens_admin_all
  on public.fcm_tokens
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
