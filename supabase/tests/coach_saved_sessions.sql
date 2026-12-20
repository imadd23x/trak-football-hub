-- @trak-suite mode=--saved-sessions in-all=true
-- TRAK-932 (DB17): saved sessions. A coach adds, reads, changes and deletes only their own; nobody else sees them.
-- Adding or changing one needs the academy's Training switch; reading and deleting don't. Names are 1 to 80
-- characters; parts are a list of 1 to 12, at most 64 kB.
-- Test people are named after footballers. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing saved-sessions fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.t932id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('93200000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE t932_results(label text, ok boolean);
GRANT SELECT, INSERT ON t932_results TO authenticated, anon, service_role;
CREATE FUNCTION pg_temp.t932actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.t932id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.t932check(ok boolean, label text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.t932_results VALUES(label, ok IS TRUE)
$$;
-- True when the statement fails with exactly this SQLSTATE.
CREATE FUNCTION pg_temp.t932refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
-- How many rows a statement changed (0 when a rule hid them).
CREATE FUNCTION pg_temp.t932changed(statement text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
 EXECUTE statement; GET DIAGNOSTICS n = ROW_COUNT; RETURN n;
END $$;
-- n parts, as the builder sends them to save_training_plan.
CREATE FUNCTION pg_temp.t932parts(n integer) RETURNS jsonb LANGUAGE sql AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('part','Rondo','name','Rondo '||i,'minutes',10,'source','own')),'[]'::jsonb)
 FROM generate_series(1,n) i
$$;
-- Saving a session, as a statement so t932refused and t932changed can run it.
CREATE FUNCTION pg_temp.t932save(name text, practices jsonb) RETURNS text LANGUAGE sql AS $$
 SELECT format('INSERT INTO public.coach_saved_sessions(id,name,practices) VALUES(gen_random_uuid(),%L,%L::jsonb)', name, practices)
$$;
CREATE FUNCTION pg_temp.t932count() RETURNS integer LANGUAGE sql AS $$
 SELECT count(*)::integer FROM public.coach_saved_sessions
$$;

-- ── Fixtures ───────────────────────────────────────────────────────────────
-- Academy 100 has Training: Jürgen Klopp (10) and Pep Guardiola (11) coach there. Thierry Henry (20) is a player.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.t932id(n),'synthetic-'||n||'@saved932.invalid',now() FROM unnest(ARRAY[1,10,11,20]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.t932id(1),'club','Arsène Wenger'),(pg_temp.t932id(10),'coach','Jürgen Klopp'),
 (pg_temp.t932id(11),'coach','Pep Guardiola'),(pg_temp.t932id(20),'player','Thierry Henry');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES
 (pg_temp.t932id(100),pg_temp.t932id(1),'Saved Sessions Academy','T932N1');
DELETE FROM public.academy_features WHERE organization_id=pg_temp.t932id(100) AND feature='training';
INSERT INTO public.coach_details(user_id,organization_id) VALUES
 (pg_temp.t932id(10),pg_temp.t932id(100)),(pg_temp.t932id(11),pg_temp.t932id(100));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES(pg_temp.t932id(20),'2000-01-01');
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.t932id(100),'training');
INSERT INTO public.coach_saved_sessions(id,coach_user_id,name,practices) VALUES
 (pg_temp.t932id(500),pg_temp.t932id(10),'Pressing week',pg_temp.t932parts(4));

SET LOCAL ROLE authenticated;

-- ── 1. A coach adds, reads, changes and deletes their own ──────────────────
SELECT pg_temp.t932actor(10);
SELECT pg_temp.t932check(pg_temp.t932changed(pg_temp.t932save('Finishing',pg_temp.t932parts(3)))=1,'1 a coach saves a session');
SELECT pg_temp.t932check((SELECT coach_user_id FROM public.coach_saved_sessions WHERE name='Finishing')=pg_temp.t932id(10),
  '1 it is theirs without saying so');
SELECT pg_temp.t932check(pg_temp.t932count()=2,'1 they read both of theirs');
SELECT pg_temp.t932check(pg_temp.t932changed(format('UPDATE public.coach_saved_sessions SET name=%L, practices=%L::jsonb WHERE id=%L',
  'Pressing week 2',pg_temp.t932parts(5),pg_temp.t932id(500)))=1,'1 they change one');
SELECT pg_temp.t932check((SELECT name='Pressing week 2' AND jsonb_array_length(practices)=5 FROM public.coach_saved_sessions
  WHERE id=pg_temp.t932id(500)),'1 and it keeps the change');
SELECT pg_temp.t932check(pg_temp.t932changed('DELETE FROM public.coach_saved_sessions WHERE name=''Finishing''')=1,'1 they delete one');
SELECT pg_temp.t932check(pg_temp.t932refused(format('INSERT INTO public.coach_saved_sessions(coach_user_id,name,practices) VALUES(%L,%L,%L::jsonb)',
  pg_temp.t932id(11),'For Pep',pg_temp.t932parts(1)),'42501'),'1 they can''t save one for another coach');
