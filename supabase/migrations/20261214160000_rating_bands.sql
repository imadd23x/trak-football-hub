-- TRAK-812 (IDP 2/27, index TRAK-810; Imad, 14 Dec): the four rating bands. A coach rates Technical, Tactical,
-- Physical and Attitude; work_rate and coachability stay empty. A squad whose age group is U12 or younger rates the same
-- four in three stages (0 Exploring, 1 Emerging, 2 Consistent), scale 'stages'. Six-area assessments and every sent
-- report stay exactly as they are.
--
-- * scale: 'bands' (0 to 10, every assessment so far) or 'stages' (0 to 2).
-- * work_rate and coachability may be empty, both or neither; in stages, always empty.
-- * The overall (coach_rating) is the average of the areas that hold a score: of four, or of six as before. Stages
--   have no overall band, so it stays empty there (the app already says "Not assessed" for an empty overall).
-- * The five card columns written beside the ratings (consistency, impact, workrate, technique, spirit) may be empty:
--   nothing reads them, and the two that need work_rate or coachability have nothing to work from.
-- * publish_evaluation() and save_assessment_with_objectives() take four or six ratings and a scale.
-- * trak_private.player_report() stops dropping assessments without all six (its filter was a no-op while the
--   columns couldn't be empty), and each assessment in a report says its scale.

ALTER TABLE public.coach_assessments
  ADD COLUMN scale text NOT NULL DEFAULT 'bands' CHECK (scale IN ('bands', 'stages')),
  ALTER COLUMN work_rate DROP NOT NULL,
  ALTER COLUMN coachability DROP NOT NULL,
  ALTER COLUMN consistency DROP NOT NULL,
  ALTER COLUMN impact DROP NOT NULL,
  ALTER COLUMN workrate DROP NOT NULL,
  ALTER COLUMN technique DROP NOT NULL,
  ALTER COLUMN spirit DROP NOT NULL,
  ADD CONSTRAINT coach_assessments_rating_shape CHECK (
    (work_rate IS NULL) = (coachability IS NULL)
    AND (scale = 'bands' OR (work_rate IS NULL AND technical BETWEEN 0 AND 2 AND tactical BETWEEN 0 AND 2
      AND physical BETWEEN 0 AND 2 AND attitude BETWEEN 0 AND 2)));
ALTER TABLE public.coach_assessments ALTER COLUMN coach_rating SET EXPRESSION AS (
  CASE WHEN scale = 'stages' THEN NULL
  ELSE ROUND((technical + tactical + attitude + physical + coalesce(work_rate, 0) + coalesce(coachability, 0))::numeric
    / CASE WHEN work_rate IS NULL THEN 4 ELSE 6 END, 1) END);
COMMENT ON COLUMN public.coach_assessments.scale IS
  'TRAK-812: bands (0 to 10) or stages (0 to 2, U12 and under). Stages and four-area assessments leave work_rate and coachability empty.';

-- ── Report day: four or six ratings, and a scale ────────────────────────────
-- As 20261126090000, with only the TRAK-812 lines changed.
CREATE OR REPLACE FUNCTION public.publish_evaluation(p_plan_id uuid, p_due_on date, p_players jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_plan public.season_plans%ROWTYPE;
 v_list jsonb := coalesce(p_players, '[]'::jsonb);
 v_today date;
 v_last date;
 v_open date;
 v_evaluation uuid;
 v_coach_name text;
 v_item jsonb;
 v_id uuid;
 v_age_group text;
 v_assessment uuid;
 v_note text;
 v_out jsonb := '[]'::jsonb;
BEGIN
 -- Locks the plan, so two publishes run one after the other.
 SELECT * INTO v_plan FROM public.season_plans p WHERE p.id = p_plan_id AND p.coach_user_id = (SELECT auth.uid()) FOR UPDATE;
 IF NOT FOUND OR NOT public.is_coach() OR NOT trak_private.coaches_squad(v_plan.squad) THEN
  RAISE EXCEPTION 'This season plan isn''t one of yours' USING ERRCODE = '42501';
 END IF;
 IF NOT public.feature_on('season_plan') THEN
  RAISE EXCEPTION 'The season plan is switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF v_plan.shared_at IS NULL OR v_plan.starts_on IS NULL OR v_plan.ends_on IS NULL THEN
  RAISE EXCEPTION 'Share the season plan first: the reports follow it' USING ERRCODE = 'P0001';
 END IF;
 v_today := (now() AT TIME ZONE trak_private.academy_time_zone(public.my_coach_organization_id()))::date;
 IF p_due_on IS NULL OR p_due_on > v_today THEN
  RAISE EXCEPTION 'These reports aren''t due yet' USING ERRCODE = 'P0001';
 END IF;
 IF p_due_on < v_plan.starts_on OR p_due_on > v_plan.ends_on THEN
  RAISE EXCEPTION 'That report day isn''t in this season' USING ERRCODE = 'P0001';
 END IF;
 SELECT max(e.due_on) INTO v_last FROM public.season_evaluations e WHERE e.plan_id = v_plan.id AND e.closed_at IS NOT NULL;
 IF v_last IS NOT NULL AND p_due_on <= v_last THEN
  RAISE EXCEPTION 'These reports are already sent' USING ERRCODE = 'P0001';
 END IF;
 -- A report day some players were already sent: the rest go in it, on its date.
 SELECT e.id, e.due_on INTO v_evaluation, v_open FROM public.season_evaluations e WHERE e.plan_id = v_plan.id AND e.closed_at IS NULL;
 IF v_open IS NOT NULL AND v_open <> p_due_on THEN
  RAISE EXCEPTION 'Send the rest of the reports due % first', to_char(v_open, 'FMDD Mon') USING ERRCODE = 'P0001';
 END IF;

 -- Two checks, not one OR: jsonb_array_length() refuses what isn't an array, and SQL picks its own order.
 IF jsonb_typeof(v_list) <> 'array' THEN
  RAISE EXCEPTION 'A report day sends at least one player' USING ERRCODE = '22023';
 END IF;
 -- Everyone already sent one by one: the squad's Send only closes the day.
 IF jsonb_array_length(v_list) = 0 AND v_evaluation IS NULL THEN
  RAISE EXCEPTION 'A report day sends at least one player' USING ERRCODE = '22023';
 END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e
     WHERE jsonb_typeof(e) <> 'object' OR jsonb_typeof(e -> 'squad_player_id') IS DISTINCT FROM 'string'
       OR (e ? 'note' AND jsonb_typeof(e -> 'note') NOT IN ('string', 'null'))
       OR char_length(coalesce(e ->> 'note', '')) > 300
       -- TRAK-812: a scale, bands (0 to 10, the default) or stages (0 to 2, U12 and under).
       OR (e ? 'scale' AND (jsonb_typeof(e -> 'scale') <> 'string' OR e ->> 'scale' NOT IN ('bands', 'stages')))
       OR EXISTS (SELECT 1 FROM unnest(ARRAY['work_rate', 'tactical', 'attitude', 'technical', 'physical', 'coachability']) k
         WHERE CASE WHEN jsonb_typeof(e -> k) = 'number'
           THEN NOT ((e ->> k)::numeric BETWEEN 0 AND CASE WHEN e ->> 'scale' = 'stages' THEN 2 ELSE 10 END
             AND (e ->> k)::numeric % 1 = 0)
           -- The four rating bands leave work_rate and coachability out; the other four always come.
           ELSE k NOT IN ('work_rate', 'coachability') OR coalesce(jsonb_typeof(e -> k), 'null') <> 'null' END)
       OR (coalesce(jsonb_typeof(e -> 'work_rate'), 'null') = 'null') <> (coalesce(jsonb_typeof(e -> 'coachability'), 'null') = 'null')
       OR (e ->> 'scale' = 'stages' AND jsonb_typeof(e -> 'work_rate') = 'number'))
   OR (SELECT count(DISTINCT e ->> 'squad_player_id') FROM jsonb_array_elements(v_list) e) <> jsonb_array_length(v_list) THEN
  RAISE EXCEPTION 'Each player comes once, with four or six whole ratings from 0 to 10 (0 to 2 in stages) and a note of up to 300 characters' USING ERRCODE = '22023';
 END IF;

 SELECT nullif(btrim(p.full_name), '') INTO v_coach_name FROM public.profiles p WHERE p.user_id = auth.uid();
 IF v_evaluation IS NULL THEN
  INSERT INTO public.season_evaluations (plan_id, due_on, published_by) VALUES (v_plan.id, p_due_on, auth.uid())
   RETURNING id INTO v_evaluation;
 ELSE
  UPDATE public.season_evaluations SET closed_at = now() WHERE id = v_evaluation;
 END IF;
 FOR v_item IN SELECT e FROM jsonb_array_elements(v_list) e LOOP
  v_id := (v_item ->> 'squad_player_id')::uuid;
  IF NOT public.squad_player_is_mine(v_id) THEN
   RAISE EXCEPTION 'Not authorized for this squad player' USING ERRCODE = '42501';
  END IF;
  SELECT btrim(coalesce(sp.age_group, '')) INTO v_age_group FROM public.squad_players sp WHERE sp.id = v_id;
  IF v_age_group IS DISTINCT FROM v_plan.squad THEN
   RAISE EXCEPTION 'A player in this report day is in another squad' USING ERRCODE = '22023';
  END IF;
  -- As the assessment's own rules: nothing is recorded about a child waiting for a parent.
  IF trak_private.squad_player_consent_required(v_id) THEN
   RAISE EXCEPTION 'Waiting for consent: nothing is recorded about this player yet' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.coach_assessments a WHERE a.evaluation_id = v_evaluation AND a.squad_player_id = v_id) THEN
   RAISE EXCEPTION 'This player''s report is already sent' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.coach_assessments (coach_user_id, coach_name_snapshot, squad_player_id, session_id, appearance,
    work_rate, tactical, attitude, technical, physical, coachability,
    consistency, impact, workrate, technique, spirit, published_at, evaluation_id, scale)
  SELECT auth.uid(), v_coach_name, v_id, NULL, NULL,
    r.work_rate, r.tactical, r.attitude, r.technical, r.physical, r.coachability,
    r.attitude, r.technical, r.work_rate, round((r.technical + r.tactical) / 2.0)::integer, round((r.attitude + r.coachability) / 2.0)::integer,
    -- TRAK-585: published, as before TRAK-532: the player and parents read the bands as any published assessment's.
    now(), v_evaluation, coalesce(v_item ->> 'scale', 'bands')
  FROM (SELECT (v_item ->> 'work_rate')::integer AS work_rate, (v_item ->> 'tactical')::integer AS tactical,
      (v_item ->> 'attitude')::integer AS attitude, (v_item ->> 'technical')::integer AS technical,
      (v_item ->> 'physical')::integer AS physical, (v_item ->> 'coachability')::integer AS coachability) r
  RETURNING id INTO v_assessment;
  v_note := btrim(coalesce(v_item ->> 'note', ''));
  IF v_note <> '' THEN
   INSERT INTO public.coach_shared_feedback (assessment_id, coach_user_id, body, published_at)
    VALUES (v_assessment, auth.uid(), v_note, now());
  END IF;
  v_out := v_out || jsonb_build_array(jsonb_build_object('squad_player_id', v_id, 'assessment_id', v_assessment));
 END LOOP;
 RETURN jsonb_build_object('evaluation_id', v_evaluation, 'due_on', p_due_on, 'assessments', v_out);
