-- Migration: app_settings (global application settings & feature toggles)
-- Allows admins to toggle features like leaderboard and statistics visibility.
-- RLS: readable by all authenticated users; writable by admins only.

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

grant select on public.app_settings to authenticated;
grant insert, update, delete on public.app_settings to authenticated;
grant all on public.app_settings to service_role;

create policy app_settings_select_all
  on public.app_settings
  for select
  to authenticated
  using (true);

create policy app_settings_admin_all
  on public.app_settings
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Seed default setting: leaderboard_hidden = false
insert into public.app_settings (key, value)
values ('leaderboard_hidden', 'false'::jsonb)
on conflict (key) do nothing;

-- Helper function to check if leaderboard is hidden
create or replace function public.is_leaderboard_hidden()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(
    (select (value = 'true'::jsonb or value->>0 = 'true') from public.app_settings where key = 'leaderboard_hidden'),
    false
  );
$$;

grant execute on function public.is_leaderboard_hidden() to authenticated;
