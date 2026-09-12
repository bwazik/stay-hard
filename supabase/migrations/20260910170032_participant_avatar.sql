-- Migration: participant avatars (admin-managed).
-- Why: display photos on leaderboard/profile/admin rows. Uploads are
-- admin-only (no participant self-write exists anywhere in the permission
-- model); the bucket is public so <img> works without signed URLs, with
-- unguessable uuid paths + 2MB/mime limits as the guardrails.
-- Raw path is stored on participants.avatar_path; clients build the public
-- URL. Deletes are admin-only (old-file cleanup after replace/remove).

alter table participants
  add column avatar_path text;

comment on column participants.avatar_path is
  'Storage path inside the avatars bucket (e.g. avatars/<participant_id>/<uuid>.jpg), null = no photo. Admin-written only.';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
);

-- Public reads (public bucket URLs bypass JWT anyway; the policy documents
-- the intent and covers authenticated SDK reads).
create policy avatars_select
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

-- Admin-only writes via the existing is_admin() helper (SECURITY DEFINER,
-- already granted to authenticated). No folder restriction needed: admins
-- manage every participant by design.
create policy avatars_insert_admin
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and public.is_admin());

create policy avatars_update_admin
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and public.is_admin())
  with check (bucket_id = 'avatars' and public.is_admin());

create policy avatars_delete_admin
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and public.is_admin());

-- Expose avatar_path in the public projection (leaderboard + admin rows
-- show photos group-wide, same visibility as display names). username,
-- pin_hash and role stay out of the view, exactly as before.
create or replace view public.public_participants as
  select id, name, status, avatar_path
  from public.participants;
