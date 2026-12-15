-- TRAK-841 (Coach fixes 2/6, index TRAK-839; Imad, 15 Dec): on report day the coach can give their own homework for a
-- band rated low, as well as one of the set drills: a name (up to 60 characters) and what to do in their words (up to
-- 500). Makis was told in #build-players_ui on 15 Dec (DB11). A homework is a set drill or the coach's own, never both
-- or neither. Free text a child reads, kept as typed (trimmed), as a coach's note is. Existing homework is all set
-- drills, so nothing is filled in. The export lists every column of a homework, so it has the coach's words already.
--   way back: no own homework may be left first (DELETE FROM public.player_homework WHERE drill IS NULL), then
--   ALTER TABLE public.player_homework DROP CONSTRAINT player_homework_drill_or_own, DROP COLUMN title, DROP COLUMN steps,
--     ALTER COLUMN drill SET NOT NULL; and the two functions as 20261215000000 and 20261214240000 left them.

ALTER TABLE public.player_homework
  ALTER COLUMN drill DROP NOT NULL,
  ADD COLUMN title text CHECK (char_length(title) BETWEEN 1 AND 60 AND title = btrim(title)),
  ADD COLUMN steps text CHECK (char_length(steps) BETWEEN 1 AND 500 AND steps = btrim(steps)),
  ADD CONSTRAINT player_homework_drill_or_own CHECK ((drill IS NOT NULL AND title IS NULL AND steps IS NULL)
    OR (drill IS NULL AND title IS NOT NULL AND steps IS NOT NULL));
COMMENT ON COLUMN public.player_homework.title IS 'TRAK-841: the coach''s own homework: its name. Null for a set drill.';
COMMENT ON COLUMN public.player_homework.steps IS 'TRAK-841: the coach''s own homework: what to do, in their words. Null for a set drill.';

