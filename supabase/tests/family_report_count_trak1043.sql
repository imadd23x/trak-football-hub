-- @trak-suite mode=--family-report-count in-all=true
-- TRAK-1043 (Imad, 28 Dec): Trak keeps no usage records, and one count about families: how many were given their
-- child's report within seven days of the pilot's report day, read as a total on day 49. Every made-up family below
-- that must not count sits beside one that must. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing family-count fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.fid(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('10430000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE f_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON f_results TO authenticated, anon, service_role;
CREATE FUNCTION pg_temp.fcheck(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.f_results VALUES(label, ok IS TRUE, detail)
$$;
CREATE FUNCTION pg_temp.frefused(statement text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 EXECUTE statement; RETURN false;
EXCEPTION WHEN insufficient_privilege THEN RETURN true;
END $$;
-- `reader` opens `child`'s report of day `evaluation`, as the app does; how many reports came back.
CREATE FUNCTION pg_temp.fopen(reader integer, child integer, evaluation integer) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
 PERFORM set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',pg_temp.fid(reader))::text, true);
 SET LOCAL ROLE authenticated;
 SELECT count(*) INTO n FROM public.open_family_report(pg_temp.fid(child), pg_temp.fid(evaluation)) WHERE report ->> 'player_name' IS NOT NULL;
 RESET ROLE;
 PERFORM set_config('request.jwt.claims', '', true);
 RETURN n;
END $$;
-- Which children's families are noted, for one report day.
-- VOLATILE, so that a check opening a report and reading the notes in one statement sees the note just made.
CREATE FUNCTION pg_temp.fnoted(evaluation integer) RETURNS text LANGUAGE sql VOLATILE AS $$
 SELECT coalesce(string_agg(sp.player_name, ',' ORDER BY sp.player_name), '') FROM trak_private.family_report_notes n
 JOIN public.squad_players sp ON sp.id = n.squad_player_id WHERE n.evaluation_id = pg_temp.fid(evaluation)
$$;
-- The pilot as if its report day (day 42 of six weeks) was `ago` days ago.
CREATE FUNCTION pg_temp.fday(ago integer) RETURNS void LANGUAGE sql AS $$
 UPDATE public.season_evaluations SET due_on = current_date - ago WHERE id IN (pg_temp.fid(602), pg_temp.fid(603));
 UPDATE public.season_evaluations SET due_on = current_date - ago - 41 WHERE id = pg_temp.fid(601);
 UPDATE public.pilot_config SET starts_on = current_date - ago - 41 WHERE id;
$$;
CREATE FUNCTION pg_temp.ftotal() RETURNS text LANGUAGE sql VOLATILE AS $$
 SELECT string_agg((current_date - report_day) || ' days: ' || families_given || ' of ' || reports_sent || ', ' || pct || '%', '; ') FROM public.pilot_family_reports()
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- The pilot academy (100): coach 10; Ana (40, guardians 30 and 33), Bo (41, guardian 31), Cy (42, guardian 32) and Syn
-- (43, guardian 34), a rehearsal child on a test domain. Another academy (101): coach 11, Dee (44, guardian 35).
-- Report days: 601 on day 1 (the baseline) and 602 on day 42 for the pilot; 603 on the same day in the other academy.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.fid(n), 'person-'||n||CASE WHEN n IN (23,34) THEN '@rehearsal.trak.test' ELSE '@count1043.org' END, now()
 FROM unnest(ARRAY[1,10,11,20,21,22,23,24,30,31,32,33,34,35]) n;
INSERT INTO public.profiles(user_id,role,full_name)
 SELECT pg_temp.fid(n), (CASE WHEN n = 1 THEN 'club' WHEN n < 20 THEN 'coach' WHEN n < 30 THEN 'player' ELSE 'parent' END)::public.user_role, 'Made-up '||n
 FROM unnest(ARRAY[1,10,11,20,21,22,23,24,30,31,32,33,34,35]) n;
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES
 (pg_temp.fid(100),pg_temp.fid(1),'Count Pilot Academy','F1043A'),(pg_temp.fid(101),pg_temp.fid(1),'Count Other Academy','F1043B');
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.fid(10),pg_temp.fid(100)),(pg_temp.fid(11),pg_temp.fid(101));
INSERT INTO public.player_details(user_id,date_of_birth) SELECT pg_temp.fid(n), current_date - interval '14 years' FROM generate_series(20,24) n;
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id) VALUES
 (pg_temp.fid(40),pg_temp.fid(10),'Ana','U16',pg_temp.fid(20)),(pg_temp.fid(41),pg_temp.fid(10),'Bo','U16',pg_temp.fid(21)),
 (pg_temp.fid(42),pg_temp.fid(10),'Cy','U16',pg_temp.fid(22)),(pg_temp.fid(43),pg_temp.fid(10),'Syn','U16',pg_temp.fid(23)),
 (pg_temp.fid(44),pg_temp.fid(11),'Dee','U16',pg_temp.fid(24));
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES
 (pg_temp.fid(20),pg_temp.fid(30)),(pg_temp.fid(20),pg_temp.fid(33)),(pg_temp.fid(21),pg_temp.fid(31)),
 (pg_temp.fid(22),pg_temp.fid(32)),(pg_temp.fid(23),pg_temp.fid(34)),(pg_temp.fid(24),pg_temp.fid(35));
INSERT INTO public.academy_features(organization_id,feature) VALUES (pg_temp.fid(100),'season_plan'),(pg_temp.fid(101),'season_plan') ON CONFLICT DO NOTHING;
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on) VALUES
 (pg_temp.fid(50),pg_temp.fid(10),'U16',current_date - 100,current_date + 200),(pg_temp.fid(51),pg_temp.fid(11),'U16',current_date - 100,current_date + 200);
INSERT INTO public.season_evaluations(id,plan_id,due_on) VALUES
 (pg_temp.fid(601),pg_temp.fid(50),current_date - 41),(pg_temp.fid(602),pg_temp.fid(50),current_date),(pg_temp.fid(603),pg_temp.fid(51),current_date);
INSERT INTO public.report_for_family(evaluation_id,squad_player_id,report)
 SELECT pg_temp.fid(e), sp.id, jsonb_build_object('player_name', sp.player_name)
 FROM unnest(ARRAY[601,602,603]) e JOIN public.squad_players sp ON sp.id BETWEEN pg_temp.fid(40) AND pg_temp.fid(44)
 WHERE (sp.id = pg_temp.fid(44)) = (e = 603);
DO $$
DECLARE pair integer[];
BEGIN
 FOREACH pair SLICE 1 IN ARRAY ARRAY[[30,20],[33,20],[31,21],[32,22],[34,23],[35,24]] LOOP
  PERFORM set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',pg_temp.fid(pair[1]))::text, true);
  PERFORM public.record_parental_consent(pg_temp.fid(pair[2]), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');
 END LOOP;
 PERFORM set_config('request.jwt.claims', '', true);
END $$;
UPDATE public.pilot_config SET org_id = pg_temp.fid(100), weeks = 6, count_synthetic = false WHERE id;
SELECT pg_temp.fday(0);

-- ── 1. Nothing else records what a person opens ─────────────────────────────
SELECT pg_temp.fcheck(NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'telemetry_events')
  AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) r
    WHERE has_table_privilege(r, 'public.telemetry_events', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')),
  '1 no app or service role writes or reads the old usage records');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',pg_temp.fid(20))::text, true);
SELECT pg_temp.fcheck(pg_temp.frefused(format('INSERT INTO public.telemetry_events(user_id,role,event_type) VALUES (%L,''player'',''app_opened'')', pg_temp.fid(20))),
  '1 a player on an older build of the app is refused');
RESET ROLE;
SELECT pg_temp.fcheck(NOT EXISTS (SELECT 1 FROM unnest(ARRAY['pilot_retention','pilot_weekly_active','pilot_j7_opens','pilot_time_to_assess',
    'pilot_rating_agreement','pilot_activation']) v WHERE to_regclass('public.' || v) IS NOT NULL),
  '1 the reports of who opened what, who came back, and names beside joining are gone');

-- ── 2. A family is noted once, on being given the report ────────────────────
SELECT pg_temp.fcheck(pg_temp.fnoted(602) = '', '2 CONTROL nothing is noted before anyone opens it');
SELECT pg_temp.fcheck(pg_temp.fopen(30, 20, 602) = 1, '2 Ana''s guardian is given her report');
SELECT pg_temp.fcheck(pg_temp.fnoted(602) = 'Ana', '2 and her family is noted', pg_temp.fnoted(602));
SELECT pg_temp.fopen(30, 20, 602), pg_temp.fopen(30, 20, 602), pg_temp.fopen(33, 20, 602);
SELECT pg_temp.fcheck((SELECT count(*) FROM trak_private.family_report_notes) = 1,
  '2 opening it again, or the other guardian opening it, adds nothing');
SELECT pg_temp.fcheck((SELECT string_agg(column_name, ',' ORDER BY column_name) FROM information_schema.columns
    WHERE table_schema = 'trak_private' AND table_name = 'family_report_notes') = 'evaluation_id,squad_player_id',
  '2 the note has no time, no guardian and no device');

-- ── 3. Who gets a report, and who doesn't ───────────────────────────────────
SELECT pg_temp.fcheck(pg_temp.fopen(21, 21, 602) = 0, '3 a player asking for the parents'' report gets none');
SELECT pg_temp.fcheck(pg_temp.fopen(30, 21, 602) = 0 AND pg_temp.fopen(35, 21, 602) = 0, '3 nor does another child''s guardian');
SELECT pg_temp.fcheck(pg_temp.fopen(10, 21, 602) = 0, '3 nor the coach');
SELECT pg_temp.fcheck(pg_temp.fopen(31, 21, 603) = 0, '3 nor a guardian naming a report day that isn''t their child''s');
SELECT pg_temp.fcheck(pg_temp.fnoted(602) = 'Ana', '3 and none of them is noted', pg_temp.fnoted(602));

-- ── 4. Only the pilot's report day, for seven days ──────────────────────────
SELECT pg_temp.fcheck(pg_temp.fopen(31, 21, 601) = 1 AND pg_temp.fnoted(601) = '', '4 the baseline report opens and isn''t noted');
SELECT pg_temp.fcheck(pg_temp.fopen(35, 24, 603) = 1 AND pg_temp.fnoted(603) = '', '4 another academy''s report opens and isn''t noted');
SELECT pg_temp.fcheck(pg_temp.fopen(34, 23, 602) = 1 AND pg_temp.fnoted(602) = 'Ana', '4 a rehearsal family opens it and isn''t noted');
UPDATE public.pilot_config SET org_id = NULL WHERE id;
SELECT pg_temp.fcheck(pg_temp.fopen(31, 21, 602) = 1 AND pg_temp.fnoted(602) = 'Ana', '4 with no pilot academy set, nobody is noted');
UPDATE public.pilot_config SET org_id = pg_temp.fid(100) WHERE id;
SELECT pg_temp.fday(7);
SELECT pg_temp.fcheck(pg_temp.fopen(31, 21, 602) = 1 AND pg_temp.fnoted(602) = 'Ana', '4 on day 49 the report still opens and is no longer noted');
SELECT pg_temp.fday(6);
SELECT pg_temp.fcheck(pg_temp.fopen(31, 21, 602) = 1 AND pg_temp.fnoted(602) = 'Ana,Bo', '4 CONTROL on day 48 it is', pg_temp.fnoted(602));
UPDATE public.pilot_config SET starts_on = current_date - 48 WHERE id;
UPDATE public.season_evaluations SET due_on = current_date WHERE id = pg_temp.fid(602);
SELECT pg_temp.fcheck(pg_temp.fopen(32, 22, 602) = 1 AND pg_temp.fnoted(602) = 'Ana,Bo,Cy', '4 a report day a week late still counts', pg_temp.fnoted(602));
DELETE FROM trak_private.family_report_notes WHERE squad_player_id = pg_temp.fid(42);
UPDATE public.pilot_config SET starts_on = current_date - 49 WHERE id;
SELECT pg_temp.fcheck(pg_temp.fopen(32, 22, 602) = 1 AND pg_temp.fnoted(602) = 'Ana,Bo', '4 a later one, after the pilot, doesn''t', pg_temp.fnoted(602));

-- ── 5. The total, on day 49 ─────────────────────────────────────────────────
SELECT pg_temp.fday(6);
SELECT pg_temp.fcheck(pg_temp.ftotal() IS NULL, '5 before day 49 there is no figure to watch', pg_temp.ftotal());
SELECT pg_temp.fday(7);
SELECT pg_temp.fcheck(pg_temp.ftotal() = '7 days: 2 of 3, 66.7%', '5 day 49: two of the three families, the rehearsal one left out', pg_temp.ftotal());
UPDATE public.pilot_config SET count_synthetic = true WHERE id;
SELECT pg_temp.fcheck(pg_temp.ftotal() = '7 days: 2 of 4, 50.0%', '5 in a rehearsal, with synthetic counting on, all four', pg_temp.ftotal());
UPDATE public.pilot_config SET count_synthetic = false WHERE id;
SET LOCAL ROLE service_role;
SELECT pg_temp.fcheck((SELECT families_given FROM public.pilot_family_reports()) = 2, '5 the operator''s role reads the total');
SELECT pg_temp.fcheck(pg_temp.frefused('SELECT 1 FROM trak_private.family_report_notes')
  AND pg_temp.frefused('SELECT 1 FROM trak_private.pilot_family_report_list()'), '5 and never which families');
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT pg_temp.fcheck(pg_temp.frefused('SELECT 1 FROM public.pilot_family_reports()')
  AND pg_temp.frefused('SELECT 1 FROM trak_private.family_report_notes'), '5 nobody signed in to the app reads either');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.fcheck(pg_temp.frefused('SELECT 1 FROM public.pilot_family_reports()')
  AND pg_temp.frefused(format('SELECT 1 FROM public.open_family_report(%L,%L)', pg_temp.fid(20), pg_temp.fid(602))), '5 nor does a visitor');
RESET ROLE;

-- ── 6. Deletion ─────────────────────────────────────────────────────────────
CREATE FUNCTION pg_temp.fwithdraw(guardian integer, child integer) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM set_config('request.jwt.claims', jsonb_build_object('role','authenticated','sub',pg_temp.fid(guardian))::text, true);
 SET LOCAL ROLE authenticated;
 PERFORM public.withdraw_parental_consent(pg_temp.fid(child));
 RESET ROLE;
 PERFORM set_config('request.jwt.claims', '', true);
END $$;
SELECT pg_temp.fwithdraw(30, 20);
SELECT pg_temp.fcheck(pg_temp.fnoted(602) = 'Ana,Bo', '6 one of Ana''s guardians withdraws; the other''s approval keeps her report and the note', pg_temp.fnoted(602));
SELECT pg_temp.fwithdraw(33, 20);
SELECT pg_temp.fcheck(pg_temp.fnoted(602) = 'Bo', '6 the other withdraws too, and her family''s note goes at once', pg_temp.fnoted(602));
SELECT pg_temp.fcheck(pg_temp.fopen(30, 20, 602) = 0, '6 and the report is no longer given');
SELECT pg_temp.fcheck(pg_temp.ftotal() = '7 days: 1 of 2, 50.0%', '6 the total leaves her family out altogether', pg_temp.ftotal());
SELECT pg_temp.fday(20);
SELECT trak_private.delete_old_family_report_notes();
SELECT pg_temp.fcheck(pg_temp.fnoted(602) = 'Bo' AND pg_temp.ftotal() = '20 days: 1 of 2, 50.0%', '6 CONTROL the note and the figure stay for 13 days after day 49', pg_temp.ftotal());
SELECT pg_temp.fday(21);
SELECT pg_temp.fcheck(pg_temp.ftotal() IS NULL, '6 on the 14th the figure is gone', pg_temp.ftotal());
SELECT trak_private.delete_old_family_report_notes();
SELECT pg_temp.fcheck((SELECT count(*) FROM trak_private.family_report_notes) = 0, '6 and so are the notes');
SELECT pg_temp.fday(0);
SELECT pg_temp.fcheck(pg_temp.fopen(32, 22, 602) = 1 AND pg_temp.fnoted(602) = 'Cy', '6 CONTROL Cy''s family is noted');
DELETE FROM public.squad_players WHERE id = pg_temp.fid(42);
SELECT pg_temp.fcheck((SELECT count(*) FROM trak_private.family_report_notes) = 0, '6 a child''s deleted record takes the note with it');

DO $$
DECLARE failed text; n integer;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), E'\n') FILTER (WHERE NOT ok), count(*) INTO failed, n FROM pg_temp.f_results;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Family report count checks failed: %', failed; END IF;
 RAISE NOTICE 'Family report count: % checks passed', n;
END $$;
ROLLBACK;
