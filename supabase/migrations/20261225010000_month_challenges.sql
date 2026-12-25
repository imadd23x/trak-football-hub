-- TRAK-848 (index TRAK-810): the monthly challenges from January to September. my_month_challenges() gives the signed-in
-- player each month's progress and the day it was earned; my_badge_counts() (October to December) stays as it is. A badge
-- is written down when it's earned, so a coach's later correction changes the count and never the badge.
-- It must not be applied before the rules are approved on TRAK-848. They are all here: each month's targets in `rules`,
-- the first month that counts in v_first, the 14 days for late entries in `closes`.
--   way back:
--   DROP FUNCTION public.my_month_challenges();
--   DROP FUNCTION trak_private.month_challenges(date);
--   DROP TABLE public.month_badges;

CREATE TABLE public.month_badges (
  player_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The month's first day, so the same month can be earned again another year.
  month date NOT NULL CHECK (extract(day FROM month) = 1),
  earned_on date NOT NULL,
  -- A badge given by mistake is taken back by the operator, with a reason. The row stays, so it isn't given again.
  removed_at timestamptz,
  removed_reason text CHECK (btrim(removed_reason) <> ''),
  PRIMARY KEY (player_user_id, month),
  CONSTRAINT month_badges_removed_with_a_reason CHECK ((removed_at IS NULL) = (removed_reason IS NULL))
);
COMMENT ON TABLE public.month_badges IS
  'TRAK-848: the monthly challenges a player has earned, one per month and year. Read and written only through my_month_challenges(); taken back only by the operator.';
ALTER TABLE public.month_badges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.month_badges FROM PUBLIC, anon, authenticated;

-- p_today is for tests; the app's own function never sets it.
CREATE FUNCTION trak_private.month_challenges(p_today date)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_me uuid := (SELECT auth.uid());
 v_first constant date := DATE '2027-01-01';
 v_zone text;
 v_today date;
 v_season integer;
 v_out jsonb;
