-- @trak-suite mode=--help-contacts in-all=true
-- TRAK-1001 (DB19): who a player can call. A player reads their own academy's safeguarding contact and helpline, with
-- the local emergency numbers, and nobody changes them from the app. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing help contact fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.p1001id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('10010000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE p1001_results(label text, ok boolean);
GRANT SELECT, INSERT ON p1001_results TO authenticated, anon;
CREATE FUNCTION pg_temp.p1001actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.p1001id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.p1001check(ok boolean, label text) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.p1001_results VALUES(label, ok IS TRUE)
$$;
-- True only when the statement fails with exactly this SQLSTATE.
CREATE FUNCTION pg_temp.p1001refused(statement text, code text DEFAULT '42501') RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
-- What this person reads, as one line; 'nothing' for no row.
CREATE FUNCTION pg_temp.p1001reads(who integer) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_temp.p1001actor(who);
 RETURN coalesce((SELECT concat_ws(' | ', coalesce(contact_name,'-'), coalesce(contact_phone,'-'), coalesce(helpline_name,'-'),
   coalesce(helpline_phone,'-'), coalesce(emergency_phone,'-'), coalesce(ambulance_phone,'-')) FROM public.my_help_contacts()), 'nothing');
END $$;
CREATE FUNCTION pg_temp.p1001set(contacts jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT format('SELECT trak_private.set_academy_help_contacts(%L::jsonb)', contacts)
$$;

-- Academy A (100, Athens): Ola (20). Academy B (101, Dubai): Max (26). Academy C (102, Lisbon), nothing on file: Kim (28).
-- Academy D (103, Madrid), a helpline only: Lou (29). Parent 30 is Ola's; Finn (27) is on no roster.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.p1001id(n),'synthetic-'||n||'@help1001.invalid',now() FROM unnest(ARRAY[1,2,3,4,10,12,13,14,20,26,27,28,29,30]) n;
INSERT INTO public.profiles(user_id,role,full_name)
 SELECT pg_temp.p1001id(n), (CASE WHEN n < 10 THEN 'club' WHEN n < 20 THEN 'coach' WHEN n = 30 THEN 'parent' ELSE 'player' END)::public.user_role, 'Synthetic '||n
 FROM unnest(ARRAY[1,2,3,4,10,12,13,14,20,26,27,28,29,30]) n;
INSERT INTO public.organizations(id,admin_user_id,name,join_code,time_zone) VALUES
 (pg_temp.p1001id(100),pg_temp.p1001id(1),'Help Academy A','H1001A','Europe/Athens'),
 (pg_temp.p1001id(101),pg_temp.p1001id(2),'Help Academy B','H1001B','Asia/Dubai'),
 (pg_temp.p1001id(102),pg_temp.p1001id(3),'Help Academy C','H1001C','Europe/Lisbon'),
 (pg_temp.p1001id(103),pg_temp.p1001id(4),'Help Academy D','H1001D','Europe/Madrid');
INSERT INTO public.coach_details(user_id,organization_id) VALUES
 (pg_temp.p1001id(10),pg_temp.p1001id(100)),(pg_temp.p1001id(12),pg_temp.p1001id(101)),
 (pg_temp.p1001id(13),pg_temp.p1001id(102)),(pg_temp.p1001id(14),pg_temp.p1001id(103));
INSERT INTO public.player_details(user_id,date_of_birth)
 SELECT pg_temp.p1001id(n), current_date - interval '20 years' FROM unnest(ARRAY[20,26,27,28,29]) n;
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES (pg_temp.p1001id(20),pg_temp.p1001id(30));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id) VALUES
 (pg_temp.p1001id(40),pg_temp.p1001id(10),'Synthetic Ola','U16',pg_temp.p1001id(20)),
 (pg_temp.p1001id(46),pg_temp.p1001id(12),'Synthetic Max','U16',pg_temp.p1001id(26)),
 (pg_temp.p1001id(48),pg_temp.p1001id(13),'Synthetic Kim','U16',pg_temp.p1001id(28)),
 (pg_temp.p1001id(49),pg_temp.p1001id(14),'Synthetic Lou','U16',pg_temp.p1001id(29));

-- ── 1. The operator enters them ─────────────────────────────────────────────
SELECT pg_temp.p1001check(trak_private.set_academy_help_contacts(jsonb_build_array(
  jsonb_build_object('academy', pg_temp.p1001id(100), 'contact_name', ' Synthetic Welfare A ', 'contact_phone', '+30 000 000 0001', 'helpline_name', 'Synthetic Helpline', 'helpline_phone', '00001'),
  jsonb_build_object('academy', pg_temp.p1001id(101), 'contact_name', 'Synthetic Welfare B', 'contact_phone', '+971 00 000 0002', 'helpline_name', 'Synthetic Line B', 'helpline_phone', '00002'),
  jsonb_build_object('academy', pg_temp.p1001id(103), 'contact_name', '', 'helpline_name', 'Synthetic Line D', 'helpline_phone', '00004'))) = 3,
  '1 three academies entered');
SELECT pg_temp.p1001check(pg_temp.p1001refused(pg_temp.p1001set(jsonb_build_array(jsonb_build_object('academy', pg_temp.p1001id(102), 'contact_name', 'No phone'))), '23514'),
  '1 a name without a phone is refused');
SELECT pg_temp.p1001check(pg_temp.p1001refused(pg_temp.p1001set(jsonb_build_array(jsonb_build_object('academy', pg_temp.p1001id(102), 'helpline_phone', '00003'))), '23514'),
  '1 a phone without a name is refused');
SELECT pg_temp.p1001check((SELECT bool_and(pg_temp.p1001refused(pg_temp.p1001set(jsonb_build_array(
    jsonb_build_object('academy', pg_temp.p1001id(102), 'contact_name', 'X', 'contact_phone', phone))), '23514'))
  FROM unnest(ARRAY['call me','12','+','0000;0000','1234567890123456789012']) phone), '1 something that can''t be called is refused');
SELECT pg_temp.p1001check(pg_temp.p1001refused(pg_temp.p1001set(jsonb_build_array(jsonb_build_object('academy', pg_temp.p1001id(999), 'contact_name', 'X', 'contact_phone', '00009'))), '23503'),
  '1 an academy that isn''t there is refused');

-- ── 2. A player reads their own academy's, and only those ───────────────────
SET LOCAL ROLE authenticated;
SELECT pg_temp.p1001check(pg_temp.p1001reads(20) = 'Synthetic Welfare A | +30 000 000 0001 | Synthetic Helpline | 00001 | 112 | 112', '2 Ola reads A''s, with 112');
SELECT pg_temp.p1001check(pg_temp.p1001reads(26) = 'Synthetic Welfare B | +971 00 000 0002 | Synthetic Line B | 00002 | 999 | 998', '2 Max reads B''s, with the UAE''s 999 and 998');
SELECT pg_temp.p1001check(pg_temp.p1001reads(28) = '- | - | - | - | 112 | 112', '2 nothing on file: the emergency number alone');
SELECT pg_temp.p1001check(pg_temp.p1001reads(29) = '- | - | Synthetic Line D | 00004 | 112 | 112', '2 a helpline alone is fine, and an empty name is none');
SELECT pg_temp.p1001check((SELECT bool_and(pg_temp.p1001reads(who) = 'nothing') FROM unnest(ARRAY[27,30,10,1]) who),
  '2 a player on no roster, a parent, a coach and the academy read nothing');

-- ── 3. Nobody changes them from the app ─────────────────────────────────────
SELECT pg_temp.p1001check((SELECT bool_and(pg_temp.p1001refused(s)) FROM unnest(ARRAY[20,10,1]) who,
  LATERAL (SELECT pg_temp.p1001actor(who)) a,
  unnest(ARRAY['SELECT 1 FROM public.academy_help_contacts', 'UPDATE public.academy_help_contacts SET contact_phone = ''00000''',
    'DELETE FROM public.academy_help_contacts', format('INSERT INTO public.academy_help_contacts(organization_id) VALUES(%L)', pg_temp.p1001id(102)),
    'SELECT trak_private.set_academy_help_contacts(''[]''::jsonb)']) s), '3 a player, a coach and the academy can''t read the table or write it');
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT pg_temp.p1001check(pg_temp.p1001refused('SELECT * FROM public.my_help_contacts()') AND pg_temp.p1001refused('SELECT 1 FROM public.academy_help_contacts'),
  '3 a visitor reads nothing');
RESET ROLE;

-- ── 4. Entered again, and gone ──────────────────────────────────────────────
SELECT trak_private.set_academy_help_contacts(jsonb_build_array(jsonb_build_object('academy', pg_temp.p1001id(100), 'contact_name', 'Synthetic New', 'contact_phone', '+30 000 000 0009')));
SELECT pg_temp.p1001check(pg_temp.p1001reads(20) = 'Synthetic New | +30 000 000 0009 | - | - | 112 | 112' AND pg_temp.p1001reads(26) LIKE 'Synthetic Welfare B |%',
  '4 entering one again replaces it whole, and leaves the others');
UPDATE public.squad_players SET status = 'coach_departed' WHERE id = pg_temp.p1001id(40);
SELECT pg_temp.p1001check(pg_temp.p1001reads(20) LIKE 'Synthetic New |%', '4 their coach leaves: the academy''s contact stays');

DO $$
DECLARE failed text; ran integer;
BEGIN
 SELECT string_agg(label, '; ') FILTER (WHERE NOT ok), count(*) INTO failed, ran FROM pg_temp.p1001_results;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Help contacts checks failed: %', failed; END IF;
 IF ran <> 14 THEN RAISE EXCEPTION 'Help contacts: % checks ran; expected 14', ran; END IF;
END $$;
ROLLBACK;
