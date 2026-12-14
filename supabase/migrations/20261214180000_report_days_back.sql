-- TRAK-816 (IDP 6/27, Imad 14 Dec): report days come every 4, 6, 8 or 12 weeks, counted back from the season's last
-- day, so the last report goes out on it. No academy uses season plans yet (Imad, 14 Dec), so every plan moves now:
-- every month to 4 weeks, every 3 or 6 months to 12, Custom weeks to the nearest choice. The shared copy moves with it,
-- so nothing waits under Not shared yet: the trigger that would say so, and the one that stamps updated_at, sit out
-- this one statement. eval_day stays but is no longer read: a report day falls on the season's last day's weekday.
CREATE FUNCTION pg_temp.report_every(every text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN every IS NULL THEN NULL
    WHEN every = 'month' THEN '4w'
    WHEN every IN ('3m', '6m') THEN '12w'
    WHEN every ~ '^\d+w$' AND left(every, -1)::int <= 5 THEN '4w'
    WHEN every ~ '^\d+w$' AND left(every, -1)::int <= 7 THEN '6w'
    WHEN every ~ '^\d+w$' AND left(every, -1)::int <= 10 THEN '8w'
    ELSE '12w'
  END
$$;

ALTER TABLE public.season_plans
  DROP CONSTRAINT season_plans_eval_every_check,
  DROP CONSTRAINT season_plans_shared_eval_every_check;

ALTER TABLE public.season_plans DISABLE TRIGGER season_plans_fixed_columns;
ALTER TABLE public.season_plans DISABLE TRIGGER season_plans_updated_at;
UPDATE public.season_plans
   SET eval_every = pg_temp.report_every(eval_every), shared_eval_every = pg_temp.report_every(shared_eval_every);
ALTER TABLE public.season_plans ENABLE TRIGGER season_plans_fixed_columns;
ALTER TABLE public.season_plans ENABLE TRIGGER season_plans_updated_at;

ALTER TABLE public.season_plans
  ALTER COLUMN eval_every SET DEFAULT '6w',
  ADD CONSTRAINT season_plans_eval_every_check CHECK (eval_every IN ('4w', '6w', '8w', '12w')),
  ADD CONSTRAINT season_plans_shared_eval_every_check CHECK (shared_eval_every IN ('4w', '6w', '8w', '12w'));
