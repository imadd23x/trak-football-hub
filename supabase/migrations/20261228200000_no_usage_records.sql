-- TRAK-1043 (Imad, 28 Dec): Trak keeps no usage records of what a player, a parent or a coach opens or when.
--
-- telemetry_events held one row per event, with the user's ID and the exact time, and nothing checked consent first.
-- The app no longer writes it (src/lib/telemetry.ts is gone). This closes the table to every app role, so a tab still
-- running an older build can't write either, and retires the reports that read it:
--
--   pilot_retention, pilot_weekly_active    who came back each week, one row per person
--   pilot_j7_opens                          who opened which assessment or report
--   pilot_time_to_assess                    how long a coach took
--   pilot_rating_agreement                  the blind weekly call, never used (no app code wrote it)
--   pilot_activation                        player names and parent emails beside when they joined
--
-- What J7 still answers, a coach's assessments this week, is counted from the assessments themselves. The one count
-- about families, how many were given their child's report, is the next migration's.
--
-- The rows already in the table stay until their deletion is agreed: this migration deletes no data.

-- ── The table: nobody writes, nobody reads ──────────────────────────────────
DROP POLICY IF EXISTS "Users can append own telemetry" ON public.telemetry_events;
REVOKE ALL ON TABLE public.telemetry_events FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON TABLE public.telemetry_events IS
  'Closed (TRAK-1043, 28 Dec 2026). Trak keeps no usage records: no role writes or reads this table. Its old rows wait for deletion.';

-- ── The reports ─────────────────────────────────────────────────────────────
DROP VIEW public.pilot_scorecard;
DROP VIEW public.pilot_retention;
DROP VIEW public.pilot_weekly_active;
DROP VIEW public.pilot_time_to_assess;
DROP VIEW public.pilot_rating_agreement;
DROP VIEW public.pilot_activation;
DROP VIEW public.pilot_j7_this_week;
DROP VIEW public.pilot_j7_opens;
DROP VIEW public.pilot_j7_assessments;
DROP FUNCTION public.pilot_event_assessment_id(jsonb);
DROP FUNCTION public.pilot_event_evaluation_id(jsonb);

-- J7: one row per assessment a pilot coach made, in the pilot week it was made. An edit is the same assessment, so it
-- doesn't count again. pilot_counts_user() keeps synthetic and other academies' coaches out, as before.
CREATE VIEW public.pilot_j7_assessments WITH (security_invoker = true) AS
SELECT
  public.pilot_week(ca.created_at) AS week,
  ca.coach_user_id,
  ca.id                            AS assessment_id,
  ca.created_at                    AS first_saved_at
FROM public.coach_assessments ca
JOIN public.profiles p ON p.user_id = ca.coach_user_id AND p.role = 'coach'
WHERE public.pilot_counts_user(ca.coach_user_id);

COMMENT ON VIEW public.pilot_j7_assessments IS
  'J7. One row per assessment by a pilot coach, in the pilot week it was made, from coach_assessments. Synthetic and non-pilot accounts excluded.';

-- Every pilot coach appears, with 0 if they assessed nobody.
CREATE VIEW public.pilot_j7_this_week WITH (security_invoker = true) AS
WITH wk AS (SELECT public.pilot_week(now()) AS week)
SELECT wk.week, 'assessments'::text AS metric, p.full_name AS coach, p.user_id AS coach_user_id,
       (SELECT count(*) FROM public.pilot_j7_assessments a
         WHERE a.week = wk.week AND a.coach_user_id = p.user_id) AS value
FROM wk CROSS JOIN public.profiles p
WHERE p.role = 'coach'
  AND p.user_id IN (SELECT c.coach_user_id FROM public.pilot_coach_ids() c)
  AND public.pilot_counts_user(p.user_id);

COMMENT ON VIEW public.pilot_j7_this_week IS
  'J7, the one-minute answer: SELECT * FROM pilot_j7_this_week; One row per pilot coach: their assessments this week.';

-- The older weekly roll-up, without the numbers that came from the retired reports.
CREATE VIEW public.pilot_scorecard WITH (security_invoker = true) AS
WITH weeks AS (
  SELECT generate_series(1, (SELECT weeks FROM public.pilot_config WHERE id)) AS week
)
SELECT
  w.week,
  (SELECT round(100.0 * count(*) FILTER (WHERE logged) / NULLIF(count(*), 0), 1)
     FROM public.pilot_match_coverage c WHERE c.week = w.week)            AS match_coverage_pct,
  (SELECT round(100.0 * count(*) FILTER (WHERE assessed_within_48h) / NULLIF(count(*), 0), 1)
     FROM public.pilot_assessment_rate a WHERE a.week = w.week)           AS assessment_rate_pct,
  (SELECT round(100.0 * count(*) FILTER (WHERE agrees) / NULLIF(count(*), 0), 1)
     FROM public.pilot_rating_agreement_derived r WHERE r.week = w.week)  AS rating_agreement_pct,
  (SELECT count(*) FROM public.pilot_safeguarding_checks)                 AS safeguarding_flags
FROM weeks w
ORDER BY w.week;

COMMENT ON VIEW public.pilot_scorecard IS
  'One row per pilot week, from the records the service keeps anyway (matches, assessments). No usage numbers since TRAK-1043.';

-- Reports are service_role only, like every pilot_* view.
REVOKE ALL ON TABLE public.pilot_j7_assessments, public.pilot_j7_this_week, public.pilot_scorecard
  FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.pilot_j7_assessments, public.pilot_j7_this_week, public.pilot_scorecard TO service_role;