BEGIN
 -- my_badge_counts()'s door: the player only, with the badges switch on and consent in place.
 IF v_me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = v_me AND p.role = 'player')
   OR NOT public.family_feature_on('badges') OR public.player_consent_required(v_me) THEN
  RETURN NULL;
 END IF;
 v_zone := coalesce((SELECT o.time_zone FROM public.squad_players sp JOIN public.organizations o ON o.id = sp.organization_id
   WHERE sp.linked_player_id = v_me AND sp.status <> 'coach_departed' AND o.time_zone IS NOT NULL ORDER BY sp.created_at LIMIT 1), 'UTC');
 v_today := coalesce(p_today, (now() AT TIME ZONE v_zone)::date);
 -- This season by the 1 July rule (src/lib/squad/season.ts).
 v_season := extract(year FROM v_today - interval '6 months');
 WITH rules(id, mon, matches, trainings, weeks) AS (VALUES
  ('mjan', 1, NULL, 6, NULL), ('mfeb', 2, 2, 4, NULL), ('mmar', 3, NULL, 6, NULL), ('mapr', 4, 2, 4, NULL), ('mmay', 5, 3, 6, NULL),
  ('mjun', 6, NULL, 4, 2), ('mjul', 7, NULL, 2, 2), ('maug', 8, NULL, 3, 2), ('msep', 9, NULL, 6, NULL)
 ), dated AS (
  SELECT r.*, make_date(v_season + CASE WHEN r.mon < 7 THEN 1 ELSE 0 END, r.mon, 1) AS month FROM rules r
 ), months AS (
  -- A month from before the challenges started shows its next one.
  SELECT d.id, d.matches, d.trainings, d.weeks, x.month, (x.month + interval '1 month')::date AS next,
   -- The 14th day after the month ends: the last day to enter something from it.
   (x.month + interval '1 month')::date + 13 AS closes
  FROM dated d CROSS JOIN LATERAL (SELECT (CASE WHEN d.month < v_first THEN d.month + interval '1 year' ELSE d.month END)::date AS month) x
 ), mine AS (
  SELECT sp.id, sp.coach_user_id, btrim(sp.age_group) AS squad, sp.created_at
  FROM public.squad_players sp
  WHERE sp.linked_player_id = v_me AND sp.status <> 'coach_departed'
 ), things(kind, what, day, entered) AS (
  -- A training they were ticked at, from the day they joined; none whose event was cancelled.
  SELECT 'trainings', s.id::text, s.session_date, a.created_at
  FROM mine me
  JOIN public.coach_sessions s ON s.coach_user_id = me.coach_user_id AND (s.squad IS NULL OR s.squad = me.squad)
  JOIN public.session_attendance a ON a.session_id = s.id AND a.squad_player_id = me.id AND a.status = 'present'
  LEFT JOIN public.coach_calendar_events e ON e.id = s.event_id
  WHERE s.session_type = 'training' AND me.created_at < ((s.session_date + 1)::timestamp AT TIME ZONE 'UTC')
    AND e.status IS DISTINCT FROM 'cancelled'
  UNION ALL
  SELECT 'matches', m.event_id::text, m.event_date, m.published_at FROM public.matches_for_player() m WHERE m.played
  UNION ALL
  -- A Monday to Sunday week with a homework session done.
  SELECT 'weeks', date_trunc('week', d.done_on)::date::text, d.done_on, d.created_at
  FROM public.homework_done d JOIN public.player_homework h ON h.id = d.homework_id JOIN mine me ON me.id = h.squad_player_id
 ), counted AS (
  SELECT m.id, t.kind, t.what, min(t.day) AS day
  FROM months m JOIN things t ON t.day >= m.month AND t.day < m.next AND (t.entered AT TIME ZONE v_zone)::date <= m.closes
  GROUP BY m.id, t.kind, t.what
 ), routes AS (
  SELECT m.id, m.month, r.place, r.kind, r.target, count(c.what) AS n, (array_agg(c.day ORDER BY c.day))[r.target] AS hit_on
  FROM months m
  CROSS JOIN LATERAL (VALUES (1, 'matches', m.matches), (2, 'trainings', m.trainings), (3, 'weeks', m.weeks)) r(place, kind, target)
  LEFT JOIN counted c ON c.id = m.id AND c.kind = r.kind
  WHERE r.target IS NOT NULL
  GROUP BY m.id, m.month, r.place, r.kind, r.target
 ), won AS (
  INSERT INTO public.month_badges (player_user_id, month, earned_on)
  SELECT v_me, r.month, min(r.hit_on) FROM routes r WHERE r.hit_on IS NOT NULL GROUP BY r.month
  ON CONFLICT DO NOTHING
  RETURNING month, earned_on
 ), kept AS (
  SELECT w.month, w.earned_on FROM won w
  UNION ALL
  SELECT b.month, b.earned_on FROM public.month_badges b WHERE b.player_user_id = v_me AND b.removed_at IS NULL
 )
 SELECT jsonb_object_agg(m.id, jsonb_build_object(
   'month', m.month,
   'open', v_today >= m.month AND v_today < m.next,
   'earned_on', (SELECT k.earned_on FROM kept k WHERE k.month = m.month),
   'routes', (SELECT jsonb_agg(jsonb_build_object('by', r.kind, 'n', r.n, 'of', r.target) ORDER BY r.place) FROM routes r WHERE r.id = m.id)))
 INTO v_out FROM months m;
 RETURN v_out;
END $$;
REVOKE ALL ON FUNCTION trak_private.month_challenges(date) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.my_month_challenges()
RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT trak_private.month_challenges(NULL) $$;
REVOKE ALL ON FUNCTION public.my_month_challenges() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_month_challenges() TO authenticated;
COMMENT ON FUNCTION public.my_month_challenges() IS
  'TRAK-848: the signed-in player''s monthly challenges, January to September: each month''s progress and the day it was earned, which is kept. NULL for anyone else, with the badges switch off or consent missing.';