END $$;

-- ── The report counts every assessment ─────────────────────────────────────
-- As 20261122170000, with only the TRAK-812 lines changed.
CREATE OR REPLACE FUNCTION trak_private.player_report(p_squad_player_id uuid, p_report_day date, p_last_report_day date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
 v_sp public.squad_players%ROWTYPE;
 v_zone text;
 v_season date;
 v_from date;
 v_out jsonb;
BEGIN
 SELECT * INTO v_sp FROM public.squad_players sp WHERE sp.id = p_squad_player_id;
 IF p_report_day IS NULL OR (p_last_report_day IS NOT NULL AND p_last_report_day >= p_report_day) THEN
  RAISE EXCEPTION 'A report day comes after the last one' USING ERRCODE = '22023';
 END IF;
 v_zone := trak_private.academy_time_zone(v_sp.organization_id);
 SELECT pl.starts_on INTO v_season FROM public.season_plans pl
  WHERE pl.coach_user_id = v_sp.coach_user_id AND pl.squad = btrim(v_sp.age_group);
 -- Without a plan's start, the season starts on 1 July, as everywhere else in the app (seasonWindow()).
 v_season := coalesce(v_season, make_date(extract(year FROM p_report_day)::int - CASE WHEN extract(month FROM p_report_day) >= 7 THEN 0 ELSE 1 END, 7, 1));
 v_from := coalesce(p_last_report_day + 1, v_season);
 v_season := least(v_season, v_from);

 WITH assessed AS (
  SELECT ca.id, coalesce(se.due_on, (ca.created_at AT TIME ZONE v_zone)::date) AS day, ca.created_at,
    ca.work_rate, ca.tactical, ca.attitude, ca.technical, ca.physical, ca.coachability, ca.scale
  FROM public.coach_assessments ca
  LEFT JOIN public.season_evaluations se ON se.id = ca.evaluation_id
  -- TRAK-812: every assessment counts, four rating bands or six areas; work_rate and coachability may be empty.
  WHERE ca.squad_player_id = v_sp.id AND ca.coach_user_id = v_sp.coach_user_id
 ), answers AS (
  SELECT op.player_objective_id AS objective_id, op.status, se.due_on AS day, se.published_at AS at
  FROM public.objective_progress op JOIN public.season_evaluations se ON se.id = op.evaluation_id
  UNION ALL
  SELECT ao.player_objective_id, ao.status, a.day, a.created_at
  FROM public.assessment_objectives ao JOIN assessed a ON a.id = ao.assessment_id
  WHERE ao.status IS NOT NULL
 ), objectives AS (
  SELECT po.id, po.title, po.slot, po.status, po.created_at
  FROM public.player_objectives po
  WHERE po.squad_player_id = v_sp.id
    AND (po.created_at AT TIME ZONE v_zone)::date <= p_report_day
    AND (po.status = 'open' OR (po.status = 'met' AND (po.retired_at AT TIME ZONE v_zone)::date >= v_from))
 ), trainings AS (
  SELECT s.id, EXISTS (SELECT 1 FROM public.session_attendance a
    WHERE a.session_id = s.id AND a.squad_player_id = v_sp.id AND a.status = 'present') AS here
  FROM public.coach_sessions s
  WHERE s.coach_user_id = v_sp.coach_user_id AND s.session_type = 'training'
    AND s.session_date BETWEEN v_from AND p_report_day
    AND (s.squad IS NULL OR s.squad = btrim(v_sp.age_group))
    AND v_sp.created_at < ((s.session_date + 1)::timestamp AT TIME ZONE 'UTC')
    AND EXISTS (SELECT 1 FROM public.session_attendance a WHERE a.session_id = s.id AND a.status = 'present')
 )
 SELECT jsonb_build_object(
  'squad_player_id', v_sp.id,
  'player_name', v_sp.player_name,
  'squad', btrim(v_sp.age_group),
  'season_starts_on', v_season,
  'period_from', v_from,
  'report_day', p_report_day,
  'last_report_day', p_last_report_day,
  'assessments', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'day', a.day,
      'work_rate', a.work_rate, 'tactical', a.tactical, 'attitude', a.attitude,
      'technical', a.technical, 'physical', a.physical, 'coachability', a.coachability, 'scale', a.scale) ORDER BY a.day, a.created_at)
    FROM assessed a WHERE a.day BETWEEN v_season AND p_report_day), '[]'::jsonb),
  -- The latest from before the season: his bands until his first assessment of it.
  'before_season', (SELECT jsonb_build_object('id', a.id, 'day', a.day,
      'work_rate', a.work_rate, 'tactical', a.tactical, 'attitude', a.attitude,
      'technical', a.technical, 'physical', a.physical, 'coachability', a.coachability, 'scale', a.scale)
    FROM assessed a WHERE a.day < v_season ORDER BY a.day DESC, a.created_at DESC LIMIT 1),
  'matches', coalesce((SELECT jsonb_agg(jsonb_build_object('event_id', e.id, 'day', e.event_date,
      'opponent', e.opponent, 'home_away', e.home_away, 'our_score', ge.our_score, 'their_score', ge.their_score,
      'job', coalesce(gp.job, ''), 'played', gep.played,
      'did_job', CASE WHEN gep.played THEN gep.did_job END,
      'against_expectation', CASE WHEN gep.played THEN gep.against_expectation END) ORDER BY e.event_date, e.start_time)
    FROM public.game_evaluation_players gep
    JOIN public.game_evaluations ge ON ge.event_id = gep.event_id AND ge.published_at IS NOT NULL
    JOIN public.coach_calendar_events e ON e.id = gep.event_id AND e.coach_user_id = v_sp.coach_user_id
    LEFT JOIN public.game_plan_players gp ON gp.event_id = gep.event_id AND gp.squad_player_id = gep.squad_player_id
    WHERE gep.squad_player_id = v_sp.id AND e.event_date BETWEEN v_from AND p_report_day), '[]'::jsonb),
  'objectives', coalesce((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title,
      'at_last_report', CASE WHEN p_last_report_day IS NOT NULL THEN (SELECT x.status FROM answers x
        WHERE x.objective_id = o.id AND x.day <= p_last_report_day ORDER BY x.day DESC, x.at DESC LIMIT 1) END,
      'now', (SELECT x.status FROM answers x WHERE x.objective_id = o.id AND x.day <= p_report_day ORDER BY x.day DESC, x.at DESC LIMIT 1))
      ORDER BY o.status = 'met', o.slot, o.created_at)
    FROM objectives o), '[]'::jsonb),
  'trainings', jsonb_build_object('attended', (SELECT count(*) FILTER (WHERE t.here) FROM trainings t),
    'total', (SELECT count(*) FROM trainings t))
 ) INTO v_out;
 RETURN v_out;
