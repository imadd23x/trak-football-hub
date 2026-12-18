-- TRAK-881 (Coach mockup 10/13, Imad 17 Dec): "Report cadence should start at 4 weeks and go up to 12 weeks in multiples
-- of 2". Report every is now 4, 6, 8, 10 or 12 weeks: both CHECKs take '10w'. Nothing else changes: every function that
-- reads the rhythm takes its weeks from the number (left(eval_every, -1)::int), and no row moves.
ALTER TABLE public.season_plans
  DROP CONSTRAINT season_plans_eval_every_check,
  DROP CONSTRAINT season_plans_shared_eval_every_check,
  ADD CONSTRAINT season_plans_eval_every_check CHECK (eval_every IN ('4w', '6w', '8w', '10w', '12w')),
  ADD CONSTRAINT season_plans_shared_eval_every_check CHECK (shared_eval_every IN ('4w', '6w', '8w', '10w', '12w'));