SELECT pg_temp.t932check(pg_temp.t932refused(format('UPDATE public.coach_saved_sessions SET coach_user_id=%L WHERE id=%L',
  pg_temp.t932id(11),pg_temp.t932id(500)),'42501'),'1 or hand one to another coach');

-- ── 2. Nobody else sees or touches it ───────────────────────────────────────
SELECT pg_temp.t932actor(11);
SELECT pg_temp.t932check(pg_temp.t932count()=0,'2 another coach can''t read it');
SELECT pg_temp.t932check(pg_temp.t932changed(format('UPDATE public.coach_saved_sessions SET name=%L WHERE id=%L',
  'Mine now',pg_temp.t932id(500)))=0,'2 or change it');
SELECT pg_temp.t932check(pg_temp.t932changed(format('DELETE FROM public.coach_saved_sessions WHERE id=%L',pg_temp.t932id(500)))=0,
  '2 or delete it');
SELECT pg_temp.t932actor(20);
SELECT pg_temp.t932check(pg_temp.t932count()=0,'2 a player can''t read it');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('Henry''s',pg_temp.t932parts(1)),'42501'),'2 or save one');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.t932check(pg_temp.t932refused('SELECT count(*) FROM public.coach_saved_sessions','42501'),'2 signed out, nothing');
RESET ROLE;
SET LOCAL ROLE authenticated;

-- ── 3. Bad values are refused ────────────────────────────────────────────────
SELECT pg_temp.t932actor(10);
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('',pg_temp.t932parts(1)),'23514'),'3 a name of 0 characters');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('   ',pg_temp.t932parts(1)),'23514'),'3 a name of only spaces');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save(repeat('x',81),pg_temp.t932parts(1)),'23514'),'3 a name of 81 characters');
SELECT pg_temp.t932check(pg_temp.t932changed(pg_temp.t932save(repeat('x',80),pg_temp.t932parts(1)))=1,'3 a name of 80 is fine');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('Empty',pg_temp.t932parts(0)),'23514'),'3 0 parts');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('Long',pg_temp.t932parts(13)),'23514'),'3 13 parts');
SELECT pg_temp.t932check(pg_temp.t932changed(pg_temp.t932save('Twelve',pg_temp.t932parts(12)))=1,'3 12 parts are fine');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('Object','{"part":"Rondo"}'),'23514'),'3 parts that are an object');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('Text','"Rondo"'),'23514'),'3 parts that are text');
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('Huge',
  (SELECT jsonb_agg(jsonb_build_object('name',repeat(chr(65+i),6000))) FROM generate_series(1,12) i)),'23514'),'3 parts over 64 kB');
SELECT pg_temp.t932check(pg_temp.t932refused(format('UPDATE public.coach_saved_sessions SET practices=%L::jsonb WHERE id=%L',
  pg_temp.t932parts(13),pg_temp.t932id(500)),'23514'),'3 a change is checked too');

-- ── 4. Training switched off: no adding or changing; reading and deleting still work ──
RESET ROLE;
DELETE FROM public.academy_features WHERE organization_id=pg_temp.t932id(100) AND feature='training';
SET LOCAL ROLE authenticated;
SELECT pg_temp.t932actor(10);
SELECT pg_temp.t932check(pg_temp.t932refused(pg_temp.t932save('Off',pg_temp.t932parts(1)),'42501'),'4 switched off, no new session');
SELECT pg_temp.t932check(pg_temp.t932changed(format('UPDATE public.coach_saved_sessions SET name=%L WHERE id=%L',
  'Off',pg_temp.t932id(500)))=0,'4 or change to one');
SELECT pg_temp.t932check(pg_temp.t932count()=3,'4 but the coach still reads theirs');
SELECT pg_temp.t932check(pg_temp.t932changed(format('DELETE FROM public.coach_saved_sessions WHERE id=%L',pg_temp.t932id(500)))=1,
  '4 and can delete one');
RESET ROLE;

-- ── 5. Sessions go with their coach ─────────────────────────────────────────
DELETE FROM auth.users WHERE id=pg_temp.t932id(10);
SELECT pg_temp.t932check(NOT EXISTS(SELECT 1 FROM public.coach_saved_sessions),'5 deleting a coach deletes their sessions');

DO $$ DECLARE failures text; total integer;
BEGIN
 SELECT count(*) INTO total FROM pg_temp.t932_results;
 IF total <> 30 THEN RAISE EXCEPTION 'Saved sessions: % checks ran; expected 30', total; END IF;
 SELECT string_agg(label, E'\n') INTO failures FROM pg_temp.t932_results WHERE NOT ok;
 IF failures IS NOT NULL THEN RAISE EXCEPTION 'Saved sessions checks failed:%', E'\n' || failures; END IF;
 RAISE NOTICE 'Saved sessions: % of % passed', total, total;
END $$;
ROLLBACK;
