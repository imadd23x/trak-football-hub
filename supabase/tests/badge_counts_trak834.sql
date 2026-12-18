-- @trak-suite mode=--badges in-all=true
-- TRAK-834 (IDP 24/27, index TRAK-810): the counts behind a player's badges. my_badge_counts() answers the signed-in
-- player only, with the academy's badges switch on and consent in place; a parent, a coach, a club admin, a player
-- waiting for consent or in an academy without badges gets nothing, and a signed-out caller can't ask. Every count
-- agrees with what the player already sees (matches_for_player, child_training_attendance, their sent reports), a report
-- still waiting for the self-reflection counts for nothing, and a teammate's matches never count. The badges-seen key
-- joins the seen marks. Test people are named after footballers. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing badge fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.b834id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98340000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE b834_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON b834_results TO authenticated, anon;
CREATE FUNCTION pg_temp.b834actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.b834id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.b834check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.b834_results VALUES(label, ok IS TRUE, detail)
$$;
CREATE FUNCTION pg_temp.b834refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
-- A day of this season (1 July rule): October to December of its first year.
CREATE FUNCTION pg_temp.b834day(month integer, day integer) RETURNS date LANGUAGE sql STABLE AS $$
 SELECT make_date(extract(year FROM current_date - interval '6 months')::integer, month, day)
$$;
-- The caller's counts, picked.
CREATE FUNCTION pg_temp.b834counts(keys text[]) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT (SELECT jsonb_object_agg(k, c -> k) FROM unnest(keys) k) FROM public.my_badge_counts() c
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Badge Academy (100, Athens time; games, season plan, idp and badges on): Otto Rehhagel (10) coaches the U16 and the
-- U17. Angelos Charisteas (20, adult, born 10 October) is in both (40, 41); Theodoros Zagorakis (21, 14, parent Takis
-- Fyssas 30 consented) and Giorgos Karagounis (22, 14, parent Michalis Kapsis 31 hasn't) are in the U16. Traianos
-- Dellas (23, adult) plays for Fernando Santos (11) in Other Academy (101), which has no badges.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.b834id(n),'synthetic-'||n||'@badges834.invalid',now() FROM unnest(ARRAY[1,10,11,20,21,22,23,30,31]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.b834id(1),'club','Vassilis Tsiartas'),(pg_temp.b834id(10),'coach','Otto Rehhagel'),(pg_temp.b834id(11),'coach','Fernando Santos'),
 (pg_temp.b834id(20),'player','Angelos Charisteas'),(pg_temp.b834id(21),'player','Theodoros Zagorakis'),
 (pg_temp.b834id(22),'player','Giorgos Karagounis'),(pg_temp.b834id(23),'player','Traianos Dellas'),
 (pg_temp.b834id(30),'parent','Takis Fyssas'),(pg_temp.b834id(31),'parent','Michalis Kapsis');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES
 (pg_temp.b834id(100),pg_temp.b834id(1),'Badge Academy','BD834A'),(pg_temp.b834id(101),pg_temp.b834id(1),'Other Academy','BD834B');
UPDATE public.organizations SET time_zone = 'Europe/Athens' WHERE id = pg_temp.b834id(100);
INSERT INTO public.academy_features(organization_id,feature)
 SELECT pg_temp.b834id(100), f FROM unnest(ARRAY['games','season_plan','idp','badges']) f
 UNION ALL SELECT pg_temp.b834id(101), f FROM unnest(ARRAY['games','season_plan']) f ON CONFLICT DO NOTHING;
-- TRAK-837: a new academy now starts with the player frame, idp and badges. Keep this suite's setup as it was: the
-- other academy has none of them, and the badge academy has idp and badges without the frame.
DELETE FROM public.academy_features WHERE (organization_id = pg_temp.b834id(101) AND feature IN ('player_frame','idp','badges'))
  OR (organization_id = pg_temp.b834id(100) AND feature = 'player_frame');
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.b834id(10),pg_temp.b834id(100)),(pg_temp.b834id(11),pg_temp.b834id(101));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES
 (pg_temp.b834id(20), make_date(1984, 10, 10)), (pg_temp.b834id(21), current_date - interval '14 years'),
 (pg_temp.b834id(22), current_date - interval '14 years'), (pg_temp.b834id(23), make_date(1981, 3, 1));
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES
 (pg_temp.b834id(21),pg_temp.b834id(30)),(pg_temp.b834id(22),pg_temp.b834id(31));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id,position,created_at) VALUES
 (pg_temp.b834id(40),pg_temp.b834id(10),'Angelos Charisteas','U16',pg_temp.b834id(20),'Attacker',now() - interval '400 days'),
 (pg_temp.b834id(41),pg_temp.b834id(10),'Angelos Charisteas','U17',pg_temp.b834id(20),'Attacker',now() - interval '400 days'),
 (pg_temp.b834id(42),pg_temp.b834id(10),'Theodoros Zagorakis','U16',pg_temp.b834id(21),'Midfielder',now() - interval '400 days'),
 (pg_temp.b834id(43),pg_temp.b834id(10),'Giorgos Karagounis','U16',pg_temp.b834id(22),'Midfielder',now() - interval '400 days'),
 (pg_temp.b834id(44),pg_temp.b834id(11),'Traianos Dellas','U16',pg_temp.b834id(23),'Defender',now() - interval '400 days');