-- ── Report day: a set drill or the coach's own ─────────────────────────────
-- As 20261215000000, with only the TRAK-841 lines changed.
CREATE OR REPLACE FUNCTION public.publish_evaluation_with_objectives(p_plan_id uuid, p_due_on date, p_players jsonb, p_objectives jsonb,
  p_close boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_list jsonb := coalesce(p_objectives, '[]'::jsonb);
 v_result jsonb;
 v_evaluation uuid;
 v_player uuid;
 v_entry jsonb;
 v_progress jsonb;
 v_row jsonb;
 v_open uuid[];
 v_seen uuid[];
 v_oid uuid;
 v_status text;
 v_title text;
 v_slot smallint;
 v_position text;
 v_hw jsonb;
 v_rated jsonb;
 v_starts date;
 v_ends date;
 v_gap integer;
 v_next date;
BEGIN
 IF jsonb_typeof(v_list) <> 'array' THEN
  RAISE EXCEPTION 'Objectives come as a list' USING ERRCODE = '22023';
 END IF;
 IF jsonb_typeof(p_players) = 'array' AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_players) e
     WHERE jsonb_typeof(e) = 'object' AND e ? 'report_note'
       AND (jsonb_typeof(e -> 'report_note') NOT IN ('string', 'null') OR char_length(btrim(coalesce(e ->> 'report_note', ''))) > 600)) THEN
  RAISE EXCEPTION 'A note is up to 600 characters' USING ERRCODE = '22023';
 END IF;
 v_result := public.publish_evaluation(p_plan_id, p_due_on, p_players);
 v_evaluation := (v_result ->> 'evaluation_id')::uuid;
 -- TRAK-824: the next report day, counted back from the season's last as player_report() counts them. Homework runs
 -- from this report day until it.
 SELECT pl.starts_on, pl.ends_on, left(pl.eval_every, -1)::int * 7 INTO v_starts, v_ends, v_gap FROM public.season_plans pl
  WHERE pl.id = p_plan_id;
 SELECT min(d.day) INTO v_next FROM generate_series(0, (v_ends - v_starts) / v_gap) k, LATERAL (SELECT v_ends - k * v_gap AS day) d
  WHERE d.day > p_due_on AND d.day - v_starts > v_gap / 2.0;

 -- Only for players in this evaluation, each once.
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e
     WHERE jsonb_typeof(e) <> 'object' OR jsonb_typeof(e -> 'squad_player_id') IS DISTINCT FROM 'string'
       OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_players) p WHERE p ->> 'squad_player_id' = e ->> 'squad_player_id'))
   OR (SELECT count(DISTINCT e ->> 'squad_player_id') FROM jsonb_array_elements(v_list) e) <> jsonb_array_length(v_list) THEN
  RAISE EXCEPTION 'Objectives are for players in this evaluation, each once' USING ERRCODE = '22023';
 END IF;

 FOR v_player IN SELECT (p ->> 'squad_player_id')::uuid FROM jsonb_array_elements(p_players) p LOOP
  SELECT e INTO v_entry FROM jsonb_array_elements(v_list) e WHERE e ->> 'squad_player_id' = v_player::text;
  v_progress := coalesce(v_entry -> 'progress', '[]'::jsonb);
  IF jsonb_typeof(v_progress) <> 'array' OR jsonb_typeof(coalesce(v_entry -> 'add', '[]'::jsonb)) <> 'array' THEN
   RAISE EXCEPTION 'Progress and added objectives come as lists' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(array_agg(po.id), '{}') INTO v_open FROM public.player_objectives po
   WHERE po.squad_player_id = v_player AND po.status = 'open';
  v_seen := '{}';
  FOR v_row IN SELECT e FROM jsonb_array_elements(v_progress) e LOOP
   IF jsonb_typeof(v_row) <> 'object' OR jsonb_typeof(v_row -> 'player_objective_id') IS DISTINCT FROM 'string'
     OR coalesce(v_row ->> 'status', '') NOT IN ('not_yet', 'some_progress', 'on_track', 'met') THEN
    RAISE EXCEPTION 'Each objective gets Not yet, Some progress, On track or Met' USING ERRCODE = '22023';
   END IF;
   v_oid := (v_row ->> 'player_objective_id')::uuid;
   IF NOT v_oid = ANY (v_open) OR v_oid = ANY (v_seen) THEN
    RAISE EXCEPTION 'Progress is for a player''s open objectives, each once' USING ERRCODE = '22023';
   END IF;
   v_seen := v_seen || v_oid;
   v_status := v_row ->> 'status';
   INSERT INTO public.objective_progress (evaluation_id, player_objective_id, status) VALUES (v_evaluation, v_oid, v_status);
   IF v_status = 'met' THEN
    UPDATE public.player_objectives SET status = 'met', retired_at = now() WHERE id = v_oid;
   END IF;
  END LOOP;
  IF cardinality(v_open) <> cardinality(v_seen) THEN
   RAISE EXCEPTION 'Say how each of a player''s objectives is going' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_entry -> 'add', '[]'::jsonb)) a WHERE jsonb_typeof(a) <> 'string') THEN
   RAISE EXCEPTION 'An objective is one line of 1 to 120 characters' USING ERRCODE = '22023';
  END IF;
  FOR v_title IN SELECT e FROM jsonb_array_elements_text(coalesce(v_entry -> 'add', '[]'::jsonb)) e LOOP
   IF v_title <> btrim(v_title) OR char_length(v_title) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'An objective is one line of 1 to 120 characters' USING ERRCODE = '22023';
   END IF;
   SELECT sp.position INTO v_position FROM public.squad_players sp WHERE sp.id = v_player;
   IF v_position IS NULL OR v_position NOT IN ('Goalkeeper', 'Defender', 'Midfielder', 'Attacker') THEN
    RAISE EXCEPTION 'Give them a position first' USING ERRCODE = '22023';
   END IF;
   IF EXISTS (SELECT 1 FROM public.player_objectives po
       WHERE po.squad_player_id = v_player AND po.status = 'open' AND lower(po.title) = lower(v_title)) THEN
    RAISE EXCEPTION 'They are already working on that objective' USING ERRCODE = '22023';
   END IF;
   SELECT s INTO v_slot FROM unnest(ARRAY[1, 2]::smallint[]) s
    WHERE NOT EXISTS (SELECT 1 FROM public.player_objectives po
      WHERE po.squad_player_id = v_player AND po.status = 'open' AND po.slot = s)
    ORDER BY s LIMIT 1;
   IF v_slot IS NULL THEN
    RAISE EXCEPTION 'A player works on up to two objectives at once' USING ERRCODE = '22023';
   END IF;
   -- TRAK-821: the player's own choice from their self-reflection for this report day, added by the coach, is theirs.
   -- TRAK-838: sent with the report, so shared now: the player's page and their next self-reflection have it at once.
   INSERT INTO public.player_objectives (squad_player_id, slot, title, source, created_by, shared_at)
    VALUES (v_player, v_slot, v_title,
      CASE WHEN EXISTS (SELECT 1 FROM public.player_reflections r WHERE r.squad_player_id = v_player AND r.report_day = p_due_on
          AND lower(r.next_title) = lower(v_title)) THEN 'player' ELSE 'own' END, auth.uid(), now());
  END LOOP;

  -- TRAK-824: homework for a band rated low (Developing or Difficult; Exploring in stages): a drill, 1 to 3 times a
  -- week, one per band. TRAK-841: or the coach's own, a name (up to 60 characters) and what to do (up to 500), never
  -- both.
  v_hw := coalesce(v_entry -> 'homework', '[]'::jsonb);
  IF jsonb_typeof(v_hw) <> 'array' THEN
   RAISE EXCEPTION 'Homework is one drill or your own a band, 1 to 3 times a week' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_hw) > 0 THEN
   IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_hw) h
       WHERE jsonb_typeof(h) <> 'object' OR coalesce(h ->> 'area', '') NOT IN ('technical', 'tactical', 'physical', 'attitude')
         OR NOT ((jsonb_typeof(h -> 'drill') IS NOT DISTINCT FROM 'string' AND NOT h ? 'title' AND NOT h ? 'steps')
           OR (NOT h ? 'drill' AND jsonb_typeof(h -> 'title') IS NOT DISTINCT FROM 'string' AND jsonb_typeof(h -> 'steps') IS NOT DISTINCT FROM 'string'
             AND char_length(btrim(h ->> 'title')) BETWEEN 1 AND 60 AND char_length(btrim(h ->> 'steps')) BETWEEN 1 AND 500))
         OR jsonb_typeof(h -> 'per_week') IS DISTINCT FROM 'number'
         OR h ->> 'per_week' NOT IN ('1', '2', '3'))
     OR (SELECT count(DISTINCT h ->> 'area') FROM jsonb_array_elements(v_hw) h) <> jsonb_array_length(v_hw) THEN
    RAISE EXCEPTION 'Homework is one drill or your own a band, 1 to 3 times a week' USING ERRCODE = '22023';
   END IF;
   IF NOT public.feature_on('idp') THEN
    RAISE EXCEPTION 'Homework is switched off for your academy' USING ERRCODE = '42501';
   END IF;
   SELECT p INTO v_rated FROM jsonb_array_elements(p_players) p WHERE p ->> 'squad_player_id' = v_player::text;
   IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_hw) h
       WHERE (v_rated ->> (h ->> 'area'))::numeric > CASE WHEN v_rated ->> 'scale' = 'stages' THEN 0 ELSE 4 END) THEN
    RAISE EXCEPTION 'Homework is for a band rated Developing or lower' USING ERRCODE = '22023';
   END IF;
   IF v_next IS NULL THEN
    RAISE EXCEPTION 'No homework after the season''s last report day' USING ERRCODE = '22023';
   END IF;
   INSERT INTO public.player_homework (squad_player_id, evaluation_id, area, drill, title, steps, per_week, starts_on, ends_on, created_by)
   SELECT v_player, v_evaluation, h ->> 'area', h ->> 'drill', btrim(h ->> 'title'), btrim(h ->> 'steps'), (h ->> 'per_week')::smallint,
     p_due_on, v_next, auth.uid()
   FROM jsonb_array_elements(v_hw) h;
  END IF;
 END LOOP;
 -- TRAK-528: each player's report as sent, once the objectives' answers are in.
 PERFORM trak_private.send_reports(v_evaluation);
 -- TRAK-531: these players' reports go now, whenever the day was first sent, with the note in both copies.
 UPDATE public.report_for_player r SET sent_at = now(),
   note = CASE WHEN btrim(coalesce(p ->> 'report_note', '')) <> '' THEN btrim(p ->> 'report_note') ELSE r.note END
  FROM jsonb_array_elements(p_players) p
  WHERE r.evaluation_id = v_evaluation AND r.squad_player_id = (p ->> 'squad_player_id')::uuid;
 UPDATE public.report_for_family r SET sent_at = now(), note = btrim(coalesce(p ->> 'report_note', ''))
  FROM jsonb_array_elements(p_players) p
  WHERE r.evaluation_id = v_evaluation AND r.squad_player_id = (p ->> 'squad_player_id')::uuid;
 IF p_close IS FALSE THEN
  UPDATE public.season_evaluations SET closed_at = NULL WHERE id = v_evaluation;
 END IF;
 RETURN v_result;