END $$;

-- ── Assess player's save: a scale too ───────────────────────────────────────
-- As 20261122120000, with only the TRAK-812 lines changed.
CREATE OR REPLACE FUNCTION public.save_assessment_with_objectives(p_assessment_id uuid, p_row jsonb, p_progress jsonb, p_add jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
 r public.coach_assessments;
 v_id uuid;
BEGIN
 IF jsonb_typeof(p_row) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'The assessment comes as one object' USING ERRCODE = '22023';
 END IF;
 r := jsonb_populate_record(NULL::public.coach_assessments, p_row);
 IF p_assessment_id IS NULL THEN
  INSERT INTO public.coach_assessments (coach_user_id, coach_name_snapshot, squad_player_id, work_rate, tactical, attitude,
    technical, physical, coachability, consistency, impact, workrate, technique, spirit, published_at, scale)
   VALUES (auth.uid(), r.coach_name_snapshot, r.squad_player_id, r.work_rate, r.tactical, r.attitude, r.technical, r.physical,
    r.coachability, r.consistency, r.impact, r.workrate, r.technique, r.spirit,
    CASE WHEN p_row ? 'published_at' THEN r.published_at ELSE now() END, coalesce(r.scale, 'bands'))
   RETURNING id INTO v_id;
 ELSE
  UPDATE public.coach_assessments ca SET coach_name_snapshot = r.coach_name_snapshot, work_rate = r.work_rate,
    tactical = r.tactical, attitude = r.attitude, technical = r.technical, physical = r.physical,
    coachability = r.coachability, consistency = r.consistency, impact = r.impact, workrate = r.workrate,
    technique = r.technique, spirit = r.spirit, scale = coalesce(r.scale, 'bands'),
    published_at = CASE WHEN p_row ? 'published_at' THEN r.published_at ELSE ca.published_at END
   WHERE ca.id = p_assessment_id AND ca.coach_user_id = auth.uid() AND ca.squad_player_id = r.squad_player_id
   RETURNING ca.id INTO v_id;
 END IF;
 IF v_id IS NULL THEN
  -- What the direct update said by matching nothing: refused, deleted or moved since the page loaded.
  RAISE EXCEPTION 'Nothing was saved' USING ERRCODE = '42501';
 END IF;
 PERFORM trak_private.save_assessment_objectives(v_id, p_progress, p_add);
 RETURN v_id;
END $$;
