-- TRAK-834 (IDP 24/27, index TRAK-810; spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the counts behind a
-- player's badges. my_badge_counts() answers the signed-in player only, with the academy's badges switch on and consent
-- in place; anyone else (a parent, a coach, a club admin) gets NULL. Each count is one the player can already see, read
-- the way their screens read it (matches_for_player for matches, child_training_attendance's rule for trainings, their
-- own sent reports, reflections, homework, objectives and tasks); none compares two players. It reads, it never writes.
-- user_seen_marks takes the badges-seen key, for "New badge". Private to the player: no new consent purpose (6n).

CREATE FUNCTION public.my_badge_counts()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_me uuid := (SELECT auth.uid());
 -- This season by the 1 July rule (src/lib/squad/season.ts), for the monthly challenges.
 v_season integer := extract(year FROM current_date - interval '6 months')::integer;
 v_out jsonb;
BEGIN
 IF v_me IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = v_me AND p.role = 'player')
   OR NOT public.family_feature_on('badges') OR public.player_consent_required(v_me) THEN
  RETURN NULL;
 END IF;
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
  SELECT po.squad_player_id, po.title, po.status, po.source
  FROM public.player_objectives po JOIN mine me ON me.id = po.squad_player_id
  WHERE po.shared_at IS NOT NULL
 ), homework AS (
  SELECT h.id, h.per_week FROM public.player_homework h JOIN mine me ON me.id = h.squad_player_id
 ), done AS (
  SELECT d.homework_id, d.week FROM public.homework_done d JOIN homework h ON h.id = d.homework_id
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
      WHERE f.squad_player_id = o.squad_player_id AND lower(f.next_title) = lower(o.title) LIMIT 1)) ORDER BY o.title), '[]'::jsonb)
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
  'mdec', (SELECT count(*) FILTER (WHERE here) FROM trainings WHERE day >= make_date(v_season, 12, 1) AND day < make_date(v_season + 1, 1, 1))
 ) INTO v_out;
 RETURN v_out;
END $$;
REVOKE ALL ON FUNCTION public.my_badge_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_badge_counts() TO authenticated;
COMMENT ON FUNCTION public.my_badge_counts() IS
  'TRAK-834: the counts behind the signed-in player''s badges, each one they can already see; NULL for anyone else, with the badges switch off or consent missing.';

-- "New badge": which badges the player has seen, kept on their account like their other seen marks (TRAK-681).
ALTER TABLE public.user_seen_marks DROP CONSTRAINT user_seen_marks_mark_key_check;
ALTER TABLE public.user_seen_marks ADD CONSTRAINT user_seen_marks_mark_key_check CHECK (mark_key ~
  '^trak:(player-alerts-seen|parent-alerts-seen|coach-alerts-seen|player-alerts-events|parent-alerts-events|family-news-opened|badges-seen):[0-9a-f-]{36}(:[0-9a-f-]{36})?(:read|:dismissed)?$');