-- Five published matches. A (500, 10 Oct, home): Charisteas starts up front and scores three, the last set up by
-- Zagorakis, who came on in midfield. B (501, 20 Oct, away): Zagorakis starts; Charisteas comes on in midfield, moves up
-- front and goes beyond what was asked. C (502, 5 Nov, away): Charisteas doesn't play. D (503, 20 Nov, away): Zagorakis
-- doesn't show and Charisteas starts in his place at the back, and scores. E (504, 25 Nov, home): the U17, Charisteas
-- starts up front.
INSERT INTO public.coach_calendar_events(id,coach_user_id,title,event_type,opponent,home_away,event_date,start_time,starts_at,published,squad,competition)
 SELECT pg_temp.b834id(id), pg_temp.b834id(10), 'vs ' || opp, 'match', opp, ha, pg_temp.b834day(mo, d), '18:00',
   (pg_temp.b834day(mo, d) + time '18:00') AT TIME ZONE 'UTC', true, sq, 'league'
 FROM (VALUES (500,'Portugal','home',10,10,'U16'),(501,'Spain','away',10,20,'U16'),(502,'Russia','away',11,5,'U16'),
   (503,'France','away',11,20,'U16'),(504,'Czechia','home',11,25,'U17')) AS m(id,opp,ha,mo,d,sq);
INSERT INTO public.game_plans(event_id,strength,scouting,goals,formation)
 SELECT pg_temp.b834id(n),'similar','','[]','4-4-2' FROM unnest(ARRAY[500,501,502,503,504]) n;
INSERT INTO public.game_plan_players(event_id,squad_player_id,role,slot,job,note,context,expectation) VALUES
 (pg_temp.b834id(500),pg_temp.b834id(40),'starter',10,'','','{}','usual'),(pg_temp.b834id(500),pg_temp.b834id(42),'bench',NULL,'','','{}','usual'),
 (pg_temp.b834id(501),pg_temp.b834id(42),'starter',6,'','','{}','usual'),(pg_temp.b834id(501),pg_temp.b834id(40),'bench',NULL,'','','{}','usual'),
 (pg_temp.b834id(502),pg_temp.b834id(40),'bench',NULL,'','','{}','usual'),
 (pg_temp.b834id(503),pg_temp.b834id(42),'starter',4,'','','{}','usual'),(pg_temp.b834id(503),pg_temp.b834id(40),'bench',NULL,'','','{}','usual'),
 (pg_temp.b834id(504),pg_temp.b834id(41),'starter',10,'','','{}','usual');
