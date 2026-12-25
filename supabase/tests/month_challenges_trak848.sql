-- @trak-suite mode=--month-challenges in-all=true
-- TRAK-848 (index TRAK-810): the monthly challenges from January to September, in my_month_challenges(). Each month
-- counts its own trainings attended, matches played and homework weeks, entered at the latest 14 days after it ends;
-- either route earns the badge, which stays earned whatever a coach changes later, unless it's taken back with a reason.
-- Nothing before January 2027 counts. A player gets their own only. Dates are fixed, and "today" is passed in, so the
-- suite doesn't depend on the day it runs. Test people are named after footballers. The suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing month challenge fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.m848id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98480000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE m848_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON m848_results TO authenticated, anon;
CREATE FUNCTION pg_temp.m848actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.m848id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.m848check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.m848_results VALUES(label, ok IS TRUE, detail)
$$;
CREATE FUNCTION pg_temp.m848refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
-- One month on a day, shortened: {"open", "earned", "trainings": "5/6", …}.
CREATE FUNCTION pg_temp.m848on(today date, badge text) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('open', m -> 'open', 'earned', m -> 'earned_on')
   || (SELECT jsonb_object_agg(r ->> 'by', (r ->> 'n') || '/' || (r ->> 'of')) FROM jsonb_array_elements(m -> 'routes') r)
 FROM (SELECT trak_private.month_challenges(today) -> badge AS m) x
$$;
CREATE FUNCTION pg_temp.m848training(n integer, day date, player integer, status text DEFAULT 'present', entered timestamptz DEFAULT NULL,
  squad text DEFAULT 'U16') RETURNS void LANGUAGE sql AS $$
 INSERT INTO public.coach_sessions(id,coach_user_id,session_type,title,session_date,squad)
  VALUES (pg_temp.m848id(n), pg_temp.m848id(10), 'training', 'Training', day, squad);
 INSERT INTO public.session_attendance(session_id,squad_player_id,status,created_at)
  VALUES (pg_temp.m848id(n), pg_temp.m848id(player), status, coalesce(entered, day + time '18:00'));
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Month Academy (100, Athens time): Otto Rehhagel (10) coaches the U16 and the U17. Angelos Charisteas (20, adult) is in
-- both (40, 41); Theodoros Zagorakis (21, 14, his parent Takis Fyssas 30 hasn't consented) and Stelios Giannakopoulos
-- (22, adult) are in the U16.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.m848id(n),'synthetic-'||n||'@months848.invalid',now() FROM unnest(ARRAY[1,10,20,21,22,30]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.m848id(1),'club','Vassilis Tsiartas'),(pg_temp.m848id(10),'coach','Otto Rehhagel'),
 (pg_temp.m848id(20),'player','Angelos Charisteas'),(pg_temp.m848id(21),'player','Theodoros Zagorakis'),
 (pg_temp.m848id(22),'player','Stelios Giannakopoulos'),(pg_temp.m848id(30),'parent','Takis Fyssas');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES (pg_temp.m848id(100),pg_temp.m848id(1),'Month Academy','MC848A');
UPDATE public.organizations SET time_zone = 'Europe/Athens' WHERE id = pg_temp.m848id(100);
INSERT INTO public.academy_features(organization_id,feature)
 SELECT pg_temp.m848id(100), f FROM unnest(ARRAY['games','season_plan','idp','badges']) f ON CONFLICT DO NOTHING;
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.m848id(10),pg_temp.m848id(100));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES
 (pg_temp.m848id(20), make_date(1984, 10, 10)), (pg_temp.m848id(21), current_date - interval '14 years'), (pg_temp.m848id(22), make_date(1984, 7, 12));
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES (pg_temp.m848id(21),pg_temp.m848id(30));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id,position,created_at) VALUES
 (pg_temp.m848id(40),pg_temp.m848id(10),'Angelos Charisteas','U16',pg_temp.m848id(20),'Attacker','2026-08-01'),
 (pg_temp.m848id(41),pg_temp.m848id(10),'Angelos Charisteas','U17',pg_temp.m848id(20),'Attacker','2026-08-01'),
 (pg_temp.m848id(42),pg_temp.m848id(10),'Theodoros Zagorakis','U16',pg_temp.m848id(21),'Midfielder','2026-08-01'),
 (pg_temp.m848id(43),pg_temp.m848id(10),'Stelios Giannakopoulos','U16',pg_temp.m848id(22),'Attacker','2026-08-01');

