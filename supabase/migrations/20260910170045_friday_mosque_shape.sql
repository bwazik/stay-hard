-- Migration: allow the Friday-mosque row shape in the coherency check.
-- Locked flow: Friday mosque dhuhr carries no prayed_at by design (khutbah
-- choice only). The v2 check from migration 34 rejected that shape. The new
-- shape (prayed_at null + congregation + khutbah set) is accepted; which
-- dates may use it (Cairo Fridays) is enforced in server actions and the
-- engine, which cannot be expressed in a CHECK. NOT VALID keeps grandfathering
-- the legacy v1 rows.

alter table public.prayer_checkins
  drop constraint prayer_checkins_v2_coherency;

alter table public.prayer_checkins
  add constraint prayer_checkins_v2_coherency check (
    (prayed_at is null and location is null and khutbah is null)
    or (
      prayed_at is null
      and location = 'congregation'
      and khutbah is not null
    )
    or (
      prayed_at is not null
      and location is not null
      and location in ('home', 'congregation')
    )
  ) not valid;