INSERT INTO public.game_evaluations(event_id,published_at,our_score,their_score,goals) VALUES
 (pg_temp.b834id(500),now(),3,0,jsonb_build_array(jsonb_build_object('scorer',pg_temp.b834id(40)),jsonb_build_object('scorer',pg_temp.b834id(40)),
   jsonb_build_object('scorer',pg_temp.b834id(40),'assist',pg_temp.b834id(42)))),
 (pg_temp.b834id(501),now(),0,1,'[]'),(pg_temp.b834id(502),now(),1,1,'[]'),
 (pg_temp.b834id(503),now(),1,0,jsonb_build_array(jsonb_build_object('scorer',pg_temp.b834id(40)))),(pg_temp.b834id(504),now(),0,0,'[]');
INSERT INTO public.game_evaluation_players(event_id,squad_player_id,played,line,moved_to,started_for,against_expectation) VALUES
 (pg_temp.b834id(500),pg_temp.b834id(40),true,'Attacker','{}',NULL,'met'),(pg_temp.b834id(500),pg_temp.b834id(42),true,'Midfielder','{}',NULL,'met'),
 (pg_temp.b834id(501),pg_temp.b834id(40),true,'Midfielder','{Attacker}',NULL,'above'),(pg_temp.b834id(501),pg_temp.b834id(42),true,'Midfielder','{}',NULL,'met'),
 (pg_temp.b834id(502),pg_temp.b834id(40),false,NULL,'{}',NULL,'met'),
 (pg_temp.b834id(503),pg_temp.b834id(42),false,NULL,'{}',NULL,'met'),(pg_temp.b834id(503),pg_temp.b834id(40),true,'Defender','{}',pg_temp.b834id(42),'met'),
 (pg_temp.b834id(504),pg_temp.b834id(41),true,'Attacker','{}',NULL,'met');
INSERT INTO public.game_review_for_family(event_id,squad_player_id,expectation,against_expectation,our_score,their_score)
 SELECT p.event_id, p.squad_player_id, 'usual', p.against_expectation, g.our_score, g.their_score
 FROM public.game_evaluation_players p JOIN public.game_evaluations g ON g.event_id = p.event_id
 WHERE p.played AND p.event_id IN (SELECT pg_temp.b834id(n) FROM unnest(ARRAY[500,501,502,503,504]) n);
INSERT INTO public.game_review_for_player(event_id,squad_player_id)
 SELECT event_id, squad_player_id FROM public.game_review_for_family WHERE event_id IN (SELECT pg_temp.b834id(n) FROM unnest(ARRAY[500,501,502,503,504]) n);

-- Trainings of the U16: 5 Oct (only Zagorakis there), 3, 10 and 17 Nov (Charisteas at all three), 1 Dec (Charisteas)
-- and 8 Dec (only Zagorakis).
INSERT INTO public.coach_sessions(id,coach_user_id,session_type,title,session_date,squad)
 SELECT pg_temp.b834id(id), pg_temp.b834id(10), 'training', 'Training', pg_temp.b834day(mo, d), 'U16'
 FROM (VALUES (600,10,5),(601,11,3),(602,11,10),(603,11,17),(604,12,1),(605,12,8)) AS s(id,mo,d);
INSERT INTO public.session_attendance(session_id,squad_player_id,status)
 SELECT pg_temp.b834id(s), pg_temp.b834id(p), 'present' FROM (VALUES (600,42),(601,40),(602,40),(603,40),(604,40),(605,42)) AS a(s,p);

