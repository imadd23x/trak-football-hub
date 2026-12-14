-- TRAK-823 (IDP 13/27): the report also keeps the season's report days, counted back from the season's last as
-- evaluationDates() counts them, so the report's progress chart has a column for each, the later ones empty. Reports
-- already sent keep what they were sent.
--
-- As 20261214220000, with only the TRAK-823 lines changed.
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
  'trainings', jsonb_build_object('attended', (SELECT count(*) FILTER (WHERE t.here) FROM trainings t),
    'total', (SELECT count(*) FROM trainings t))
 ) INTO v_out;
 RETURN v_out;
END $$;
