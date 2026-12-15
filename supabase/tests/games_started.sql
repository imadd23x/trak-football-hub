-- @trak-suite mode=--games-started in-all=true
-- TRAK-844 (Coach fixes 5/6, index TRAK-839): who started a match with no line-up. The coach marks who started, up to
-- the match's size (5, 7, 9 or 11 a side, kept on the evaluation); the database refuses more, and any other size. With a
-- line-up nothing changes: only its starters started. A started player counts as a start for the player (their matches
-- and badges) and on the family's copy of the review. Test people are named after footballers. Synthetic fixtures;
-- rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing games-started fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.s844id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98440000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE s844_results(label text, ok boolean);
GRANT SELECT, INSERT ON s844_results TO authenticated, anon, service_role;
CREATE FUNCTION pg_temp.s844actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.s844id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.s844check(ok boolean, label text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.s844_results VALUES(label, ok IS TRUE)
$$;
-- True when the statement fails with exactly this SQLSTATE and, when given, this message.
CREATE FUNCTION pg_temp.s844refused(statement text, code text, message text DEFAULT NULL) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text; msg text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; msg := SQLERRM; END;
 RETURN st IS NOT DISTINCT FROM code AND (message IS NULL OR msg = message);
END $$;
-- True when the statement runs; the harness prints why when it doesn't.
CREATE FUNCTION pg_temp.s844runs(statement text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 EXECUTE statement; RETURN true;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 's844runs: % (%)', SQLERRM, SQLSTATE; RETURN false;
END $$;
-- One player as the app sends them: played, started, their line.
CREATE FUNCTION pg_temp.s844p(n integer, played boolean, started boolean DEFAULT NULL, line text DEFAULT 'Midfielder') RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('id', pg_temp.s844id(n), 'played', played)
   || CASE WHEN played THEN jsonb_build_object('against_expectation', 'met', 'line', line) ELSE '{}'::jsonb END
   || CASE WHEN started IS NOT NULL THEN jsonb_build_object('started', started) ELSE '{}'::jsonb END
$$;
-- A 0–0 draft of a match with these players and this size, as a statement to run.
CREATE FUNCTION pg_temp.s844save(match integer, players jsonb, size integer DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
 SELECT format('SELECT public.save_game_evaluation(%L::uuid, 0, 0, %L::jsonb, %L, %L::text[], %L::jsonb, %L::integer)',
   pg_temp.s844id(match), '[]', '', '{}', players, size)
$$;
-- Who the draft of a match keeps as started, by fixture number.
CREATE FUNCTION pg_temp.s844started(match integer) RETURNS text LANGUAGE sql AS $$
 SELECT COALESCE(string_agg(right(p.squad_player_id::text, 2), ',' ORDER BY p.squad_player_id), '')
 FROM public.game_evaluation_players p WHERE p.event_id = pg_temp.s844id(match) AND p.started
$$;
-- The five who played match 600, the first `starters` of them marked as starting.
CREATE FUNCTION pg_temp.s844five(starters integer) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_agg(pg_temp.s844p(40 + i, true, i < starters) ORDER BY i) FROM generate_series(0, 5) i
$$;

-- ── Fixtures ───────────────────────────────────────────────────────────────
-- Vicente del Bosque (10) coaches the U14; Luis Aragonés (11) coaches in the same academy. Six players (40–45), each
-- with an account (20–25) and a guardian who consented (30–35): Iker Casillas, Sergio Ramos, Carles Puyol, Xavi
-- Hernández, Andrés Iniesta, David Villa. Match 600 (two days ago) has no game plan at all. Match 601 (a day ago) has a
-- line-up: Casillas starts, Ramos is on the bench.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.s844id(n),'synthetic-'||n||'@started844.invalid',now() FROM unnest(ARRAY[1,10,11,20,21,22,23,24,25,30,31,32,33,34,35]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.s844id(1),'club','Raúl González'),(pg_temp.s844id(10),'coach','Vicente del Bosque'),(pg_temp.s844id(11),'coach','Luis Aragonés'),
 (pg_temp.s844id(20),'player','Iker Casillas'),(pg_temp.s844id(21),'player','Sergio Ramos'),(pg_temp.s844id(22),'player','Carles Puyol'),
 (pg_temp.s844id(23),'player','Xavi Hernández'),(pg_temp.s844id(24),'player','Andrés Iniesta'),(pg_temp.s844id(25),'player','David Villa'),
 (pg_temp.s844id(30),'parent','Joan Capdevila'),(pg_temp.s844id(31),'parent','Gerard Piqué'),(pg_temp.s844id(32),'parent','Xabi Alonso'),
 (pg_temp.s844id(33),'parent','Sergio Busquets'),(pg_temp.s844id(34),'parent','Cesc Fàbregas'),(pg_temp.s844id(35),'parent','Pedro Rodríguez');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES(pg_temp.s844id(100),pg_temp.s844id(1),'Started Academy','S844N1');
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.s844id(100),'games'),(pg_temp.s844id(100),'badges') ON CONFLICT DO NOTHING;
INSERT INTO public.coach_details(user_id,organization_id) VALUES(pg_temp.s844id(10),pg_temp.s844id(100)),(pg_temp.s844id(11),pg_temp.s844id(100));
INSERT INTO public.player_details(user_id,date_of_birth) SELECT pg_temp.s844id(n), current_date - interval '14 years' FROM unnest(ARRAY[20,21,22,23,24,25]) n;
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) SELECT pg_temp.s844id(c), pg_temp.s844id(c + 10) FROM unnest(ARRAY[20,21,22,23,24,25]) c;
INSERT INTO public.squad_players(id,coach_user_id,player_name,linked_player_id,age_group,position,created_at) VALUES
 (pg_temp.s844id(40),pg_temp.s844id(10),'Iker Casillas',pg_temp.s844id(20),'U14','Goalkeeper',now() - interval '30 days'),
 (pg_temp.s844id(41),pg_temp.s844id(10),'Sergio Ramos',pg_temp.s844id(21),'U14','Defender',now() - interval '30 days'),
 (pg_temp.s844id(42),pg_temp.s844id(10),'Carles Puyol',pg_temp.s844id(22),'U14','Defender',now() - interval '30 days'),
 (pg_temp.s844id(43),pg_temp.s844id(10),'Xavi Hernández',pg_temp.s844id(23),'U14','Midfielder',now() - interval '30 days'),
 (pg_temp.s844id(44),pg_temp.s844id(10),'Andrés Iniesta',pg_temp.s844id(24),'U14','Midfielder',now() - interval '30 days'),
 (pg_temp.s844id(45),pg_temp.s844id(10),'David Villa',pg_temp.s844id(25),'U14','Attacker',now() - interval '30 days');
INSERT INTO public.coach_calendar_events(id,coach_user_id,title,event_type,opponent,home_away,starts_at,start_time,published,squad,competition) VALUES
 (pg_temp.s844id(600),pg_temp.s844id(10),'vs Netherlands','match','Netherlands','home',now() - interval '2 days','19:00',true,'U14','friendly'),
 (pg_temp.s844id(601),pg_temp.s844id(10),'vs Germany','match','Germany','away',now() - interval '1 day','19:00',true,'U14','league');
-- Match 601's plan as it locked at kick-off (written as the operator: the app can't touch it after kick-off).
INSERT INTO public.game_plans(event_id,strength,scouting,goals,formation,format) VALUES(pg_temp.s844id(601),'similar','','[]','2-2',5);
INSERT INTO public.game_plan_players(event_id,squad_player_id,role,slot,job,note,context,expectation) VALUES
 (pg_temp.s844id(601),pg_temp.s844id(40),'starter',1,'','','{}','usual'),
 (pg_temp.s844id(601),pg_temp.s844id(41),'bench',NULL,'','','{}','usual');