-- September 2026, before the challenges start: six trainings attended.
SELECT pg_temp.m848training(600 + n, make_date(2026, 9, 3 + n * 3), 40) FROM generate_series(1,6) n;
-- January 2027: four for the U16, one of them for the whole roster (both his squad rows match it), one he missed.
SELECT pg_temp.m848training(610, '2027-01-05', 40), pg_temp.m848training(611, '2027-01-07', 40), pg_temp.m848training(612, '2027-01-12', 40),
 pg_temp.m848training(613, '2027-01-14', 40, squad => NULL), pg_temp.m848training(614, '2027-01-19', 40, 'absent');
-- And one whose event was cancelled after the register was taken.
INSERT INTO public.coach_calendar_events(id,coach_user_id,title,event_type,event_date,start_time,starts_at,published,squad)
 VALUES (pg_temp.m848id(500),pg_temp.m848id(10),'Training','training','2027-01-21','18:00','2027-01-21 16:00+00',true,'U16');
SELECT pg_temp.m848training(615, '2027-01-21', 40);
UPDATE public.coach_sessions SET event_id = pg_temp.m848id(500) WHERE id = pg_temp.m848id(615);
UPDATE public.coach_calendar_events SET status = 'cancelled' WHERE id = pg_temp.m848id(500);

-- ── 1. Before January 2027 ──────────────────────────────────────────────────
SELECT pg_temp.m848actor(20);
SELECT pg_temp.m848check((SELECT jsonb_object_agg(k, v -> 'month') = '{"mjan": "2027-01-01", "mfeb": "2027-02-01", "mmar": "2027-03-01",
    "mapr": "2027-04-01", "mmay": "2027-05-01", "mjun": "2027-06-01", "mjul": "2027-07-01", "maug": "2027-08-01", "msep": "2027-09-01"}'::jsonb
    AND bool_and(v -> 'open' = 'false' AND v -> 'earned_on' = 'null') FROM jsonb_each(trak_private.month_challenges('2026-12-30')) x(k, v)),
  '1 nine months, each its next one from January 2027 on, none started', trak_private.month_challenges('2026-12-30')::text);
SELECT pg_temp.m848check(pg_temp.m848on('2026-12-30','msep') = '{"open": false, "earned": null, "trainings": "0/6"}'
    AND NOT EXISTS (SELECT 1 FROM public.month_badges),
  '1 six trainings in September 2026 earn nothing', pg_temp.m848on('2026-12-30','msep')::text);
SELECT pg_temp.m848check((SELECT string_agg(k || ' ' || r, ', ' ORDER BY v ->> 'month') FROM (SELECT k, v, (SELECT string_agg((x ->> 'by') || ' ' || (x ->> 'of'), ' or ')
     FROM jsonb_array_elements(v -> 'routes') x) AS r FROM jsonb_each(trak_private.month_challenges('2026-12-30')) e(k, v)) y)
   = 'mjan trainings 6, mfeb matches 2 or trainings 4, mmar trainings 6, mapr matches 2 or trainings 4, mmay matches 3 or trainings 6, '
     || 'mjun trainings 4 or weeks 2, mjul trainings 2 or weeks 2, maug trainings 3 or weeks 2, msep trainings 6',
  '1 each month''s rule');

