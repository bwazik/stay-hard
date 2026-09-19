-- Migration: bad_habits v2 values (3/4/5 by difficulty, uncapped).
-- Spec: docs/02-database-schema.md ("Bad habits") and docs/03-scoring-rules.md.
-- Locked mapping: الأفلام أو المسلسلات 3 · الغيبة/الشتايم/الكذب/الأغاني 4 ·
-- التدخين أو الشيشة/الڤيب/الإباحية/غض البصر 5. Names are normalized to the
-- canonical spellings (some live rows use unhamzated variants). Idempotent:
-- updates match either spelling; inserts use WHERE NOT EXISTS (no unique
-- constraint on name exists, so the pre-check prevents duplicates).
-- Streak mechanics are untouched — the engine replays points_per_day live.

update public.bad_habits set name = 'الأفلام أو المسلسلات', points_per_day = 3
  where name in ('الأفلام او المسلسلات', 'الأفلام أو المسلسلات');
update public.bad_habits set name = 'الغيبة', points_per_day = 4
  where name = 'الغيبة';
update public.bad_habits set name = 'الشتايم', points_per_day = 4
  where name = 'الشتايم';
update public.bad_habits set name = 'الكذب', points_per_day = 4
  where name = 'الكذب';
update public.bad_habits set name = 'الأغاني', points_per_day = 4
  where name = 'الأغاني';
update public.bad_habits set name = 'التدخين أو الشيشة', points_per_day = 5
  where name in ('التدخين او الشيشة', 'التدخين أو الشيشة');
update public.bad_habits set name = 'الڤيب', points_per_day = 5
  where name = 'الڤيب';
update public.bad_habits set name = 'الإباحية / ضرب العشرة', points_per_day = 5
  where name in ('ضرب العشرة والاباحية', 'الإباحية / ضرب العشرة');
update public.bad_habits set name = 'غض البصر', points_per_day = 5
  where name = 'غض البصر';

insert into public.bad_habits (name, points_per_day)
select v.name, v.points
from (values
  ('الأفلام أو المسلسلات', 3),
  ('الغيبة', 4),
  ('الشتايم', 4),
  ('الكذب', 4),
  ('الأغاني', 4),
  ('التدخين أو الشيشة', 5),
  ('الڤيب', 5),
  ('الإباحية / ضرب العشرة', 5),
  ('غض البصر', 5)
) as v(name, points)
where not exists (select 1 from public.bad_habits bh where bh.name = v.name);