-- His answers on joining, and self-reflections for 1 Nov (sent five days before) and 1 Dec (sent the day before).
INSERT INTO public.player_reflections(squad_player_id,report_day,sent_at,best,hard,next_title,next_band,next_position) VALUES
 (pg_temp.b834id(40),NULL,now() - interval '300 days','{Shooting}','{Heading}','Wins their headers','physical',NULL),
 (pg_temp.b834id(40),pg_temp.b834day(11,1),(pg_temp.b834day(10,27) + time '12:00') AT TIME ZONE 'Europe/Athens','{Shooting}','{Heading}',NULL,NULL,'Attacker'),
 (pg_temp.b834id(40),pg_temp.b834day(12,1),(pg_temp.b834day(11,30) + time '12:00') AT TIME ZONE 'Europe/Athens','{Shooting}','{Heading}',NULL,NULL,'Attacker');
-- Objectives: his own choice and a library one met and shared; one met his coach never shared; his second choice open.
INSERT INTO public.player_objectives(id,squad_player_id,slot,title,source,status,shared_at,retired_at) VALUES
 (pg_temp.b834id(80),pg_temp.b834id(40),1,'Wins their headers','player','met',now() - interval '60 days',now() - interval '20 days'),
 (pg_temp.b834id(81),pg_temp.b834id(40),2,'Scans before receiving','library','met',now() - interval '60 days',now() - interval '20 days'),
 (pg_temp.b834id(82),pg_temp.b834id(40),1,'Plays forward first time','library','met',NULL,now() - interval '20 days'),
 (pg_temp.b834id(83),pg_temp.b834id(40),1,'Talks to the back line','player','open',now() - interval '10 days',NULL);
-- Two reports. The U16 season's report days are 1 Nov and 1 Dec, and the 1 Dec report is its last: every training of its period attended and the last homework all done. A 15 Dec report (its own
-- season of three report days) still waits for his self-reflection.
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on) VALUES
 (pg_temp.b834id(50),pg_temp.b834id(10),'U16',pg_temp.b834day(10,1),pg_temp.b834day(12,1));
INSERT INTO public.season_evaluations(id,plan_id,due_on) VALUES
 (pg_temp.b834id(70),pg_temp.b834id(50),pg_temp.b834day(12,1)),(pg_temp.b834id(71),pg_temp.b834id(50),pg_temp.b834day(12,15));
INSERT INTO public.report_for_player(evaluation_id,squad_player_id,report,sent_at) VALUES
 (pg_temp.b834id(70),pg_temp.b834id(40),jsonb_build_object('report_day',pg_temp.b834day(12,1),
   'report_days',jsonb_build_array(pg_temp.b834day(11,1),pg_temp.b834day(12,1)),
   'trainings',jsonb_build_object('attended',3,'total',3),'last_homework',jsonb_build_array(jsonb_build_object('done',2,'total',2))),now()),
 (pg_temp.b834id(71),pg_temp.b834id(40),jsonb_build_object('report_day',pg_temp.b834day(12,15),
   'report_days',jsonb_build_array(pg_temp.b834day(11,1),pg_temp.b834day(12,1),pg_temp.b834day(12,15)),
   'trainings',jsonb_build_object('attended',2,'total',2),'last_homework',jsonb_build_array(jsonb_build_object('done',1,'total',1))),now());
-- Homework twice a week: both sessions in its first week, one in its second.
INSERT INTO public.player_homework(id,squad_player_id,evaluation_id,area,drill,per_week,starts_on,ends_on) VALUES
 (pg_temp.b834id(90),pg_temp.b834id(40),pg_temp.b834id(70),'physical','phy-jumps',2,pg_temp.b834day(12,1),pg_temp.b834day(12,29));
INSERT INTO public.homework_done(homework_id,week,done_on) VALUES
 (pg_temp.b834id(90),0,pg_temp.b834day(12,2)),(pg_temp.b834id(90),0,pg_temp.b834day(12,4)),(pg_temp.b834id(90),1,pg_temp.b834day(12,9));
