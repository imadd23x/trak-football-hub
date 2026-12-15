-- @trak-suite mode=--idp-switches in-all=true
-- TRAK-811 (IDP 1/27, index TRAK-810): the 'idp' and 'badges' switches exist and belong to one academy. Since TRAK-837
-- a new academy starts with them, and the operator can still switch them off. Test people are named after footballers. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing idp fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.ip(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98110000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE ip_results(label text, ok boolean);
GRANT SELECT, INSERT ON ip_results TO authenticated, anon, service_role;
CREATE FUNCTION pg_temp.ip_as(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.ip(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.ip_check(ok boolean, label text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.ip_results VALUES(label, ok IS TRUE)
$$;

-- Two academies: On (100) gets both switches, Off (101) none. Pep Guardiola coaches at On, Jurgen Klopp at Off.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.ip(n),'synthetic-'||n||'@idp811.invalid',now() FROM unnest(ARRAY[1,2,10,11]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.ip(1),'club','Txiki Begiristain'),(pg_temp.ip(2),'club','Michael Edwards'),
 (pg_temp.ip(10),'coach','Pep Guardiola'),(pg_temp.ip(11),'coach','Jurgen Klopp');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES
 (pg_temp.ip(100),pg_temp.ip(1),'IDP On Academy','I811N1'),
 (pg_temp.ip(101),pg_temp.ip(2),'IDP Off Academy','I811F1');
SELECT pg_temp.ip_check((SELECT count(*) FROM public.academy_features WHERE feature IN ('idp','badges')
  AND organization_id IN (pg_temp.ip(100),pg_temp.ip(101)))=4,'1 a new academy starts with idp and badges (TRAK-837)');
-- Both switched off by the operator, so the rest tests the switches from off.
DELETE FROM public.academy_features WHERE feature IN ('idp','badges') AND organization_id IN (pg_temp.ip(100),pg_temp.ip(101));
INSERT INTO public.academy_features(organization_id,feature) VALUES (pg_temp.ip(100),'idp'),(pg_temp.ip(100),'badges');
SELECT pg_temp.ip_check(true,'2 both names are allowed switches');
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.ip(10),pg_temp.ip(100)),(pg_temp.ip(11),pg_temp.ip(101));

SELECT pg_temp.ip_as(10);
SET LOCAL ROLE authenticated;
SELECT pg_temp.ip_check(public.feature_on('idp') AND public.feature_on('badges'),'3 on in the academy that switched them on');
SELECT pg_temp.ip_as(11);
SELECT pg_temp.ip_check(NOT public.feature_on('idp') AND NOT public.feature_on('badges'),'4 off in another academy');
RESET ROLE;

DO $$ DECLARE failures text; total integer;
BEGIN
 SELECT count(*) INTO total FROM pg_temp.ip_results;
 IF total <> 4 THEN RAISE EXCEPTION 'IDP switches: % checks ran; expected 4', total; END IF;
 SELECT string_agg(label, E'\n') INTO failures FROM pg_temp.ip_results WHERE NOT ok;
 IF failures IS NOT NULL THEN RAISE EXCEPTION 'IDP switches checks failed:%', E'\n' || failures; END IF;
 RAISE NOTICE 'IDP switches: % of % passed', total, total;
END $$;
ROLLBACK;
