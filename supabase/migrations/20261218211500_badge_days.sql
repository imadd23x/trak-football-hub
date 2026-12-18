-- TRAK-887 (part 2): the day each badge was earned, engraved on the back of the premium pin. my_badge_counts() keeps
-- every count as it was (20261215030000_badge_counts.sql) and adds `days`: for each count, the days it went up by one,
-- oldest first, so a badge whose target is N was earned on the Nth. Each is read the way its count reads: a match's,
-- training's or report's own day, else the day in the academy's time zone of the moment it happened (a self-reflection
-- sent, a task ticked off, an objective met or chosen, the account made for Kick-off). Each met objective carries its
-- day too, for All four. It still reads only, answers the signed-in player only, and keeps its grants.

CREATE OR REPLACE FUNCTION public.my_badge_counts()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_me uuid := (SELECT auth.uid());
 -- This season by the 1 July rule (src/lib/squad/season.ts), for the monthly challenges.
 v_season integer := extract(year FROM current_date - interval '6 months')::integer;
 -- The academy's time zone, for the day of a moment (a sent self-reflection, a task ticked, an objective met).
 v_zone text;
 v_out jsonb;
BEGIN
 IF v_me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = v_me AND p.role = 'player')
   OR NOT public.family_feature_on('badges') OR public.player_consent_required(v_me) THEN
  RETURN NULL;
 END IF;
 v_zone := coalesce((SELECT o.time_zone FROM public.squad_players sp JOIN public.organizations o ON o.id = sp.organization_id
   WHERE sp.linked_player_id = v_me AND sp.status <> 'coach_departed' AND o.time_zone IS NOT NULL ORDER BY sp.created_at LIMIT 1), 'UTC');
 WITH mine AS (
  SELECT sp.id, sp.coach_user_id, btrim(sp.age_group) AS squad, sp.created_at, sp.organization_id
  FROM public.squad_players sp
  WHERE sp.linked_player_id = v_me AND sp.status <> 'coach_departed'
 ), matches AS (
  SELECT * FROM public.matches_for_player()
 ), played AS (
  SELECT * FROM matches m WHERE m.played
 ), trainings AS (
  -- child_training_attendance's rule, with each training's day: the squad's (or the whole roster's) trainings someone
  -- was ticked at, from the day the player joined.
  SELECT s.session_date AS day, EXISTS (SELECT 1 FROM public.session_attendance a
    WHERE a.session_id = s.id AND a.squad_player_id = me.id AND a.status = 'present') AS here
  FROM mine me
  JOIN public.coach_sessions s ON s.coach_user_id = me.coach_user_id
  WHERE s.session_type = 'training' AND s.session_date IS NOT NULL
    AND (s.squad IS NULL OR s.squad = me.squad)
    AND me.created_at < ((s.session_date + 1)::timestamp AT TIME ZONE 'UTC')
    AND EXISTS (SELECT 1 FROM public.session_attendance a WHERE a.session_id = s.id AND a.status = 'present')
 ), reports AS (
  -- Their sent reports, but not one still waiting for their self-reflection (TRAK-820).
  SELECT r.squad_player_id, r.report FROM public.report_for_player r JOIN mine me ON me.id = r.squad_player_id
  WHERE r.evaluation_id NOT IN (SELECT public.my_locked_reports())
 ), reflections AS (
  SELECT f.squad_player_id, f.report_day, f.sent_at, f.next_title, f.next_band, coalesce(o.time_zone, 'UTC') AS zone
  FROM public.player_reflections f JOIN mine me ON me.id = f.squad_player_id
  LEFT JOIN public.organizations o ON o.id = me.organization_id
 ), objectives AS (
  -- The ones their coach has shared, as their Objectives page lists them.
  SELECT po.squad_player_id, po.title, po.status, po.source, po.shared_at, po.retired_at
  FROM public.player_objectives po JOIN mine me ON me.id = po.squad_player_id
  WHERE po.shared_at IS NOT NULL
 ), homework AS (
  SELECT h.id, h.per_week FROM public.player_homework h JOIN mine me ON me.id = h.squad_player_id
 ), done AS (
  SELECT d.homework_id, d.week, d.done_on FROM public.homework_done d JOIN homework h ON h.id = d.homework_id
 )
 SELECT jsonb_build_object(
  'about', (SELECT count(*) FROM reflections WHERE report_day IS NULL),
  -- A task they ticked off themselves: not the "seen" the app records on opening an event.
  'task1', (SELECT count(*) FROM public.task_responses t WHERE t.responder_user_id = v_me AND t.answer_kind <> 'seen'),
  'apps', (SELECT count(*) FROM played),
  'starts', (SELECT count(*) FROM played WHERE started),
  'goals', (SELECT coalesce(sum(goals), 0) FROM played),
  'assists', (SELECT coalesce(sum(assists), 0) FROM played),
  'hat', (SELECT count(*) FROM played WHERE goals >= 3),
  'above', (SELECT count(*) FROM played WHERE against_expectation = 'above'),
  'homeaway', (SELECT least(count(*) FILTER (WHERE home_away = 'home'), count(*) FILTER (WHERE home_away = 'away')) FROM played),
  'tr', (SELECT count(*) FILTER (WHERE here) FROM trainings),
  'fullmonth', (SELECT count(*) FROM (SELECT 1 FROM trainings GROUP BY date_trunc('month', day) HAVING bool_and(here)) x),
  'ever', (SELECT count(*) FROM reports
    WHERE (report #>> '{trainings,total}')::integer > 0 AND report #>> '{trainings,attended}' = report #>> '{trainings,total}'),
  'met', (SELECT count(*) FROM objectives WHERE status = 'met'),
  -- Each met one with its rating band where the database knows it (the player's own choice); the app knows the rest.
  'met_objectives', (SELECT coalesce(jsonb_agg(jsonb_build_object('title', o.title, 'band', (SELECT f.next_band FROM reflections f
      WHERE f.squad_player_id = o.squad_player_id AND lower(f.next_title) = lower(o.title) LIMIT 1),
      'on', (o.retired_at AT TIME ZONE v_zone)::date) ORDER BY o.title), '[]'::jsonb)
    FROM objectives o WHERE o.status = 'met'),
  'picks', (SELECT count(*) FROM objectives WHERE source = 'player'),
  'hw', (SELECT count(*) FROM done),
  'hwweek', (SELECT count(*) FROM (SELECT 1 FROM done d JOIN homework h ON h.id = d.homework_id
    GROUP BY d.homework_id, d.week, h.per_week HAVING count(*) >= h.per_week) x),
  'hwall', (SELECT count(*) FROM reports WHERE jsonb_array_length(coalesce(report -> 'last_homework', '[]'::jsonb)) > 0
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(report -> 'last_homework') h WHERE (h ->> 'done')::integer < (h ->> 'total')::integer)),
  'looks', (SELECT count(*) FROM reflections WHERE report_day IS NOT NULL),
  'early', (SELECT count(*) FROM reflections WHERE report_day IS NOT NULL AND (sent_at AT TIME ZONE zone)::date <= report_day - 3),
  -- A season's last report (the last of its report days), with a self-reflection for every one of them.
  'always', (SELECT count(*) FROM reports r
    WHERE jsonb_array_length(coalesce(r.report -> 'report_days', '[]'::jsonb)) > 0
      AND r.report ->> 'report_day' = r.report -> 'report_days' ->> -1
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(r.report -> 'report_days') d(day)
        WHERE NOT EXISTS (SELECT 1 FROM reflections f WHERE f.squad_player_id = r.squad_player_id AND f.report_day = d.day::date))),
  'bday', (SELECT count(*) FROM played JOIN public.player_details pd ON pd.user_id = v_me
    WHERE to_char(played.event_date, 'MM-DD') = to_char(pd.date_of_birth, 'MM-DD')),
  -- Each season's first match they can see, played.
  'opener', (SELECT count(*) FROM (SELECT DISTINCT ON (extract(year FROM m.event_date - interval '6 months')) m.played
      FROM matches m ORDER BY extract(year FROM m.event_date - interval '6 months'), m.starts_at) f WHERE f.played),
  -- A match played for each squad after the first.
  'moved', (SELECT greatest(count(DISTINCT e.squad) - 1, 0) FROM played JOIN public.coach_calendar_events e ON e.id = played.event_id),
  -- The lines they played in (TRAK-828), counted as their coach's Matches by position counts them.
  'pos', (SELECT count(DISTINCT l.line) FROM public.game_evaluation_players p
    JOIN public.game_review_for_player rv ON rv.event_id = p.event_id AND rv.squad_player_id = p.squad_player_id
    CROSS JOIN LATERAL unnest(p.line || p.moved_to) AS l(line)
    WHERE p.squad_player_id IN (SELECT id FROM mine) AND p.event_id IN (SELECT event_id FROM played) AND p.line IS NOT NULL),
  'moct', (SELECT count(*) FROM played WHERE event_date >= make_date(v_season, 10, 1) AND event_date < make_date(v_season, 11, 1)),
  'mnov', (SELECT count(*) FILTER (WHERE here) FROM trainings WHERE day >= make_date(v_season, 11, 1) AND day < make_date(v_season, 12, 1)),
  'mdec', (SELECT count(*) FILTER (WHERE here) FROM trainings WHERE day >= make_date(v_season, 12, 1) AND day < make_date(v_season + 1, 1, 1)),
  -- TRAK-887: the days each count went up by one, oldest first, read as the count reads. A badge whose target is N was
  -- earned on the Nth. A count still at nought has none.
  'days', jsonb_strip_nulls(jsonb_build_object(
   'kickoff', (SELECT jsonb_build_array((p.created_at AT TIME ZONE v_zone)::date) FROM public.profiles p WHERE p.user_id = v_me),
   'about', (SELECT jsonb_agg((sent_at AT TIME ZONE zone)::date ORDER BY sent_at) FROM reflections WHERE report_day IS NULL),
   'task1', (SELECT jsonb_agg((t.responded_at AT TIME ZONE v_zone)::date ORDER BY t.responded_at) FROM public.task_responses t
     WHERE t.responder_user_id = v_me AND t.answer_kind <> 'seen'),
   'apps', (SELECT jsonb_agg(event_date ORDER BY event_date) FROM played),
   'starts', (SELECT jsonb_agg(event_date ORDER BY event_date) FROM played WHERE started),
   'goals', (SELECT jsonb_agg(event_date ORDER BY event_date) FROM played CROSS JOIN generate_series(1, goals)),
   'assists', (SELECT jsonb_agg(event_date ORDER BY event_date) FROM played CROSS JOIN generate_series(1, assists)),
   'hat', (SELECT jsonb_agg(event_date ORDER BY event_date) FROM played WHERE goals >= 3),
   'above', (SELECT jsonb_agg(event_date ORDER BY event_date) FROM played WHERE against_expectation = 'above'),
   -- The Nth home match and the Nth away one: the later of the two.
   'homeaway', (SELECT jsonb_agg(greatest(h.day, a.day) ORDER BY h.n)
     FROM (SELECT event_date AS day, row_number() OVER (ORDER BY event_date) AS n FROM played WHERE home_away = 'home') h
     JOIN (SELECT event_date AS day, row_number() OVER (ORDER BY event_date) AS n FROM played WHERE home_away = 'away') a ON a.n = h.n),
   'tr', (SELECT jsonb_agg(day ORDER BY day) FROM trainings WHERE here),
   -- A month's last training.
   'fullmonth', (SELECT jsonb_agg(last ORDER BY last) FROM (SELECT max(day) AS last FROM trainings GROUP BY date_trunc('month', day)
     HAVING bool_and(here)) x),
   'ever', (SELECT jsonb_agg((report ->> 'report_day')::date ORDER BY (report ->> 'report_day')::date) FROM reports
     WHERE (report #>> '{trainings,total}')::integer > 0 AND report #>> '{trainings,attended}' = report #>> '{trainings,total}'),
   'met', (SELECT jsonb_agg((retired_at AT TIME ZONE v_zone)::date ORDER BY retired_at) FROM objectives WHERE status = 'met'),
   'picks', (SELECT jsonb_agg((shared_at AT TIME ZONE v_zone)::date ORDER BY shared_at) FROM objectives WHERE source = 'player'),
   'hw', (SELECT jsonb_agg(done_on ORDER BY done_on) FROM done),
   -- A full week's last session.
   'hwweek', (SELECT jsonb_agg(last ORDER BY last) FROM (SELECT max(d.done_on) AS last FROM done d JOIN homework h ON h.id = d.homework_id
     GROUP BY d.homework_id, d.week, h.per_week HAVING count(*) >= h.per_week) x),
   'hwall', (SELECT jsonb_agg((report ->> 'report_day')::date ORDER BY (report ->> 'report_day')::date) FROM reports
     WHERE jsonb_array_length(coalesce(report -> 'last_homework', '[]'::jsonb)) > 0
     AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(report -> 'last_homework') h WHERE (h ->> 'done')::integer < (h ->> 'total')::integer)),
   'looks', (SELECT jsonb_agg((sent_at AT TIME ZONE zone)::date ORDER BY sent_at) FROM reflections WHERE report_day IS NOT NULL),
   'early', (SELECT jsonb_agg((sent_at AT TIME ZONE zone)::date ORDER BY sent_at) FROM reflections
     WHERE report_day IS NOT NULL AND (sent_at AT TIME ZONE zone)::date <= report_day - 3),
   'always', (SELECT jsonb_agg((r.report ->> 'report_day')::date ORDER BY (r.report ->> 'report_day')::date) FROM reports r
     WHERE jsonb_array_length(coalesce(r.report -> 'report_days', '[]'::jsonb)) > 0
       AND r.report ->> 'report_day' = r.report -> 'report_days' ->> -1
       AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(r.report -> 'report_days') d(day)
         WHERE NOT EXISTS (SELECT 1 FROM reflections f WHERE f.squad_player_id = r.squad_player_id AND f.report_day = d.day::date))),
   'bday', (SELECT jsonb_agg(played.event_date ORDER BY played.event_date) FROM played JOIN public.player_details pd ON pd.user_id = v_me
     WHERE to_char(played.event_date, 'MM-DD') = to_char(pd.date_of_birth, 'MM-DD')),
   'opener', (SELECT jsonb_agg(f.event_date ORDER BY f.event_date) FROM (SELECT DISTINCT ON (extract(year FROM m.event_date - interval '6 months'))
       m.played, m.event_date FROM matches m ORDER BY extract(year FROM m.event_date - interval '6 months'), m.starts_at) f WHERE f.played),
   -- Each squad's first match played, after the first squad's.
   'moved', (SELECT jsonb_agg(first ORDER BY first) FROM (SELECT min(played.event_date) AS first FROM played
     JOIN public.coach_calendar_events e ON e.id = played.event_id WHERE e.squad IS NOT NULL GROUP BY e.squad ORDER BY 1 OFFSET 1) x),
   -- Each line's first match.
   'pos', (SELECT jsonb_agg(first ORDER BY first) FROM (SELECT min(pl.event_date) AS first FROM public.game_evaluation_players p
     JOIN public.game_review_for_player rv ON rv.event_id = p.event_id AND rv.squad_player_id = p.squad_player_id
     JOIN played pl ON pl.event_id = p.event_id
     CROSS JOIN LATERAL unnest(p.line || p.moved_to) AS l(line)
     WHERE p.squad_player_id IN (SELECT id FROM mine) AND p.line IS NOT NULL GROUP BY l.line) x),
   'moct', (SELECT jsonb_agg(event_date ORDER BY event_date) FROM played
     WHERE event_date >= make_date(v_season, 10, 1) AND event_date < make_date(v_season, 11, 1)),
   'mnov', (SELECT jsonb_agg(day ORDER BY day) FROM trainings WHERE here AND day >= make_date(v_season, 11, 1) AND day < make_date(v_season, 12, 1)),
   'mdec', (SELECT jsonb_agg(day ORDER BY day) FROM trainings WHERE here AND day >= make_date(v_season, 12, 1) AND day < make_date(v_season + 1, 1, 1))
  ))
 ) INTO v_out;
 RETURN v_out;
END $$;
COMMENT ON FUNCTION public.my_badge_counts() IS
  'TRAK-834/887: the counts behind the signed-in player''s badges, each one they can already see, and the days each went up; NULL for anyone else, with the badges switch off or consent missing.';
