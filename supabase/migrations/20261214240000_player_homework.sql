-- TRAK-824 (IDP 14/27, spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): homework. On report day the coach can
-- give a player homework for a band rated low (Developing or Difficult; Exploring in stages): a drill, 1 to 3 times a
-- week, from that report day until the next one. It is created when the report is sent. The player taps Done, once a
-- row, never more than the weekly number in a week. The player and their coach read it (parents and teammates never),
-- the next report keeps how much was done ("done 3 of 12"), it is in the player's export, and it goes with the account.

CREATE TABLE public.player_homework (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  squad_player_id uuid NOT NULL REFERENCES public.squad_players(id) ON DELETE CASCADE,
  evaluation_id uuid NOT NULL REFERENCES public.season_evaluations(id) ON DELETE CASCADE,
  area text NOT NULL CHECK (area IN ('technical', 'tactical', 'physical', 'attitude')),
  -- A drill from the app's list (TRAK-825), or for Attitude a Play It Right part.
  drill text NOT NULL CHECK (drill ~ '^[a-z0-9-]{1,60}$'),
  per_week smallint NOT NULL CHECK (per_week BETWEEN 1 AND 3),
  -- The report day it was given on, and the next report day, when it ends.
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_homework_dates CHECK (ends_on > starts_on),
  CONSTRAINT player_homework_once UNIQUE (evaluation_id, squad_player_id, area)
);
CREATE INDEX player_homework_squad_player ON public.player_homework (squad_player_id, starts_on);
COMMENT ON TABLE public.player_homework IS
  'TRAK-824: homework for a band rated low, from a report day to the next. The player and their coach read it; written only by publish_evaluation_with_objectives().';

CREATE TABLE public.homework_done (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id uuid NOT NULL REFERENCES public.player_homework(id) ON DELETE CASCADE,
  -- The homework's week: 0 for its first seven days.
  week smallint NOT NULL CHECK (week >= 0),
  done_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX homework_done_homework ON public.homework_done (homework_id, week);
COMMENT ON TABLE public.homework_done IS
  'TRAK-824: one row per Done the player taps, never more than the homework''s weekly number in a week; written only by mark_homework_done().';

REVOKE ALL ON TABLE public.player_homework, public.homework_done FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.player_homework, public.homework_done TO authenticated;
ALTER TABLE public.player_homework ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homework_done ENABLE ROW LEVEL SECURITY;
CREATE POLICY "The player and their coach read homework" ON public.player_homework
  FOR SELECT TO authenticated
  USING (trak_private.family_reads_report(squad_player_id, false)
    OR (public.is_coach() AND public.squad_player_is_mine(squad_player_id)));
CREATE POLICY "The player and their coach read what is done" ON public.homework_done
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.player_homework h WHERE h.id = homework_id));

-- The player taps Done. Returns how many times it is done this week.
CREATE FUNCTION public.mark_homework_done(p_homework_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_hw public.player_homework%ROWTYPE;
 v_sp public.squad_players%ROWTYPE;
 v_today date;
 v_week smallint;
 v_done integer;
BEGIN
 -- Locks the homework, so two taps at once count one after the other.
 SELECT * INTO v_hw FROM public.player_homework h WHERE h.id = p_homework_id FOR UPDATE;
 SELECT * INTO v_sp FROM public.squad_players sp WHERE sp.id = v_hw.squad_player_id;
 IF (SELECT auth.uid()) IS NULL OR v_sp.id IS NULL OR v_sp.linked_player_id IS DISTINCT FROM (SELECT auth.uid()) OR v_sp.status <> 'active' THEN
  RAISE EXCEPTION 'Only the player marks their own homework done' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.academy_features f WHERE f.organization_id = v_sp.organization_id AND f.feature = 'idp') THEN
  RAISE EXCEPTION 'Homework is switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF public.player_consent_required(v_sp.linked_player_id) THEN
  RAISE EXCEPTION 'Waiting for consent: nothing is recorded about this player yet' USING ERRCODE = '42501';
 END IF;
 v_today := (now() AT TIME ZONE trak_private.academy_time_zone(v_sp.organization_id))::date;
 IF v_today < v_hw.starts_on OR v_today >= v_hw.ends_on THEN
  RAISE EXCEPTION 'This homework has ended' USING ERRCODE = 'P0001';
 END IF;
 v_week := (v_today - v_hw.starts_on) / 7;
 SELECT count(*) INTO v_done FROM public.homework_done d WHERE d.homework_id = v_hw.id AND d.week = v_week;
 IF v_done >= v_hw.per_week THEN
  RAISE EXCEPTION 'Done for this week' USING ERRCODE = 'P0001';
 END IF;
 INSERT INTO public.homework_done (homework_id, week, done_on) VALUES (v_hw.id, v_week, v_today);
 RETURN v_done + 1;