-- ── 2. A month is earned, and stays earned ──────────────────────────────────
SELECT pg_temp.m848check(pg_temp.m848on('2027-01-25','mjan') = '{"open": true, "earned": null, "trainings": "4/6"}',
  '2 the whole roster''s training counts once; a missed one and a cancelled one never', pg_temp.m848on('2027-01-25','mjan')::text);
SELECT pg_temp.m848training(616, '2027-01-26', 40), pg_temp.m848training(617, '2027-01-28', 40), pg_temp.m848training(618, '2027-01-30', 40);
SELECT pg_temp.m848check(pg_temp.m848on('2027-01-30','mjan') = '{"open": true, "earned": "2027-01-28", "trainings": "7/6"}',
  '2 earned on the day of the sixth', pg_temp.m848on('2027-01-30','mjan')::text);
UPDATE public.session_attendance SET status = 'absent' WHERE session_id IN (pg_temp.m848id(610), pg_temp.m848id(611));
SELECT pg_temp.m848check(pg_temp.m848on('2027-01-31','mjan') = '{"open": true, "earned": "2027-01-28", "trainings": "5/6"}',
  '2 the coach corrects two registers: the count follows, the badge stays', pg_temp.m848on('2027-01-31','mjan')::text);
SELECT pg_temp.m848check((SELECT count(*) = 1 FROM public.month_badges), '2 kept once, however often it is read');

-- ── 3. Two routes ───────────────────────────────────────────────────────────
-- February: one match and three trainings, then a second match. The other match he watched from the bench.
INSERT INTO public.coach_calendar_events(id,coach_user_id,title,event_type,opponent,home_away,event_date,start_time,starts_at,published,squad,competition)
 SELECT pg_temp.m848id(id), pg_temp.m848id(10), 'vs ' || opp, 'match', opp, 'home', d, '18:00', (d + time '18:00') AT TIME ZONE 'UTC', true, 'U16', 'league'
 FROM (VALUES (501,'Portugal',DATE '2027-02-06'),(502,'Spain','2027-02-13'),(503,'Russia','2027-02-20')) AS m(id,opp,d);
INSERT INTO public.game_plans(event_id,strength,scouting,goals,formation) SELECT pg_temp.m848id(n),'similar','','[]','4-4-2' FROM unnest(ARRAY[501,502,503]) n;
INSERT INTO public.game_plan_players(event_id,squad_player_id,role,slot,job,note,context,expectation)
 SELECT pg_temp.m848id(n),pg_temp.m848id(40),'bench',NULL,'','','{}','usual' FROM unnest(ARRAY[501,502,503]) n;
INSERT INTO public.game_evaluations(event_id,published_at,our_score,their_score,goals) VALUES
 (pg_temp.m848id(501),'2027-02-07',1,0,'[]'),(pg_temp.m848id(502),'2027-02-14',0,0,'[]');
INSERT INTO public.game_evaluation_players(event_id,squad_player_id,played,line,moved_to,started_for,against_expectation) VALUES
 (pg_temp.m848id(501),pg_temp.m848id(40),true,'Attacker','{}',NULL,'met'),(pg_temp.m848id(502),pg_temp.m848id(40),false,NULL,'{}',NULL,'met');
SELECT pg_temp.m848training(620 + n, make_date(2027, 2, n * 2), 40) FROM generate_series(1,3) n;
SELECT pg_temp.m848check(pg_temp.m848on('2027-02-15','mfeb') = '{"open": true, "earned": null, "matches": "1/2", "trainings": "3/4"}',
  '3 each route has its own count; they don''t add up, and a match from the bench is no match', pg_temp.m848on('2027-02-15','mfeb')::text);
INSERT INTO public.game_evaluations(event_id,published_at,our_score,their_score,goals) VALUES (pg_temp.m848id(503),'2027-02-21',2,0,'[]');
INSERT INTO public.game_evaluation_players(event_id,squad_player_id,played,line,moved_to,started_for,against_expectation)
 VALUES (pg_temp.m848id(503),pg_temp.m848id(40),true,'Attacker','{}',NULL,'met');
