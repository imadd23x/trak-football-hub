-- @trak-suite mode=--games-lines in-all=true
-- TRAK-828 (IDP 18/27, index TRAK-810): where each player played a match. A starter's line is the line-up's (the
-- front line stored as Attacker), whoever started in a no-show's place takes the no-show's, and the coach says where the
-- bench came on and who moved. Publishing counts one match for each line a player played; only the player's coach
-- reads the count. Test people are named after footballers. Synthetic fixtures; rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing games-lines fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.s828id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98280000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE s828_results(label text, ok boolean);
GRANT SELECT, INSERT ON s828_results TO authenticated, anon, service_role;
CREATE FUNCTION pg_temp.s828actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.s828id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.s828check(ok boolean, label text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.s828_results VALUES(label, ok IS TRUE)
$$;
-- True when the statement fails with exactly this SQLSTATE.
CREATE FUNCTION pg_temp.s828refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
-- True when the statement runs; the harness prints why when it doesn't.
CREATE FUNCTION pg_temp.s828runs(statement text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 EXECUTE statement; RETURN true;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 's828runs: % (%)', SQLERRM, SQLSTATE; RETURN false;
END $$;
-- One player as the app sends them: played, who they started in place of, their line and where they moved.
CREATE FUNCTION pg_temp.s828p(n integer, played boolean, started_for integer DEFAULT NULL, line text DEFAULT NULL,
  moved text[] DEFAULT NULL) RETURNS jsonb LANGUAGE sql AS $$
 SELECT jsonb_build_object('id', pg_temp.s828id(n), 'played', played,
   'started_for', CASE WHEN started_for IS NOT NULL THEN pg_temp.s828id(started_for) END, 'line', line, 'moved_to', to_jsonb(moved))
   || CASE WHEN played THEN '{"against_expectation":"met"}'::jsonb ELSE '{}'::jsonb END
$$;
-- What coach_player_lines() says for a player, as 'Line n' in the profile's order.
CREATE FUNCTION pg_temp.s828lines(n integer) RETURNS text LANGUAGE sql AS $$
 SELECT COALESCE(string_agg(l.line || ' ' || l.matches, ', ' ORDER BY array_position(ARRAY['Goalkeeper','Defender','Midfielder','Attacker'], l.line)), '')
 FROM public.coach_player_lines(pg_temp.s828id(n)) l
$$;
-- The line and moves the draft keeps for a player of match 500.
CREATE FUNCTION pg_temp.s828kept(n integer) RETURNS text LANGUAGE sql AS $$
 SELECT COALESCE(p.line, '-') || ' ' || p.moved_to::text FROM public.game_evaluation_players p
 WHERE p.event_id = pg_temp.s828id(500) AND p.squad_player_id = pg_temp.s828id(n)
$$;
-- A 0–0 draft of match 500 with these players, as a statement to run.
CREATE FUNCTION pg_temp.s828save(players jsonb) RETURNS text LANGUAGE sql AS $$
 SELECT format('SELECT public.save_game_evaluation(%L::uuid, 0, 0, %L::jsonb, %L, %L::text[], %L::jsonb)',
   pg_temp.s828id(500), '[]', '', '{}', players)
$$;

-- ── Fixtures ───────────────────────────────────────────────────────────────
-- Otto Rehhagel (10) coaches the U16; Fernando Santos (11) coaches in the same academy. In match 500 (two days ago,
-- 4-4-2) Antonios Nikopolidis (40) starts in goal (slot 1), Angelos Basinas (41) in midfield (slot 6) and Angelos
-- Charisteas (45) up front (slot 10); Giorgos Karagounis (42, an attacker by profile), Kostas Katsouranis (43) and
-- Theodoros Zagorakis (44) are on the bench. Each has a guardian who consented. Nikopolidis didn't show; Zagorakis
-- started in his place.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.s828id(n),'synthetic-'||n||'@lines828.invalid',now() FROM unnest(ARRAY[1,10,11,20,21,22,23,24,25,30,31,32,33,34,35]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.s828id(1),'club','Vassilis Tsiartas'),(pg_temp.s828id(10),'coach','Otto Rehhagel'),(pg_temp.s828id(11),'coach','Fernando Santos'),
 (pg_temp.s828id(20),'player','Antonios Nikopolidis'),(pg_temp.s828id(21),'player','Angelos Basinas'),
 (pg_temp.s828id(22),'player','Giorgos Karagounis'),(pg_temp.s828id(23),'player','Kostas Katsouranis'),
 (pg_temp.s828id(24),'player','Theodoros Zagorakis'),(pg_temp.s828id(25),'player','Angelos Charisteas'),
 (pg_temp.s828id(30),'parent','Traianos Dellas'),(pg_temp.s828id(31),'parent','Michalis Kapsis'),
 (pg_temp.s828id(32),'parent','Giourkas Seitaridis'),(pg_temp.s828id(33),'parent','Stelios Giannakopoulos'),
 (pg_temp.s828id(34),'parent','Takis Fyssas'),(pg_temp.s828id(35),'parent','Zisis Vryzas');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES(pg_temp.s828id(100),pg_temp.s828id(1),'Lines Played Academy','L828N1');
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.s828id(100),'games') ON CONFLICT DO NOTHING;
INSERT INTO public.coach_details(user_id,organization_id) VALUES(pg_temp.s828id(10),pg_temp.s828id(100)),(pg_temp.s828id(11),pg_temp.s828id(100));
INSERT INTO public.player_details(user_id,date_of_birth) SELECT pg_temp.s828id(n), current_date - interval '14 years' FROM unnest(ARRAY[20,21,22,23,24,25]) n;
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) SELECT pg_temp.s828id(c), pg_temp.s828id(c + 10) FROM unnest(ARRAY[20,21,22,23,24,25]) c;
INSERT INTO public.squad_players(id,coach_user_id,player_name,linked_player_id,age_group,position) VALUES
 (pg_temp.s828id(40),pg_temp.s828id(10),'Antonios Nikopolidis',pg_temp.s828id(20),'U16','Goalkeeper'),
 (pg_temp.s828id(41),pg_temp.s828id(10),'Angelos Basinas',pg_temp.s828id(21),'U16','Midfielder'),
 (pg_temp.s828id(42),pg_temp.s828id(10),'Giorgos Karagounis',pg_temp.s828id(22),'U16','Attacker'),
 (pg_temp.s828id(43),pg_temp.s828id(10),'Kostas Katsouranis',pg_temp.s828id(23),'U16','Midfielder'),
 (pg_temp.s828id(44),pg_temp.s828id(10),'Theodoros Zagorakis',pg_temp.s828id(24),'U16','Midfielder'),
 (pg_temp.s828id(45),pg_temp.s828id(10),'Angelos Charisteas',pg_temp.s828id(25),'U16','Attacker');