SET LOCAL ROLE authenticated;
SELECT pg_temp.s844actor(g), public.record_parental_consent(pg_temp.s844id(c),'parent','{"coaching_records":true}'::jsonb,
  'synthetic-v1','Synthetic disposable consent.') FROM (VALUES (30,20),(31,21),(32,22),(33,23),(34,24),(35,25)) AS consent(g,c);

-- ── 1. The match's size ────────────────────────────────────────────────────
SELECT pg_temp.s844actor(10);
SELECT pg_temp.s844check(pg_temp.s844refused(pg_temp.s844save(600, pg_temp.s844five(1), 6),'P0001','A match is 5, 7, 9 or 11 a side'),
  '1 a match is 5, 7, 9 or 11 a side');
SELECT pg_temp.s844check(pg_temp.s844refused(pg_temp.s844save(600, pg_temp.s844five(6), 5),'P0001','Too many starters: the match is 5 a side'),
  '1 six starters don''t fit a 5-a-side match');
SELECT pg_temp.s844check(pg_temp.s844runs(pg_temp.s844save(600, pg_temp.s844five(5), 5)),
  '1 five do');
SELECT pg_temp.s844check((SELECT size FROM public.game_evaluations WHERE event_id = pg_temp.s844id(600)) = 5,
  '1 the evaluation keeps the size');