SELECT pg_temp.m848check(pg_temp.m848on('2027-02-22','mfeb') = '{"open": true, "earned": "2027-02-20", "matches": "2/2", "trainings": "3/4"}',
  '3 either route earns it: a substitute who came on played', pg_temp.m848on('2027-02-22','mfeb')::text);
SELECT pg_temp.m848training(630 + n, make_date(2027, 1, 31), 40, entered => '2027-02-10') FROM generate_series(1,1) n;
SELECT pg_temp.m848check(pg_temp.m848on('2027-02-22','mfeb') ->> 'trainings' = '3/4' AND pg_temp.m848on('2027-01-31','mjan') ->> 'open' = 'true'
    AND pg_temp.m848on('2027-02-01','mjan') ->> 'open' = 'false' AND pg_temp.m848on('2027-02-15','mjan') ->> 'trainings' = '6/6',
  '3 a late entry goes to its own month, which is open until its last day', pg_temp.m848on('2027-02-15','mjan')::text);

-- ── 4. Fourteen days for late entries, by the academy's clock ───────────────
SELECT pg_temp.m848training(640 + n, make_date(2027, 3, n * 2), 40) FROM generate_series(1,5) n;
SELECT pg_temp.m848training(646, '2027-03-30', 40, entered => '2027-04-14 21:30+00'); -- 00:30 on the 15th in Athens
SELECT pg_temp.m848check(pg_temp.m848on('2027-04-20','mmar') = '{"open": false, "earned": null, "trainings": "5/6"}',
  '4 entered on the 15th day: too late', pg_temp.m848on('2027-04-20','mmar')::text);
SELECT pg_temp.m848training(647, '2027-03-31', 40, entered => '2027-04-14 20:30+00'); -- 23:30 on the 14th
SELECT pg_temp.m848check(pg_temp.m848on('2027-04-20','mmar') = '{"open": false, "earned": "2027-03-31", "trainings": "6/6"}',
  '4 entered on the 14th day: in time, even when the player opens Trak later', pg_temp.m848on('2027-04-20','mmar')::text);

-- ── 5. Homework weeks ───────────────────────────────────────────────────────
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on) VALUES (pg_temp.m848id(50),pg_temp.m848id(10),'U16','2026-09-01','2027-06-30');
INSERT INTO public.season_evaluations(id,plan_id,due_on) VALUES (pg_temp.m848id(70),pg_temp.m848id(50),'2027-05-25');
INSERT INTO public.player_homework(id,squad_player_id,evaluation_id,area,drill,per_week,starts_on,ends_on)
 VALUES (pg_temp.m848id(90),pg_temp.m848id(40),pg_temp.m848id(70),'physical','phy-jumps',3,'2027-05-25','2027-06-29');
-- Monday 31 May is May's; Wednesday 2 and Friday 4 June are one week.
INSERT INTO public.homework_done(homework_id,week,done_on,created_at) VALUES (pg_temp.m848id(90),0,'2027-05-31','2027-05-31'),
 (pg_temp.m848id(90),1,'2027-06-02','2027-06-02'),(pg_temp.m848id(90),1,'2027-06-04','2027-06-04');
SELECT pg_temp.m848check(pg_temp.m848on('2027-06-05','mjun') = '{"open": true, "earned": null, "trainings": "0/4", "weeks": "1/2"}',
  '5 a week from Monday to Sunday counts once, in its own month', pg_temp.m848on('2027-06-05','mjun')::text);
INSERT INTO public.homework_done(homework_id,week,done_on,created_at) VALUES (pg_temp.m848id(90),2,'2027-06-10','2027-06-10'),(pg_temp.m848id(90),2,'2027-06-12','2027-06-12');
SELECT pg_temp.m848check(pg_temp.m848on('2027-06-13','mjun') = '{"open": true, "earned": "2027-06-10", "trainings": "0/4", "weeks": "2/2"}',
  '5 the second week''s first session earns it', pg_temp.m848on('2027-06-13','mjun')::text);

