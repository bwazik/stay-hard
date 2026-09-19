-- Migration: prayer_checkins.status nullable (v2 uses prayed_at).
-- Migration 34 dropped the status CHECK but left NOT NULL, which rejects
-- v2 rows. Status is legacy-only now (grandfathered rows); v2 writes
-- prayed_at + location + khutbah. Nullable, no default, no validation.

alter table public.prayer_checkins
  alter column status drop not null;