SELECT pg_temp.s844check(pg_temp.s844refused(pg_temp.s844save(600, pg_temp.s844five(6)),'P0001'),
  '1 a save that doesn''t say the size keeps the one saved');
SELECT pg_temp.s844check(pg_temp.s844runs(pg_temp.s844save(600, pg_temp.s844five(6), 7)),
  '1 at 7 a side, six can start');
SELECT pg_temp.s844check((SELECT size FROM public.game_evaluations WHERE event_id = pg_temp.s844id(600)) = 7,
  '1 and the new size is kept');

-- ── 2. Who started, with no line-up ────────────────────────────────────────
SELECT pg_temp.s844check(pg_temp.s844runs(pg_temp.s844save(600, jsonb_build_array(
    pg_temp.s844p(40,true,true,'Goalkeeper'), pg_temp.s844p(41,true,true,'Defender'), pg_temp.s844p(42,true,true,'Defender'),
    pg_temp.s844p(43,true,false), pg_temp.s844p(44,false,true), pg_temp.s844p(45,true,true,'Attacker')), 5)),
  '2 the coach marks who started and who came on');
SELECT pg_temp.s844check(pg_temp.s844started(600) = '40,41,42,45',
  '2 the draft keeps who started; who came on, and who didn''t play, didn''t start');

-- ── 3. A match with a line-up is unchanged ─────────────────────────────────
SELECT pg_temp.s844check(pg_temp.s844runs(pg_temp.s844save(601, jsonb_build_array(
    pg_temp.s844p(40,true,true,'Goalkeeper'), pg_temp.s844p(41,true,true,'Defender')))),
  '3 the coach saves a match with a line-up');
SELECT pg_temp.s844check(pg_temp.s844started(601) = '',
  '3 its starters are the line-up''s: nobody else is marked as started');

-- ── 4. Published, a started player counts as a start ───────────────────────
SELECT pg_temp.s844check(pg_temp.s844runs(format('SELECT public.publish_game_evaluation(%L::uuid)', pg_temp.s844id(600)))
  AND pg_temp.s844runs(format('SELECT public.publish_game_evaluation(%L::uuid)', pg_temp.s844id(601))),
  '4 the coach publishes both');
SELECT pg_temp.s844actor(21);
SELECT pg_temp.s844check((SELECT string_agg(m.opponent || ' ' || m.started, ', ' ORDER BY m.opponent) FROM public.matches_for_player() m)
    = 'Germany false, Netherlands true',
  '4 Ramos started the match with no plan, and came on in the one with a line-up');
SELECT pg_temp.s844check((public.my_badge_counts()->>'starts')::integer = 1,
  '4 his badges count the start');
SELECT pg_temp.s844actor(23);
SELECT pg_temp.s844check((SELECT bool_or(m.started) FROM public.matches_for_player() m WHERE m.played) IS FALSE,
  '4 Xavi came on: no start');
SELECT pg_temp.s844actor(30);
SELECT pg_temp.s844check((SELECT string_agg(right(r.event_id::text, 3) || ' ' || r.started, ', ' ORDER BY r.event_id)
    FROM public.game_review_for_family r WHERE r.squad_player_id = pg_temp.s844id(40)) = '600 true, 601 true',
  '4 Casillas''s guardian reads both starts: the line-up''s and the coach''s mark');
SELECT pg_temp.s844actor(33);
SELECT pg_temp.s844check((SELECT bool_or(r.started) FROM public.game_review_for_family r WHERE r.squad_player_id = pg_temp.s844id(43)) IS FALSE,
  '4 Xavi''s guardian reads no start');
SELECT pg_temp.s844check(NOT EXISTS (SELECT 1 FROM public.game_review_for_family r WHERE r.squad_player_id = pg_temp.s844id(40)),
  '4 and nothing about another child');

DO $$ DECLARE failures text; total integer;
BEGIN
 SELECT count(*) INTO total FROM pg_temp.s844_results;
 IF total <> 18 THEN RAISE EXCEPTION 'Games started: % checks ran; expected 18', total; END IF;
 SELECT string_agg(label, E'\n') INTO failures FROM pg_temp.s844_results WHERE NOT ok;
 IF failures IS NOT NULL THEN RAISE EXCEPTION 'Games started checks failed:%', E'\n' || failures; END IF;
 RAISE NOTICE 'Games started: % of % passed', total, total;
END $$;
ROLLBACK;