-- ── 6. A new season; a badge taken back ─────────────────────────────────────
SELECT pg_temp.m848check(trak_private.month_challenges('2027-07-02') #>> '{mjan,month}' = '2028-01-01'
    AND pg_temp.m848on('2027-07-02','mjan') = '{"open": false, "earned": null, "trainings": "0/6"}'
    AND pg_temp.m848on('2027-07-02','mjul') = '{"open": true, "earned": null, "trainings": "0/2", "weeks": "0/2"}'
    AND (SELECT array_agg(month ORDER BY month) = '{2027-01-01,2027-02-01,2027-03-01,2027-06-01}' FROM public.month_badges),
  '6 a new season starts at nought and last season''s badges are kept', trak_private.month_challenges('2027-07-02')::text);
SELECT pg_temp.m848check(pg_temp.m848refused(format('UPDATE public.month_badges SET removed_at = now() WHERE month = %L', '2027-01-01'), '23514'),
  '6 no badge is taken back without a reason');
UPDATE public.month_badges SET removed_at = now(), removed_reason = 'Wrong player ticked' WHERE month = '2027-03-01';
SELECT pg_temp.m848check(pg_temp.m848on('2027-04-20','mmar') = '{"open": false, "earned": null, "trainings": "6/6"}',
  '6 one taken back is gone, and isn''t given again', pg_temp.m848on('2027-04-20','mmar')::text);

-- ── 7. Nobody else's ────────────────────────────────────────────────────────
SELECT pg_temp.m848actor(22);
SELECT pg_temp.m848check(pg_temp.m848on('2027-01-31','mjan') = '{"open": true, "earned": null, "trainings": "0/6"}',
  '7 a teammate has his own', pg_temp.m848on('2027-01-31','mjan')::text);
SET LOCAL ROLE authenticated;
SELECT pg_temp.m848check(public.my_month_challenges() ? 'mjan', '7 a player asks for their own');
SELECT pg_temp.m848check(pg_temp.m848refused('SELECT trak_private.month_challenges(NULL)', '42501'), '7 the app can''t set the day');
SELECT pg_temp.m848check(pg_temp.m848refused('SELECT * FROM public.month_badges', '42501'), '7 nor read the table');
SELECT pg_temp.m848check(pg_temp.m848refused('INSERT INTO public.month_badges VALUES (auth.uid(), ''2027-01-01'', ''2027-01-01'')', '42501'), '7 nor write it');
SELECT pg_temp.m848actor(21);
SELECT pg_temp.m848check(public.my_month_challenges() IS NULL, '7 a player waiting for consent gets nothing');
SELECT pg_temp.m848actor(30);
SELECT pg_temp.m848check(public.my_month_challenges() IS NULL, '7 a parent gets nothing');
SELECT pg_temp.m848actor(10);
SELECT pg_temp.m848check(public.my_month_challenges() IS NULL, '7 the coach gets nothing');
RESET ROLE;
DELETE FROM public.academy_features WHERE organization_id = pg_temp.m848id(100) AND feature = 'badges';
SET LOCAL ROLE authenticated;
SELECT pg_temp.m848actor(20);
SELECT pg_temp.m848check(public.my_month_challenges() IS NULL, '7 with the switch off, nothing');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.m848check(pg_temp.m848refused('SELECT public.my_month_challenges()', '42501'), '7 a signed-out caller can''t ask');
RESET ROLE;

DO $$
DECLARE failed text;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') INTO failed FROM pg_temp.m848_results WHERE NOT ok;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Month challenge checks failed: %', failed; END IF;
 IF (SELECT count(*) FROM pg_temp.m848_results) < 25 THEN RAISE EXCEPTION 'Month challenges: only % checks ran', (SELECT count(*) FROM pg_temp.m848_results); END IF;
END $$;
ROLLBACK;
