-- Seed: the six resolved bad habits with their default points/day.
-- Spec: docs/02-database-schema.md ("Seed data (resolved)") and
-- docs/03-scoring-rules.md ("Bad habits — resolved list and values").
-- 'Pornography / Masturbation' is one combined habit, not two. There is no
-- overall cap; points are additive to the 100-point daily base. Names are
-- the internal/developer-facing labels; Arabic UI labels are a display
-- concern (frontend string table), not a schema decision.

insert into public.bad_habits (name, points_per_day) values
  ('Smoking', 7),
  ('Vaping / Electronic Shisha', 7),
  ('Pornography / Masturbation', 8),
  ('Gossip', 4),
  ('Swearing', 4),
  ('Lying', 5);
