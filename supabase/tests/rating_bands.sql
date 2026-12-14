-- @trak-suite mode=--rating-bands in-all=true
-- TRAK-812 (IDP 2/27, index TRAK-810): the four rating bands. Report day and Assess save four ratings (work_rate and
-- coachability empty) or, for U12 and under, four stages from 0 to 2; the overall is the average of the filled areas,
-- none for stages; six-area assessments read as before; the report counts every assessment. Test people are named
-- after footballers. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing rating-band fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.rb(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98120000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE rb_results(label text, ok boolean);
GRANT SELECT, INSERT ON rb_results TO authenticated, anon, service_role;
CREATE FUNCTION pg_temp.rb_as(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.rb(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.rb_check(ok boolean, label text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.rb_results VALUES(label, ok IS TRUE)
$$;
CREATE FUNCTION pg_temp.rb_refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
CREATE FUNCTION pg_temp.rb_today() RETURNS date LANGUAGE sql STABLE AS $$ SELECT (now() AT TIME ZONE 'Asia/Dubai')::date $$;
CREATE FUNCTION pg_temp.rb_publish(players jsonb) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT format('SELECT public.publish_evaluation(%L, %L, %L::jsonb)', pg_temp.rb(50), pg_temp.rb_today(), players)
$$;
CREATE TEMP TABLE rb_saved(id uuid);
GRANT SELECT, INSERT ON rb_saved TO authenticated;

-- ── Fixtures ───────────────────────────────────────────────────────────────
-- Jurgen Klopp coaches the U16s at Rating Academy, with a shared season plan (50). His players are adults: Mohamed
-- Salah (40), Virgil van Dijk (41), Alisson Becker (42), Andrew Robertson (43).
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.rb(n),'synthetic-'||n||'@ratingbands812.invalid',now() FROM unnest(ARRAY[1,10,20,21,22,23]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.rb(1),'club','Michael Edwards'),(pg_temp.rb(10),'coach','Jurgen Klopp'),
 (pg_temp.rb(20),'player','Mohamed Salah'),(pg_temp.rb(21),'player','Virgil van Dijk'),
 (pg_temp.rb(22),'player','Alisson Becker'),(pg_temp.rb(23),'player','Andrew Robertson');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES (pg_temp.rb(100),pg_temp.rb(1),'Rating Academy','R812N1');
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.rb(10),pg_temp.rb(100));
INSERT INTO public.player_details(user_id,date_of_birth)
 SELECT pg_temp.rb(n), current_date - interval '25 years' FROM unnest(ARRAY[20,21,22,23]) n;
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id,position) VALUES
 (pg_temp.rb(40),pg_temp.rb(10),'Mohamed Salah','U16',pg_temp.rb(20),'Attacker'),
 (pg_temp.rb(41),pg_temp.rb(10),'Virgil van Dijk','U16',pg_temp.rb(21),'Defender'),
 (pg_temp.rb(42),pg_temp.rb(10),'Alisson Becker','U16',pg_temp.rb(22),'Goalkeeper'),
 (pg_temp.rb(43),pg_temp.rb(10),'Andrew Robertson','U16',pg_temp.rb(23),'Defender');
INSERT INTO public.academy_features(organization_id,feature) VALUES (pg_temp.rb(100),'season_plan') ON CONFLICT DO NOTHING;
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on,shared_at,last_shared_at) VALUES
 (pg_temp.rb(50),pg_temp.rb(10),'U16',pg_temp.rb_today() - 60,pg_temp.rb_today() + 200,now() - interval '30 days',now() - interval '30 days');

-- 1. What report day refuses. Nothing is written by any of it.
SET LOCAL ROLE authenticated;
SELECT pg_temp.rb_as(10);
SELECT pg_temp.rb_check(pg_temp.rb_refused(pg_temp.rb_publish(jsonb_build_array(jsonb_build_object('squad_player_id',pg_temp.rb(41),
  'scale','stages','technical',3,'tactical',1,'physical',1,'attitude',1))),'22023'),'1 a stage above 2 is refused');
SELECT pg_temp.rb_check(pg_temp.rb_refused(pg_temp.rb_publish(jsonb_build_array(jsonb_build_object('squad_player_id',pg_temp.rb(40),
  'technical',7,'tactical',6,'physical',8,'attitude',7,'work_rate',6))),'22023'),'1 work_rate without coachability is refused');
SELECT pg_temp.rb_check(pg_temp.rb_refused(pg_temp.rb_publish(jsonb_build_array(jsonb_build_object('squad_player_id',pg_temp.rb(40),
  'technical',7,'tactical',6,'physical',8))),'22023'),'1 a missing rating band is refused');
SELECT pg_temp.rb_check(pg_temp.rb_refused(pg_temp.rb_publish(jsonb_build_array(jsonb_build_object('squad_player_id',pg_temp.rb(40),
  'scale','stars','technical',7,'tactical',6,'physical',8,'attitude',7))),'22023'),'1 an unknown scale is refused');
SELECT pg_temp.rb_check(pg_temp.rb_refused(pg_temp.rb_publish(jsonb_build_array(jsonb_build_object('squad_player_id',pg_temp.rb(41),
  'scale','stages','technical',1,'tactical',1,'physical',1,'attitude',1,'work_rate',1,'coachability',1))),'22023'),'1 stages never take six');
RESET ROLE;
SELECT pg_temp.rb_check((SELECT count(*) FROM public.coach_assessments WHERE coach_user_id = pg_temp.rb(10)) = 0,'1 nothing was written');

-- 2. Report day sends four rating bands, four stages and six areas together, as the app does (with the reports).
SET LOCAL ROLE authenticated;
SELECT pg_temp.rb_as(10);
SELECT public.publish_evaluation_with_objectives(pg_temp.rb(50), pg_temp.rb_today(), jsonb_build_array(
  jsonb_build_object('squad_player_id',pg_temp.rb(40),'technical',8,'tactical',7,'physical',9,'attitude',7),
  jsonb_build_object('squad_player_id',pg_temp.rb(41),'scale','stages','technical',2,'tactical',1,'physical',2,'attitude',0),
  jsonb_build_object('squad_player_id',pg_temp.rb(42),'work_rate',6,'tactical',7,'attitude',6,'technical',8,'physical',5,'coachability',6)), '[]'::jsonb);
RESET ROLE;
SELECT pg_temp.rb_check((SELECT scale = 'bands' AND work_rate IS NULL AND coachability IS NULL AND coach_rating = 7.8
  FROM public.coach_assessments WHERE squad_player_id = pg_temp.rb(40)),'2 four rating bands: the overall is the average of four');
SELECT pg_temp.rb_check((SELECT scale = 'stages' AND technical = 2 AND attitude = 0 AND work_rate IS NULL AND coach_rating IS NULL
  FROM public.coach_assessments WHERE squad_player_id = pg_temp.rb(41)),'2 stages keep 0 to 2 and have no overall');
SELECT pg_temp.rb_check((SELECT scale = 'bands' AND coach_rating = 6.3
  FROM public.coach_assessments WHERE squad_player_id = pg_temp.rb(42)),'2 six areas: the overall is the average of six, as before');

-- 3. The table holds the shape whoever writes.
SELECT pg_temp.rb_check(pg_temp.rb_refused(format('INSERT INTO public.coach_assessments(coach_user_id,squad_player_id,scale,technical,tactical,physical,attitude,work_rate,coachability) VALUES(%L,%L,''stages'',5,1,1,1,NULL,NULL)',
  pg_temp.rb(10),pg_temp.rb(43)),'23514'),'3 a stage above 2 never lands');
SELECT pg_temp.rb_check(pg_temp.rb_refused(format('INSERT INTO public.coach_assessments(coach_user_id,squad_player_id,technical,tactical,physical,attitude,work_rate,coachability) VALUES(%L,%L,5,5,5,5,5,NULL)',
  pg_temp.rb(10),pg_temp.rb(43)),'23514'),'3 work_rate and coachability are empty together or not at all');

-- 4. Assess saves four rating bands and stages, as the coach.
SET LOCAL ROLE authenticated;
SELECT pg_temp.rb_as(10);
INSERT INTO pg_temp.rb_saved SELECT public.save_assessment_with_objectives(NULL, jsonb_build_object('squad_player_id',pg_temp.rb(43),
  'technical',6,'tactical',5,'physical',7,'attitude',6,'work_rate',NULL,'coachability',NULL), NULL, NULL);
SELECT public.save_assessment_with_objectives((SELECT id FROM pg_temp.rb_saved), jsonb_build_object('squad_player_id',pg_temp.rb(43),
  'scale','stages','technical',1,'tactical',1,'physical',2,'attitude',1,'work_rate',NULL,'coachability',NULL), NULL, NULL);
RESET ROLE;
SELECT pg_temp.rb_check((SELECT scale = 'stages' AND physical = 2 AND coach_rating IS NULL FROM public.coach_assessments
  WHERE id = (SELECT id FROM pg_temp.rb_saved)),'4 Assess saves four, and an edit can switch to stages');

-- 5. The report counts four-area and stage assessments and names the scale.
SELECT pg_temp.rb_check((SELECT jsonb_array_length(r -> 'assessments') = 1 AND r #>> '{assessments,0,scale}' = 'bands'
  AND r #> '{assessments,0,work_rate}' = 'null'::jsonb
  FROM (SELECT trak_private.player_report(pg_temp.rb(40), pg_temp.rb_today(), NULL) r) x),'5 the report includes a four-area assessment');
SELECT pg_temp.rb_check((SELECT r #>> '{assessments,0,scale}' = 'stages'
  FROM (SELECT trak_private.player_report(pg_temp.rb(41), pg_temp.rb_today(), NULL) r) x),'5 a stage assessment says stages');
SELECT pg_temp.rb_check((SELECT (report #>> '{assessments,0,scale}') = 'bands' FROM public.report_for_player
  WHERE squad_player_id = pg_temp.rb(40)),'5 the sent report for the four-area player holds it');

DO $$ DECLARE failures text; total integer;
BEGIN
 SELECT count(*) INTO total FROM pg_temp.rb_results;
 IF total <> 15 THEN RAISE EXCEPTION 'Rating bands: % checks ran; expected 15', total; END IF;
 SELECT string_agg(label, E'\n') INTO failures FROM pg_temp.rb_results WHERE NOT ok;
 IF failures IS NOT NULL THEN RAISE EXCEPTION 'Rating bands checks failed:%', E'\n' || failures; END IF;
 RAISE NOTICE 'Rating bands: % of % passed', total, total;
END $$;
ROLLBACK;