INSERT INTO public.coach_calendar_events(id,coach_user_id,title,event_type,opponent,home_away,starts_at,start_time,published,squad,competition) VALUES
 (pg_temp.s828id(500),pg_temp.s828id(10),'vs Portugal','match','Portugal','away',now() - interval '2 days','19:00',true,'U16','league');
-- The plan as it locked at kick-off (written as the operator: the app can't touch it after kick-off).
INSERT INTO public.game_plans(event_id,strength,scouting,goals,formation) VALUES(pg_temp.s828id(500),'similar','','[]','4-4-2');
INSERT INTO public.game_plan_players(event_id,squad_player_id,role,slot,job,note,context,expectation) VALUES
 (pg_temp.s828id(500),pg_temp.s828id(40),'starter',1,'','','{}','usual'),
 (pg_temp.s828id(500),pg_temp.s828id(41),'starter',6,'','','{}','usual'),
 (pg_temp.s828id(500),pg_temp.s828id(45),'starter',10,'','','{}','usual'),
 (pg_temp.s828id(500),pg_temp.s828id(42),'bench',NULL,'','','{}','usual'),
 (pg_temp.s828id(500),pg_temp.s828id(43),'bench',NULL,'','','{}','usual'),
 (pg_temp.s828id(500),pg_temp.s828id(44),'bench',NULL,'','','{}','usual');
SET LOCAL ROLE authenticated;
SELECT pg_temp.s828actor(g), public.record_parental_consent(pg_temp.s828id(c),'parent','{"coaching_records":true}'::jsonb,
  'synthetic-v1','Synthetic disposable consent.') FROM (VALUES (30,20),(31,21),(32,22),(33,23),(34,24),(35,25)) AS consent(g,c);

-- ── 1. What a line can be ─────────────────────────────────────────────────
SELECT pg_temp.s828actor(10);
SELECT pg_temp.s828check(pg_temp.s828refused(pg_temp.s828save(jsonb_build_array(pg_temp.s828p(42,true,NULL,'Striker'))),'22023'),
  '1 a line is one of the profile''s four');
SELECT pg_temp.s828check(pg_temp.s828refused(pg_temp.s828save(jsonb_build_array(pg_temp.s828p(42,true,NULL,'Midfielder',ARRAY['Winger']))),'22023'),
  '1 so is a move');
SELECT pg_temp.s828check(pg_temp.s828refused(pg_temp.s828save(jsonb_build_array(pg_temp.s828p(42,true,NULL,NULL,ARRAY['Attacker']))),'P0001'),
  '1 a bench player moves from the line they came on at');

-- ── 2. The draft keeps the lines ───────────────────────────────────────────
SELECT pg_temp.s828check(pg_temp.s828runs(pg_temp.s828save(jsonb_build_array(
    pg_temp.s828p(40,false), pg_temp.s828p(44,true,40,'Defender'), pg_temp.s828p(41,true,NULL,'Attacker',ARRAY['Defender']),
    pg_temp.s828p(45,true), pg_temp.s828p(42,true,NULL,'Midfielder',ARRAY['Attacker','Midfielder','Attacker']),
    pg_temp.s828p(43,false,NULL,'Defender')))),
  '2 the coach saves who played where');
SELECT pg_temp.s828check(pg_temp.s828kept(41)='Midfielder {Defender}' AND pg_temp.s828kept(45)='Attacker {}',
  '2 a starter''s line is the line-up''s, not what the app sent; the front line is Attacker');
SELECT pg_temp.s828check(pg_temp.s828kept(44)='Goalkeeper {}',
  '2 who started in a no-show''s place takes the no-show''s line');
SELECT pg_temp.s828check(pg_temp.s828kept(42)='Midfielder {Attacker}',
  '2 the bench''s line is the coach''s; each move once, never back to the line they came on at');
SELECT pg_temp.s828check(pg_temp.s828kept(43)='- {}' AND pg_temp.s828kept(40)='- {}',
  '2 who didn''t play has no line');
SELECT pg_temp.s828check(pg_temp.s828lines(41)='',
  '2 nothing counts before it''s published');

-- ── 3. Publishing counts a match for each line ────────────────────────────
SELECT pg_temp.s828check(pg_temp.s828runs(format('SELECT public.publish_game_evaluation(%L::uuid)', pg_temp.s828id(500))),
  '3 the coach publishes it');
SELECT pg_temp.s828check(pg_temp.s828lines(41)='Defender 1, Midfielder 1' AND pg_temp.s828lines(42)='Midfielder 1, Attacker 1'
  AND pg_temp.s828lines(44)='Goalkeeper 1' AND pg_temp.s828lines(45)='Attacker 1',
  '3 one match for each line a player played');
SELECT pg_temp.s828check(pg_temp.s828lines(40)='' AND pg_temp.s828lines(43)='',
  '3 nothing for who didn''t play');
RESET ROLE;
SELECT pg_temp.s828check((SELECT position FROM public.matches WHERE user_id=pg_temp.s828id(22) AND opponent='Portugal')='Midfielder',
  '3 Karagounis''s match record has the line he came on at, not his profile''s');
SET LOCAL ROLE authenticated;

-- ── 4. Only the player's coach reads it ────────────────────────────────────
SELECT pg_temp.s828actor(11);
SELECT pg_temp.s828check(pg_temp.s828lines(41)='', '4 another coach reads nothing');
SELECT pg_temp.s828actor(31);
SELECT pg_temp.s828check(pg_temp.s828lines(41)='', '4 a parent reads nothing');
SELECT pg_temp.s828actor(21);
SELECT pg_temp.s828check(pg_temp.s828lines(41)='', '4 the player reads nothing');

DO $$ DECLARE failures text; total integer;
BEGIN
 SELECT count(*) INTO total FROM pg_temp.s828_results;
 IF total <> 16 THEN RAISE EXCEPTION 'Games lines: % checks ran; expected 16', total; END IF;
 SELECT string_agg(label, E'\n') INTO failures FROM pg_temp.s828_results WHERE NOT ok;
 IF failures IS NOT NULL THEN RAISE EXCEPTION 'Games lines checks failed:%', E'\n' || failures; END IF;
 RAISE NOTICE 'Games lines: % of % passed', total, total;
END $$;
ROLLBACK;