END $$;

-- ── The report keeps the coach's words ─────────────────────────────────────
-- As 20261214240000, with only the TRAK-841 lines changed: the homework given has its name and words, the last one its name.
CREATE OR REPLACE FUNCTION trak_private.player_report(p_squad_player_id uuid, p_report_day date, p_last_report_day date)
RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
 v_sp public.squad_players%ROWTYPE;
 v_zone text;
 v_season date;
 v_from date;
 v_starts date;
 v_ends date;
 v_gap integer;
 v_next date;
 v_words jsonb;
 v_out jsonb;
BEGIN
 SELECT * INTO v_sp FROM public.squad_players sp WHERE sp.id = p_squad_player_id;
 IF p_report_day IS NULL OR (p_last_report_day IS NOT NULL AND p_last_report_day >= p_report_day) THEN
  RAISE EXCEPTION 'A report day comes after the last one' USING ERRCODE = '22023';
 END IF;
 v_zone := trak_private.academy_time_zone(v_sp.organization_id);
 SELECT pl.starts_on, pl.ends_on, coalesce(left(pl.eval_every, -1)::int, 6) * 7 INTO v_starts, v_ends, v_gap FROM public.season_plans pl
  WHERE pl.coach_user_id = v_sp.coach_user_id AND pl.squad = btrim(v_sp.age_group);
 v_season := v_starts;
 -- Without a plan's start, the season starts on 1 July, as everywhere else in the app (seasonWindow()).
 v_season := coalesce(v_season, make_date(extract(year FROM p_report_day)::int - CASE WHEN extract(month FROM p_report_day) >= 7 THEN 0 ELSE 1 END, 7, 1));
 v_from := coalesce(p_last_report_day + 1, v_season);
 v_season := least(v_season, v_from);
 -- TRAK-822: the next report day, the dates counted back from the season's last as evaluationDates() counts them.
 SELECT min(d.day) INTO v_next FROM generate_series(0, (v_ends - v_starts) / v_gap) k, LATERAL (SELECT v_ends - k * v_gap AS day) d
  WHERE d.day > p_report_day AND d.day - v_starts > v_gap / 2.0;
 -- TRAK-822: the player's own word on each objective, from their self-reflection for this report day.
 SELECT r.objectives INTO v_words FROM public.player_reflections r WHERE r.squad_player_id = v_sp.id AND r.report_day = p_report_day;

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
  SELECT po.id, po.title, po.slot, po.status, po.created_at, po.source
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
  'objectives', coalesce((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'source', o.source,
      'player_word', (SELECT w ->> 'word' FROM jsonb_array_elements(coalesce(v_words, '[]'::jsonb)) w WHERE w ->> 'objective_id' = o.id::text),
      'at_last_report', CASE WHEN p_last_report_day IS NOT NULL THEN (SELECT x.status FROM answers x
        WHERE x.objective_id = o.id AND x.day <= p_last_report_day ORDER BY x.day DESC, x.at DESC LIMIT 1) END,
      'now', (SELECT x.status FROM answers x WHERE x.objective_id = o.id AND x.day <= p_report_day ORDER BY x.day DESC, x.at DESC LIMIT 1))
      ORDER BY o.status = 'met', o.slot, o.created_at)
    FROM objectives o), '[]'::jsonb),
  -- TRAK-822: the report's scale, and the objectives that carry on into the next period (unmet and newly added).
  'scale', coalesce((SELECT a.scale FROM assessed a WHERE a.day <= p_report_day ORDER BY a.day DESC, a.created_at DESC LIMIT 1), 'bands'),
  -- TRAK-823: the season's report days, for the report's progress chart.
  'report_days', coalesce((SELECT jsonb_agg(d.day ORDER BY d.day) FROM generate_series(0, (v_ends - v_starts) / v_gap) k,
      LATERAL (SELECT v_ends - k * v_gap AS day) d WHERE d.day - v_starts > v_gap / 2.0), '[]'::jsonb),
  'next_period', CASE WHEN v_next IS NOT NULL THEN jsonb_build_object('from', p_report_day + 1, 'to', v_next) END,
  'next_objectives', coalesce((SELECT jsonb_agg(jsonb_build_object('id', po.id, 'title', po.title, 'source', po.source)
      ORDER BY po.slot, po.created_at)
    FROM public.player_objectives po WHERE po.squad_player_id = v_sp.id AND po.status = 'open'), '[]'::jsonb),
  -- TRAK-824: the homework given on this report day, and how much of the last report day's was done.
  'homework', coalesce((SELECT jsonb_agg(jsonb_build_object('id', h.id, 'area', h.area, 'drill', h.drill, 'title', h.title,
      'steps', h.steps, 'per_week', h.per_week, 'ends_on', h.ends_on) ORDER BY h.area)
    FROM public.player_homework h WHERE h.squad_player_id = v_sp.id AND h.starts_on = p_report_day), '[]'::jsonb),
  'last_homework', coalesce((SELECT jsonb_agg(jsonb_build_object('area', h.area, 'drill', h.drill, 'title', h.title, 'per_week', h.per_week,
      'done', (SELECT count(*) FROM public.homework_done d WHERE d.homework_id = h.id),
      'total', h.per_week * ceil((h.ends_on - h.starts_on) / 7.0)::int) ORDER BY h.area)
    FROM public.player_homework h WHERE h.squad_player_id = v_sp.id AND h.starts_on = p_last_report_day), '[]'::jsonb),
  'trainings', jsonb_build_object('attended', (SELECT count(*) FILTER (WHERE t.here) FROM trainings t),
    'total', (SELECT count(*) FROM trainings t))
 ) INTO v_out;
 RETURN v_out;
END $$;