-- A task he ticked off, and an event he only opened.
INSERT INTO public.trak_tasks(id,organization_id,coach_user_id,squad,squad_player_id,source_type,answer_kind,title) VALUES
 (pg_temp.b834id(95),pg_temp.b834id(100),pg_temp.b834id(10),'U16',pg_temp.b834id(40),'manual','got_it','Bring your boots'),
 (pg_temp.b834id(96),pg_temp.b834id(100),pg_temp.b834id(10),'U16',pg_temp.b834id(40),'manual','seen','Changed time');
INSERT INTO public.task_responses(task_id,squad_player_id,responder_user_id,answer_kind,source_version) VALUES
 (pg_temp.b834id(95),pg_temp.b834id(40),pg_temp.b834id(20),'got_it',1),(pg_temp.b834id(96),pg_temp.b834id(40),pg_temp.b834id(20),'seen',1);
SET LOCAL ROLE authenticated;
SELECT pg_temp.b834actor(30);
SELECT public.record_parental_consent(pg_temp.b834id(21), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');

-- ── 1. His counts ───────────────────────────────────────────────────────────
SELECT pg_temp.b834actor(20);
SELECT pg_temp.b834check(pg_temp.b834counts(ARRAY['apps','starts','goals','assists','hat','above','homeaway','opener','bday','moct','moved','pos'])
    = '{"apps": 4, "starts": 3, "goals": 4, "assists": 0, "hat": 1, "above": 1, "homeaway": 2, "opener": 1, "bday": 1, "moct": 2, "moved": 1, "pos": 3}'::jsonb,
  '1 matches: played, started (in a no-show''s place too), goals, a hat-trick, beyond what was asked, home and away, the opener, his birthday, October, a new squad, three lines',
  pg_temp.b834counts(ARRAY['apps','starts','goals','assists','hat','above','homeaway','opener','bday','moct','moved','pos'])::text);
SELECT pg_temp.b834check(pg_temp.b834counts(ARRAY['tr','fullmonth','mnov','mdec']) = '{"tr": 4, "fullmonth": 1, "mnov": 3, "mdec": 1}'::jsonb,
  '1 trainings: four attended, every one in November, three in November and one in December',
  pg_temp.b834counts(ARRAY['tr','fullmonth','mnov','mdec'])::text);
SELECT pg_temp.b834check(pg_temp.b834counts(ARRAY['about','looks','early','always','ever','hwall'])
    = '{"about": 1, "looks": 2, "early": 1, "always": 1, "ever": 1, "hwall": 1}'::jsonb,
  '1 self-reflections and reports: on joining, two report days, one five days early, every report day of a season; the report still waiting counts for nothing',
  pg_temp.b834counts(ARRAY['about','looks','early','always','ever','hwall'])::text);
SELECT pg_temp.b834check(pg_temp.b834counts(ARRAY['met','picks','met_objectives','hw','hwweek','task1'])
    = jsonb_build_object('met', 2, 'picks', 2, 'met_objectives', jsonb_build_array(
        jsonb_build_object('title', 'Scans before receiving', 'band', null, 'on', ((now() - interval '20 days') AT TIME ZONE 'Europe/Athens')::date),
        jsonb_build_object('title', 'Wins their headers', 'band', 'physical', 'on', ((now() - interval '20 days') AT TIME ZONE 'Europe/Athens')::date)),
      'hw', 3, 'hwweek', 1, 'task1', 1),
  '1 objectives met and his own choices, only shared ones; homework sessions and a full week; a task ticked off, not one only opened',
  pg_temp.b834counts(ARRAY['met','picks','met_objectives','hw','hwweek','task1'])::text);

-- ── 2. Every count agrees with what he already sees ─────────────────────────
SELECT pg_temp.b834check((SELECT jsonb_build_object('apps', count(*) FILTER (WHERE played), 'starts', count(*) FILTER (WHERE started),
      'goals', sum(goals) FILTER (WHERE played), 'assists', sum(assists) FILTER (WHERE played)) FROM public.matches_for_player())
    = pg_temp.b834counts(ARRAY['apps','starts','goals','assists']),
  '2 matches agree with his Matches and Stats (matches_for_player)');
SELECT pg_temp.b834check((SELECT attended FROM public.child_training_attendance(pg_temp.b834id(20))) = (public.my_badge_counts() ->> 'tr')::integer,
  '2 trainings agree with his Stats (child_training_attendance)');

-- ── 2b. TRAK-887: the day each count went up ────────────────────────────────
-- Every count has as many days as its number, and his are the fixtures' own days.
SELECT pg_temp.b834check(NOT EXISTS (SELECT 1 FROM public.my_badge_counts() c, jsonb_each(c -> 'days') d(k, days)
    WHERE k <> 'kickoff' AND coalesce(jsonb_array_length(days), 0) <> (c ->> k)::integer),
  '2b every count has one day for each step', (SELECT (c -> 'days')::text FROM public.my_badge_counts() c));
SELECT pg_temp.b834check((SELECT (c -> 'days') - 'kickoff' - 'about' - 'task1' - 'met' - 'picks' FROM public.my_badge_counts() c) = jsonb_build_object(
    'apps', jsonb_build_array(pg_temp.b834day(10,10), pg_temp.b834day(10,20), pg_temp.b834day(11,20), pg_temp.b834day(11,25)),
    'starts', jsonb_build_array(pg_temp.b834day(10,10), pg_temp.b834day(11,20), pg_temp.b834day(11,25)),
    'goals', jsonb_build_array(pg_temp.b834day(10,10), pg_temp.b834day(10,10), pg_temp.b834day(10,10), pg_temp.b834day(11,20)),
    'hat', jsonb_build_array(pg_temp.b834day(10,10)), 'above', jsonb_build_array(pg_temp.b834day(10,20)),
    'homeaway', jsonb_build_array(pg_temp.b834day(10,20), pg_temp.b834day(11,25)),
    'tr', jsonb_build_array(pg_temp.b834day(11,3), pg_temp.b834day(11,10), pg_temp.b834day(11,17), pg_temp.b834day(12,1)),
    'fullmonth', jsonb_build_array(pg_temp.b834day(11,17)),
    'ever', jsonb_build_array(pg_temp.b834day(12,1)), 'hwall', jsonb_build_array(pg_temp.b834day(12,1)),
    'always', jsonb_build_array(pg_temp.b834day(12,1)),
    'hw', jsonb_build_array(pg_temp.b834day(12,2), pg_temp.b834day(12,4), pg_temp.b834day(12,9)),
    'hwweek', jsonb_build_array(pg_temp.b834day(12,4)),
    'looks', jsonb_build_array(pg_temp.b834day(10,27), pg_temp.b834day(11,30)), 'early', jsonb_build_array(pg_temp.b834day(10,27)),
    'bday', jsonb_build_array(pg_temp.b834day(10,10)), 'opener', jsonb_build_array(pg_temp.b834day(10,10)),
    'moved', jsonb_build_array(pg_temp.b834day(11,25)),
    'pos', jsonb_build_array(pg_temp.b834day(10,10), pg_temp.b834day(10,20), pg_temp.b834day(11,20)),
    'moct', jsonb_build_array(pg_temp.b834day(10,10), pg_temp.b834day(10,20)),
    'mnov', jsonb_build_array(pg_temp.b834day(11,3), pg_temp.b834day(11,10), pg_temp.b834day(11,17)),
    'mdec', jsonb_build_array(pg_temp.b834day(12,1))),
  '2b match, training, report, homework and self-reflection days: a hat-trick''s three goals on one day, home and away when both are reached, a month''s last training',
  (SELECT (c -> 'days')::text FROM public.my_badge_counts() c));
SELECT pg_temp.b834check((SELECT c -> 'days' -> 'met' = jsonb_build_array(((now() - interval '20 days') AT TIME ZONE 'Europe/Athens')::date,
      ((now() - interval '20 days') AT TIME ZONE 'Europe/Athens')::date)
    AND c -> 'days' -> 'about' = jsonb_build_array(((now() - interval '300 days') AT TIME ZONE 'Europe/Athens')::date)
    AND jsonb_array_length(c -> 'days' -> 'kickoff') = 1 AND jsonb_array_length(c -> 'days' -> 'task1') = 1
    FROM public.my_badge_counts() c),
  '2b moments are days in the academy''s time zone: objectives met, his answers on joining; Kick-off and a task have theirs',
  (SELECT (c -> 'days')::text FROM public.my_badge_counts() c));

-- ── 3. Nothing about anyone else ────────────────────────────────────────────
SELECT pg_temp.b834actor(21);
SELECT pg_temp.b834check(pg_temp.b834counts(ARRAY['apps','starts','goals','assists','tr','met','about'])
    = '{"apps": 2, "starts": 1, "goals": 0, "assists": 1, "tr": 2, "met": 0, "about": 0}'::jsonb,
  '3 a teammate gets his own counts, never Charisteas''s',
  pg_temp.b834counts(ARRAY['apps','starts','goals','assists','tr','met','about'])::text);
SELECT pg_temp.b834actor(30);
SELECT pg_temp.b834check(public.my_badge_counts() IS NULL, '3 his parent gets nothing');
SELECT pg_temp.b834actor(10);
SELECT pg_temp.b834check(public.my_badge_counts() IS NULL, '3 his coach gets nothing');
SELECT pg_temp.b834actor(1);
SELECT pg_temp.b834check(public.my_badge_counts() IS NULL, '3 the club admin gets nothing');
SELECT pg_temp.b834actor(22);
SELECT pg_temp.b834check(public.my_badge_counts() IS NULL, '3 a player waiting for consent gets nothing');
SELECT pg_temp.b834actor(23);
SELECT pg_temp.b834check(public.my_badge_counts() IS NULL, '3 a player in an academy without badges gets nothing');
RESET ROLE;
DELETE FROM public.academy_features WHERE organization_id = pg_temp.b834id(100) AND feature = 'badges';
SET LOCAL ROLE authenticated;
SELECT pg_temp.b834actor(20);
SELECT pg_temp.b834check(public.my_badge_counts() IS NULL, '3 with the switch off, nothing');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.b834check(pg_temp.b834refused('SELECT public.my_badge_counts()', '42501'), '3 a signed-out caller can''t ask');
RESET ROLE;

-- ── 4. "New badge" marks ────────────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SELECT pg_temp.b834actor(20);
SELECT pg_temp.b834check(NOT pg_temp.b834refused(format('INSERT INTO public.user_seen_marks(mark_key,value) VALUES (%L,%L)',
    'trak:badges-seen:' || pg_temp.b834id(20), '{"kickoff": 1}'), '23514'),
  '4 a player keeps which badges they have seen on their account');
SELECT pg_temp.b834check(pg_temp.b834refused(format('INSERT INTO public.user_seen_marks(mark_key,value) VALUES (%L,%L)',
    'trak:badges-other:' || pg_temp.b834id(20), '{}'), '23514'),
  '4 no other new key');
SELECT pg_temp.b834check(pg_temp.b834refused(format('INSERT INTO public.user_seen_marks(mark_key,value) VALUES (%L,%L)',
    'trak:badges-seen:' || pg_temp.b834id(21), '{}'), '42501'),
  '4 nor anyone else''s');
RESET ROLE;

DO $$
DECLARE failed text;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') INTO failed FROM pg_temp.b834_results WHERE NOT ok;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Badge checks failed: %', failed; END IF;
 IF (SELECT count(*) FROM pg_temp.b834_results) < 16 THEN RAISE EXCEPTION 'Badges: only % checks ran', (SELECT count(*) FROM pg_temp.b834_results); END IF;
END $$;
ROLLBACK;