END $$;
REVOKE ALL ON FUNCTION public.mark_homework_done(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_homework_done(uuid) TO authenticated;

-- ── Report day: homework with the objectives ───────────────────────────────
-- As 20261214210000, with only the TRAK-824 lines changed.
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
   INSERT INTO public.player_objectives (squad_player_id, slot, title, source, created_by)
    VALUES (v_player, v_slot, v_title,
      CASE WHEN EXISTS (SELECT 1 FROM public.player_reflections r WHERE r.squad_player_id = v_player AND r.report_day = p_due_on
          AND lower(r.next_title) = lower(v_title)) THEN 'player' ELSE 'own' END, auth.uid());
  END LOOP;

  -- TRAK-824: homework for a band rated low (Developing or Difficult; Exploring in stages): a drill, 1 to 3 times a
  -- week, one per band.
  v_hw := coalesce(v_entry -> 'homework', '[]'::jsonb);
  IF jsonb_typeof(v_hw) <> 'array' THEN
   RAISE EXCEPTION 'Homework is one drill a band, 1 to 3 times a week' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_hw) > 0 THEN
   IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_hw) h
       WHERE jsonb_typeof(h) <> 'object' OR coalesce(h ->> 'area', '') NOT IN ('technical', 'tactical', 'physical', 'attitude')
         OR jsonb_typeof(h -> 'drill') IS DISTINCT FROM 'string' OR jsonb_typeof(h -> 'per_week') IS DISTINCT FROM 'number'
         OR h ->> 'per_week' NOT IN ('1', '2', '3'))
     OR (SELECT count(DISTINCT h ->> 'area') FROM jsonb_array_elements(v_hw) h) <> jsonb_array_length(v_hw) THEN
    RAISE EXCEPTION 'Homework is one drill a band, 1 to 3 times a week' USING ERRCODE = '22023';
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
   INSERT INTO public.player_homework (squad_player_id, evaluation_id, area, drill, per_week, starts_on, ends_on, created_by)
   SELECT v_player, v_evaluation, h ->> 'area', h ->> 'drill', (h ->> 'per_week')::smallint, p_due_on, v_next, auth.uid()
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
REVOKE ALL ON FUNCTION public.publish_evaluation_with_objectives(uuid, date, jsonb, jsonb, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publish_evaluation_with_objectives(uuid, date, jsonb, jsonb, boolean) TO authenticated;
COMMENT ON FUNCTION public.publish_evaluation_with_objectives(uuid, date, jsonb, jsonb, boolean) IS
  'TRAK-365, TRAK-528, TRAK-531, TRAK-821, TRAK-824: publish_evaluation() plus each open objective''s progress, Met, and added objectives (the player''s own choice from their self-reflection as theirs), homework for a band rated low until the next report day, then each player''s report as sent, with the note to the player and parents in both copies; p_close false keeps the report day open for the rest. All or nothing.';

-- ── The report keeps the homework ──────────────────────────────────────────
-- As 20261214230000, with only the TRAK-824 lines changed.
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
  'homework', coalesce((SELECT jsonb_agg(jsonb_build_object('id', h.id, 'area', h.area, 'drill', h.drill,
      'per_week', h.per_week, 'ends_on', h.ends_on) ORDER BY h.area)
    FROM public.player_homework h WHERE h.squad_player_id = v_sp.id AND h.starts_on = p_report_day), '[]'::jsonb),
  'last_homework', coalesce((SELECT jsonb_agg(jsonb_build_object('area', h.area, 'drill', h.drill, 'per_week', h.per_week,
      'done', (SELECT count(*) FROM public.homework_done d WHERE d.homework_id = h.id),
      'total', h.per_week * ceil((h.ends_on - h.starts_on) / 7.0)::int) ORDER BY h.area)
    FROM public.player_homework h WHERE h.squad_player_id = v_sp.id AND h.starts_on = p_last_report_day), '[]'::jsonb),
  'trainings', jsonb_build_object('attended', (SELECT count(*) FILTER (WHERE t.here) FROM trainings t),
    'total', (SELECT count(*) FROM trainings t))
 ) INTO v_out;
 RETURN v_out;
END $$;

-- ── The parents' copy has none ─────────────────────────────────────────────
-- As 20261122170000, with only the TRAK-824 line changed.
CREATE OR REPLACE FUNCTION trak_private.send_reports(p_evaluation_id uuid, p_squad_player_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
 v_eval public.season_evaluations%ROWTYPE;
 v_last date;
 v_player uuid;
 v_report jsonb;
 v_sent integer := 0;
BEGIN
 SELECT * INTO v_eval FROM public.season_evaluations e WHERE e.id = p_evaluation_id;
 IF NOT FOUND THEN RETURN 0; END IF;
 SELECT max(e.due_on) INTO v_last FROM public.season_evaluations e WHERE e.plan_id = v_eval.plan_id AND e.due_on < v_eval.due_on;
 FOR v_player IN SELECT DISTINCT a.squad_player_id FROM public.coach_assessments a
   WHERE a.evaluation_id = p_evaluation_id AND a.squad_player_id IS NOT NULL
     AND (p_squad_player_id IS NULL OR a.squad_player_id = p_squad_player_id)
     AND NOT EXISTS (SELECT 1 FROM public.report_for_player r WHERE r.evaluation_id = p_evaluation_id AND r.squad_player_id = a.squad_player_id)
 LOOP
  v_report := trak_private.player_report(v_player, v_eval.due_on, v_last);
  INSERT INTO public.report_for_player (evaluation_id, squad_player_id, report, note, sent_at)
  VALUES (p_evaluation_id, v_player, v_report,
    coalesce((SELECT f.body FROM public.coach_assessments a JOIN public.coach_shared_feedback f ON f.assessment_id = a.id
      WHERE a.evaluation_id = p_evaluation_id AND a.squad_player_id = v_player ORDER BY f.published_at DESC LIMIT 1), ''),
    coalesce(v_eval.published_at, now()));
  INSERT INTO public.report_for_family (evaluation_id, squad_player_id, report, sent_at)
  VALUES (p_evaluation_id, v_player,
    -- TRAK-824: homework is the player's and the coach's; the parents' copy has none.
    jsonb_set(v_report - 'homework' - 'last_homework', '{matches}', coalesce((SELECT jsonb_agg(m - 'job' - 'did_job' ORDER BY i)
      FROM jsonb_array_elements(v_report -> 'matches') WITH ORDINALITY AS x(m, i)), '[]'::jsonb)),
    coalesce(v_eval.published_at, now()));
  v_sent := v_sent + 1;
 END LOOP;
 RETURN v_sent;
END $$;

-- ── Download my data ───────────────────────────────────────────────────────
-- As 20261214190000, with only the TRAK-824 lines changed.
CREATE OR REPLACE FUNCTION public.export_my_account()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_uid   uuid := auth.uid();
  v_role  text;
  v_obs   boolean := public.export_scope_includes_observations();
  v_out   jsonb;
  v_sq    uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT role::text INTO v_role FROM public.profiles WHERE user_id = v_uid;

  -- Header. A subject reading this needs to know what it covers and what it
  -- does not, in the document itself — not in a support email they never got.
  v_out := jsonb_build_object(
    'exported_at',   now(),
    'account',       jsonb_build_object('user_id', v_uid, 'role', v_role),
    'scope', jsonb_build_object(
      'includes_observations_about_you', v_obs,
      'note', CASE WHEN v_obs
        THEN 'Includes assessments and awards recorded about you by a coach, as well as data you provided.'
        ELSE 'Includes only data you provided. Assessments recorded about you by a coach are available on request.'
      END,
      'never_included', 'Private coaching notes, and any record belonging to another person.'
    )
  );

  -- ── Everyone: the account itself ───────────────────────────
  v_out := v_out || jsonb_build_object(
    'profile', (
      SELECT to_jsonb(p) - 'user_id'
      FROM public.profiles p WHERE p.user_id = v_uid
    ),
    'telemetry_events', COALESCE((
      SELECT jsonb_agg(to_jsonb(t) - 'user_id' ORDER BY t.created_at)
      FROM public.telemetry_events t WHERE t.user_id = v_uid
    ), '[]'::jsonb)
  );

  -- ── Player ─────────────────────────────────────────────────
  IF v_role = 'player' THEN
    -- Roster rows that are THIS player's link. Used to reach assessments; a
    -- coach's other children are never in this set.
    SELECT COALESCE(array_agg(sp.id), '{}') INTO v_sq
    FROM public.squad_players sp WHERE sp.linked_player_id = v_uid;

    v_out := v_out || jsonb_build_object(
      'player_details', (
        SELECT to_jsonb(d) - 'user_id' FROM public.player_details d WHERE d.user_id = v_uid
      ),
      -- Provided by the subject: they logged these.
      'matches', COALESCE((
        SELECT jsonb_agg(to_jsonb(m) - 'user_id' ORDER BY m.match_date)
        FROM public.matches m WHERE m.user_id = v_uid
      ), '[]'::jsonb),
      -- TRAK-185: matches the coach marked "Didn't play", kept with their original record.
      'match_non_appearances', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('match_date', k.match_date, 'opponent', k.opponent,
                 'marked_at', k.marked_at, 'recorded', k.recorded - 'user_id') ORDER BY k.match_date)
        FROM public.match_non_appearances k WHERE k.user_id = v_uid
      ), '[]'::jsonb),
      'parent_links', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('parent_user_id', l.parent_user_id, 'created_at', l.created_at))
        FROM public.player_parent_links l WHERE l.player_user_id = v_uid
      ), '[]'::jsonb),
      'parental_consents', COALESCE((
        SELECT jsonb_agg(to_jsonb(c) ORDER BY c.granted_at)
        FROM public.parental_consents c WHERE c.player_user_id = v_uid
      ), '[]'::jsonb),
      -- TRAK-177: the young person's own choices (granted, withdrawn, notice version, when).
      'own_consents', COALESCE((
        SELECT jsonb_agg(to_jsonb(o) - 'player_user_id' ORDER BY o.seq)
        FROM public.player_own_consents o WHERE o.player_user_id = v_uid
      ), '[]'::jsonb),
      -- TRAK-818: what they wrote in their self-reflections and on joining a squad.
      'self_reflections', COALESCE((
        SELECT jsonb_agg(to_jsonb(r) - 'squad_player_id' ORDER BY r.sent_at)
        FROM public.player_reflections r WHERE r.squad_player_id = ANY(v_sq)
      ), '[]'::jsonb),
      -- TRAK-824: their homework, and the days they marked it done.
      'homework', COALESCE((
        SELECT jsonb_agg(to_jsonb(h) - 'squad_player_id' - 'created_by' || jsonb_build_object('done_on', COALESCE((
            SELECT jsonb_agg(d.done_on ORDER BY d.created_at) FROM public.homework_done d WHERE d.homework_id = h.id), '[]'::jsonb))
          ORDER BY h.starts_on, h.area)
        FROM public.player_homework h WHERE h.squad_player_id = ANY(v_sq)
      ), '[]'::jsonb)
    );

    -- Observations ABOUT the player. Gated on the scope switch above.
    -- coach_assessment_notes is absent by design and stays absent whatever
    -- the switch says: K9 made it coach-private and portability does not
    -- reopen it.
    IF v_obs THEN
      v_out := v_out || jsonb_build_object(
        'coach_assessments', COALESCE((
          SELECT jsonb_agg(to_jsonb(a) - 'coach_user_id' ORDER BY a.created_at)
          FROM public.coach_assessments a WHERE a.squad_player_id = ANY(v_sq)
        ), '[]'::jsonb),
        'recognition_awards', COALESCE((
          SELECT jsonb_agg(to_jsonb(r) - 'coach_user_id' ORDER BY r.created_at)
          FROM public.recognition_awards r WHERE r.squad_player_id = ANY(v_sq)
        ), '[]'::jsonb),
        -- TRAK-528: the reports he was sent, his own copy with the note, oldest first.
        'reports', COALESCE((
          SELECT jsonb_agg(to_jsonb(rp) - 'squad_player_id' ORDER BY rp.report ->> 'report_day')
          FROM public.report_for_player rp WHERE rp.squad_player_id = ANY(v_sq)
        ), '[]'::jsonb)
      );
    END IF;
  END IF;

  -- ── Coach ──────────────────────────────────────────────────
  -- A coach's own work product. The children's own records (their match logs,
  -- their parent links) are theirs, not the coach's, and are not here.
  IF v_role = 'coach' THEN
    v_out := v_out || jsonb_build_object(
      'coach_details', (
        SELECT to_jsonb(d) - 'user_id' FROM public.coach_details d WHERE d.user_id = v_uid
      ),
      'squad_players', COALESCE((
        SELECT jsonb_agg(to_jsonb(sp) - 'coach_user_id' ORDER BY sp.created_at)
        FROM public.squad_players sp WHERE sp.coach_user_id = v_uid
          AND public.squad_player_is_mine(sp.id)
      ), '[]'::jsonb),
      'coach_assessments', COALESCE((
        SELECT jsonb_agg(to_jsonb(a) - 'coach_user_id' ORDER BY a.created_at)
        FROM public.coach_assessments a WHERE a.coach_user_id = v_uid
          AND public.squad_player_is_mine(a.squad_player_id)
      ), '[]'::jsonb),
      'coach_assessment_notes', COALESCE((
        SELECT jsonb_agg(to_jsonb(n) - 'coach_user_id' ORDER BY n.created_at)
        FROM public.coach_assessment_notes n WHERE n.coach_user_id = v_uid
          AND EXISTS (SELECT 1 FROM public.coach_assessments a
            WHERE a.id = n.assessment_id
              AND a.coach_user_id = v_uid
              AND public.squad_player_is_mine(a.squad_player_id))
      ), '[]'::jsonb),
      'coach_sessions', COALESCE((
        SELECT jsonb_agg(to_jsonb(s) - 'coach_user_id' ORDER BY s.created_at)
        FROM public.coach_sessions s WHERE s.coach_user_id = v_uid
      ), '[]'::jsonb),
      'coach_calendar_events', COALESCE((
        SELECT jsonb_agg(to_jsonb(e) - 'coach_user_id' ORDER BY e.starts_at)
        FROM public.coach_calendar_events e WHERE e.coach_user_id = v_uid
      ), '[]'::jsonb),
      'recognition_awards', COALESCE((
        SELECT jsonb_agg(to_jsonb(r) - 'coach_user_id' ORDER BY r.created_at)
        FROM public.recognition_awards r WHERE r.coach_user_id = v_uid
          AND public.squad_player_is_mine(r.squad_player_id)
      ), '[]'::jsonb),
      'staff_compliance', COALESCE((
        SELECT jsonb_agg(to_jsonb(sc) - 'coach_user_id')
        FROM public.staff_compliance sc WHERE sc.coach_user_id = v_uid
      ), '[]'::jsonb)
    );
  END IF;

  -- ── Parent ─────────────────────────────────────────────────
  -- The links and consents the parent themselves granted. Their child's
  -- records belong to the child and are exported from the child's account.
  IF v_role = 'parent' THEN
    v_out := v_out || jsonb_build_object(
      'child_links', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('player_user_id', l.player_user_id, 'created_at', l.created_at))
        FROM public.player_parent_links l WHERE l.parent_user_id = v_uid
      ), '[]'::jsonb),
      'consents_granted', COALESCE((
        SELECT jsonb_agg(to_jsonb(c) ORDER BY c.granted_at)
        FROM public.parental_consents c WHERE c.parent_user_id = v_uid
      ), '[]'::jsonb)
    );
  END IF;

  -- ── Club admin ─────────────────────────────────────────────
  IF v_role = 'club' THEN
    v_out := v_out || jsonb_build_object(
      'organizations', COALESCE((
        SELECT jsonb_agg(to_jsonb(o) - 'admin_user_id')
        FROM public.organizations o WHERE o.admin_user_id = v_uid
      ), '[]'::jsonb),
      'admin_notes', COALESCE((
        SELECT jsonb_agg(to_jsonb(n) - 'admin_user_id' ORDER BY n.created_at)
        FROM public.admin_notes n WHERE n.admin_user_id = v_uid
      ), '[]'::jsonb)
    );
  END IF;

  RETURN v_out;
END;
$fn$;
