-- @trak-suite mode=--player-homework in-all=true
-- TRAK-824 (IDP 14/27): homework. On report day the coach gives homework for a band rated low (Developing or
-- Difficult; Exploring in stages): a drill, 1 to 3 times a week, one per band, from that report day to the next. The
-- player taps Done, never more than the weekly number in a week, while the homework runs. The player and their coach
-- read it; parents, teammates, other coaches and the admin never do. The report sent keeps it, the next report keeps
-- how much was done, and the parents' copy has none. The export has it and deleting the account removes it.
-- Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing homework fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.hw824id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98240000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE hw824_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON hw824_results TO authenticated, anon;
CREATE TEMP TABLE hw824_kept(name text PRIMARY KEY, body jsonb);
GRANT SELECT, INSERT ON hw824_kept TO authenticated, anon;
CREATE FUNCTION pg_temp.hw824actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.hw824id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.hw824check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.hw824_results VALUES(label, ok IS TRUE, detail)
$$;
CREATE FUNCTION pg_temp.hw824refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
CREATE FUNCTION pg_temp.hw824kept(name text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT body FROM pg_temp.hw824_kept WHERE hw824_kept.name = $1
$$;
-- A player's four ratings on report day, and an objectives entry with homework.
CREATE FUNCTION pg_temp.hw824rated(n integer, technical integer, tactical integer, physical integer, attitude integer, scale text DEFAULT 'bands')
RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object('squad_player_id', pg_temp.hw824id(n), 'technical', technical, 'tactical', tactical,
   'physical', physical, 'attitude', attitude, 'scale', scale)
$$;
CREATE FUNCTION pg_temp.hw824given(n integer, homework jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object('squad_player_id', pg_temp.hw824id(n), 'progress', '[]'::jsonb, 'add', '[]'::jsonb, 'homework', homework)
$$;
CREATE FUNCTION pg_temp.hw824publish(players jsonb, objectives jsonb) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT format('SELECT public.publish_evaluation_with_objectives(%L, %L, %L, %L)', pg_temp.hw824id(50), current_date - 8, players, objectives)
$$;
-- Bukayo's homework rated low: Technical 3 (Developing), Physical 4 (Developing).
CREATE FUNCTION pg_temp.hw824bukayo() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT pg_temp.hw824given(40, '[{"area": "technical", "drill": "wall-passes", "per_week": 2},
   {"area": "physical", "drill": "sprint-ladder", "per_week": 1}]'::jsonb)
$$;
-- Each homework's id, kept once it is given, so a caller who may not read it still names it.
CREATE FUNCTION pg_temp.hw824homework(n integer, area text) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT (pg_temp.hw824kept(n || area) #>> '{}')::uuid
$$;
CREATE FUNCTION pg_temp.hw824mark(n integer, area text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT format('SELECT public.mark_homework_done(%L)', pg_temp.hw824homework(n, area))
$$;
-- How many homework rows and Done rows the caller reads.
CREATE FUNCTION pg_temp.hw824seen() RETURNS text LANGUAGE sql STABLE AS $$
 SELECT (SELECT count(*) FROM public.player_homework)::text || '/' || (SELECT count(*) FROM public.homework_done)::text
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Academy (100) with the season plan and idp on. Coach Mikel (10), U16: Bukayo (40, adult, 20) and Declan (42, 14,
-- parent 30, consent). Coach Pep (11) in the same academy. The U16 season began 50 days ago and ends in 76; its
-- reports come every six weeks, counted back from its end: 8 days ago, in 34 days and in 76.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.hw824id(n),'synthetic-'||n||'@homework824.invalid',now() FROM unnest(ARRAY[1,10,11,20,22,30]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.hw824id(1),'club','Synthetic Admin'),
 (pg_temp.hw824id(10),'coach','Synthetic Coach Mikel'),(pg_temp.hw824id(11),'coach','Synthetic Coach Pep'),
 (pg_temp.hw824id(20),'player','Synthetic Player Bukayo'),(pg_temp.hw824id(22),'player','Synthetic Player Declan'),
 (pg_temp.hw824id(30),'parent','Synthetic Parent Declan');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES (pg_temp.hw824id(100),pg_temp.hw824id(1),'Homework Academy','HW824N');
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.hw824id(10),pg_temp.hw824id(100)),(pg_temp.hw824id(11),pg_temp.hw824id(100));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES
 (pg_temp.hw824id(20), current_date - interval '20 years'),
 (pg_temp.hw824id(22), current_date - interval '14 years');
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES (pg_temp.hw824id(22),pg_temp.hw824id(30));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id,position,created_at) VALUES
 (pg_temp.hw824id(40),pg_temp.hw824id(10),'Synthetic Player Bukayo','U16',pg_temp.hw824id(20),'Attacker',now() - interval '90 days'),
 (pg_temp.hw824id(42),pg_temp.hw824id(10),'Synthetic Player Declan','U16',pg_temp.hw824id(22),'Midfielder',now() - interval '90 days');
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.hw824id(100),'season_plan'),(pg_temp.hw824id(100),'idp') ON CONFLICT DO NOTHING;
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on,eval_every) VALUES
 (pg_temp.hw824id(50),pg_temp.hw824id(10),'U16',current_date - 50,current_date + 76,'6w');
UPDATE public.season_plans SET shared_at = now() - interval '45 days', last_shared_at = now() - interval '45 days' WHERE id = pg_temp.hw824id(50);
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824actor(30);
SELECT public.record_parental_consent(pg_temp.hw824id(22), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');

-- ── 1. The coach gives homework on report day ───────────────────────────────
SELECT pg_temp.hw824actor(10);
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824given(40, '[{"area": "tactical", "drill": "scan-first", "per_week": 1}]'))), '22023'),
  '1 homework only for a band rated low: Tactical 7 is refused');
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824given(40, '[{"area": "technical", "drill": "wall-passes", "per_week": 4}]'))), '22023')
  AND pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824given(40, '[{"area": "technical", "drill": "wall-passes", "per_week": "2"}]'))), '22023')
  AND pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824given(40, '[{"area": "technical", "drill": "wall-passes", "per_week": 1},
      {"area": "technical", "drill": "first-touch", "per_week": 1}]'))), '22023')
  AND pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824given(40, '[{"area": "mental", "drill": "wall-passes", "per_week": 1}]'))), '22023')
  AND pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824given(40, '{"area": "technical"}'))), '22023')
  AND pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824given(40, '[{"area": "technical", "drill": "Wall passes!", "per_week": 1}]'))), '23514'),
  '1 one drill from the list per band, 1 to 3 times a week');
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(42, 1, 2, 2, 2, 'stages')),
    jsonb_build_array(pg_temp.hw824given(42, '[{"area": "technical", "drill": "first-touch", "per_week": 3}]'))), '22023'),
  '1 in stages, only for a band at Exploring: Emerging is refused');
RESET ROLE;
DELETE FROM public.academy_features WHERE organization_id = pg_temp.hw824id(100) AND feature = 'idp';
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824bukayo())), '42501'),
  '1 with the idp switch off, no homework is given');
RESET ROLE;
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.hw824id(100),'idp');
-- The season's last report day has no next one: the season ending 8 days ago.
UPDATE public.season_plans SET ends_on = current_date - 8 WHERE id = pg_temp.hw824id(50);
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824publish(jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8)),
    jsonb_build_array(pg_temp.hw824bukayo())), '22023'),
  '1 no homework after the season''s last report day');
RESET ROLE;
UPDATE public.season_plans SET ends_on = current_date + 76 WHERE id = pg_temp.hw824id(50);
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824check((SELECT count(*) FROM public.player_homework) = 0, '1 nothing refused left any homework behind');
INSERT INTO pg_temp.hw824_kept SELECT 'sent', public.publish_evaluation_with_objectives(pg_temp.hw824id(50), current_date - 8,
  jsonb_build_array(pg_temp.hw824rated(40, 3, 7, 4, 8), pg_temp.hw824rated(42, 0, 2, 1, 2, 'stages')),
  jsonb_build_array(pg_temp.hw824bukayo(), pg_temp.hw824given(42, '[{"area": "technical", "drill": "first-touch", "per_week": 3}]')));
RESET ROLE;
INSERT INTO pg_temp.hw824_kept SELECT n || h.area, to_jsonb(h.id)
 FROM unnest(ARRAY[40, 42]) n JOIN public.player_homework h ON h.squad_player_id = pg_temp.hw824id(n);
SELECT pg_temp.hw824check((SELECT string_agg(h.area || ':' || h.drill || ':' || h.per_week, ',' ORDER BY h.area) FROM public.player_homework h
    WHERE h.squad_player_id = pg_temp.hw824id(40) AND h.starts_on = current_date - 8 AND h.ends_on = current_date + 34
      AND h.created_by = pg_temp.hw824id(10) AND h.evaluation_id = (pg_temp.hw824kept('sent') ->> 'evaluation_id')::uuid)
    = 'physical:sprint-ladder:1,technical:wall-passes:2',
  '1 sending the report creates the homework, from the report day to the next');
SELECT pg_temp.hw824check((SELECT count(*) FROM public.player_homework h WHERE h.squad_player_id = pg_temp.hw824id(42)
    AND h.area = 'technical' AND h.per_week = 3) = 1,
  '1 in stages, homework for a band at Exploring');

-- ── 2. Done ─────────────────────────────────────────────────────────────────
-- 8 days in: the homework's second week (week 1).
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824actor(20);
INSERT INTO pg_temp.hw824_kept SELECT 'tap1', to_jsonb(public.mark_homework_done(pg_temp.hw824homework(40, 'technical')));
INSERT INTO pg_temp.hw824_kept SELECT 'tap2', to_jsonb(public.mark_homework_done(pg_temp.hw824homework(40, 'technical')));
SELECT pg_temp.hw824check(pg_temp.hw824kept('tap1') = '1' AND pg_temp.hw824kept('tap2') = '2'
  AND pg_temp.hw824refused(pg_temp.hw824mark(40, 'technical'), 'P0001'),
  '2 each Done adds one, never more than the weekly number in a week');
SELECT pg_temp.hw824check(public.mark_homework_done(pg_temp.hw824homework(40, 'physical')) = 1
  AND pg_temp.hw824refused(pg_temp.hw824mark(40, 'physical'), 'P0001'),
  '2 each homework counts its own week');
RESET ROLE;
SELECT pg_temp.hw824check((SELECT string_agg(h.area || ':' || d.week, ',' ORDER BY h.area, d.created_at) FROM public.homework_done d
    JOIN public.player_homework h ON h.id = d.homework_id) = 'physical:1,technical:1,technical:1',
  '2 one row per Done, in the homework''s week');
-- Bukayo's technical homework, done once in its first week too.
INSERT INTO public.homework_done(homework_id,week,done_on) VALUES (pg_temp.hw824homework(40, 'technical'), 0, current_date - 5);
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824mark(42, 'technical'), '42501'),
  '2 a teammate can''t mark his homework done');
SELECT pg_temp.hw824actor(10);
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824mark(42, 'technical'), '42501'), '2 nor can his coach');
SELECT pg_temp.hw824actor(30);
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824mark(42, 'technical'), '42501'), '2 nor his parent');
SELECT pg_temp.hw824actor(22);
SELECT pg_temp.hw824check(public.mark_homework_done(pg_temp.hw824homework(42, 'technical')) = 1, '2 CONTROL Declan marks his own');
RESET ROLE;
UPDATE public.player_homework SET ends_on = current_date WHERE id = pg_temp.hw824homework(42, 'technical');
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824mark(42, 'technical'), 'P0001'), '2 not once the homework has ended');
RESET ROLE;
UPDATE public.player_homework SET ends_on = current_date + 34 WHERE id = pg_temp.hw824homework(42, 'technical');
DELETE FROM public.academy_features WHERE organization_id = pg_temp.hw824id(100) AND feature = 'idp';
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824mark(42, 'technical'), '42501'), '2 with the idp switch off, nothing is marked');
RESET ROLE;
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.hw824id(100),'idp');
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT pg_temp.hw824check(pg_temp.hw824refused(pg_temp.hw824mark(42, 'technical'), '42501')
  AND pg_temp.hw824refused('SELECT count(*) FROM public.player_homework', '42501')
  AND pg_temp.hw824refused('SELECT count(*) FROM public.homework_done', '42501'),
  '2 a visitor who isn''t signed in marks and reads nothing');
RESET ROLE;

-- ── 3. Who reads it ─────────────────────────────────────────────────────────
-- Three homeworks (Bukayo two, Declan one), five Done rows (Bukayo four, Declan one).
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824actor(10);
SELECT pg_temp.hw824check(pg_temp.hw824seen() = '3/5', '3 the coach reads his players'' homework and what is done', pg_temp.hw824seen());
SELECT pg_temp.hw824actor(11);
SELECT pg_temp.hw824check(pg_temp.hw824seen() = '0/0', '3 another coach in the academy reads none', pg_temp.hw824seen());
SELECT pg_temp.hw824actor(1);
SELECT pg_temp.hw824check(pg_temp.hw824seen() = '0/0', '3 the academy''s admin reads none', pg_temp.hw824seen());
SELECT pg_temp.hw824actor(20);
SELECT pg_temp.hw824check(pg_temp.hw824seen() = '2/4'
  AND NOT EXISTS (SELECT 1 FROM public.player_homework WHERE squad_player_id <> pg_temp.hw824id(40)),
  '3 a player reads his own, never a teammate''s', pg_temp.hw824seen());
SELECT pg_temp.hw824actor(30);
SELECT pg_temp.hw824check(pg_temp.hw824seen() = '0/0', '3 a parent never reads his child''s', pg_temp.hw824seen());
SELECT pg_temp.hw824actor(20);
SELECT pg_temp.hw824check(pg_temp.hw824refused(format('INSERT INTO public.homework_done(homework_id,week,done_on) VALUES (%L,1,current_date)',
    pg_temp.hw824homework(40, 'technical')), '42501')
  AND pg_temp.hw824refused('UPDATE public.player_homework SET per_week = 3', '42501')
  AND pg_temp.hw824refused('DELETE FROM public.homework_done', '42501'),
  '3 nobody signed in writes, changes or removes it directly');
SELECT pg_temp.hw824actor(22);
SELECT pg_temp.hw824check(pg_temp.hw824seen() = '1/1', '3 CONTROL Declan reads his', pg_temp.hw824seen());

-- ── 4. The reports ──────────────────────────────────────────────────────────
SELECT pg_temp.hw824actor(10);
INSERT INTO pg_temp.hw824_kept SELECT 'next', public.coach_player_report(pg_temp.hw824id(40), current_date + 34, current_date - 8);
SELECT pg_temp.hw824check(pg_temp.hw824kept('next') -> 'last_homework' = '[
    {"area": "physical", "drill": "sprint-ladder", "title": null, "per_week": 1, "done": 1, "total": 6},
    {"area": "technical", "drill": "wall-passes", "title": null, "per_week": 2, "done": 3, "total": 12}]'::jsonb
  AND pg_temp.hw824kept('next') -> 'homework' = '[]'::jsonb,
  '4 the coach reads "done 3 of 12" on the next report day', pg_temp.hw824kept('next') ->> 'last_homework');
RESET ROLE;
SELECT pg_temp.hw824check((SELECT jsonb_path_query_array(r.report -> 'homework', '$[*].drill') FROM public.report_for_player r
    WHERE r.evaluation_id = (pg_temp.hw824kept('sent') ->> 'evaluation_id')::uuid AND r.squad_player_id = pg_temp.hw824id(40))
    = '["sprint-ladder", "wall-passes"]'::jsonb,
  '4 the player''s report keeps the homework given with it');
SELECT pg_temp.hw824check((SELECT NOT (r.report ? 'homework') AND NOT (r.report ? 'last_homework') FROM public.report_for_family r
    WHERE r.evaluation_id = (pg_temp.hw824kept('sent') ->> 'evaluation_id')::uuid AND r.squad_player_id = pg_temp.hw824id(40)),
  '4 the parents'' copy has no homework');
SELECT pg_temp.hw824check(trak_private.player_report(pg_temp.hw824id(40), current_date + 34, current_date - 8) -> 'last_homework' -> 1 ->> 'done' = '3',
  '4 CONTROL the next report sent keeps the same count');

-- ── 5. Consent, download my data, and deleting the account ──────────────────
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw824actor(30);
SELECT pg_temp.hw824check(public.withdraw_parental_consent(pg_temp.hw824id(22)) >= 1, '5 Declan''s parent withdraws consent');
SELECT pg_temp.hw824actor(22);
SELECT pg_temp.hw824check(pg_temp.hw824seen() = '0/0' AND pg_temp.hw824refused(pg_temp.hw824mark(42, 'technical'), '42501'),
  '5 without consent the child reads and marks nothing', pg_temp.hw824seen());
SELECT pg_temp.hw824actor(20);
INSERT INTO pg_temp.hw824_kept SELECT 'export', public.export_my_account() -> 'homework';
SELECT pg_temp.hw824check(jsonb_array_length(pg_temp.hw824kept('export')) = 2
  AND NOT (pg_temp.hw824kept('export') -> 0 ? 'squad_player_id') AND NOT (pg_temp.hw824kept('export') -> 0 ? 'created_by')
  AND jsonb_array_length(pg_temp.hw824kept('export') -> 1 -> 'done_on') = 3,
  '5 the player''s data download has his homework and the days he did it', pg_temp.hw824kept('export')::text);
SELECT public.delete_my_account();
RESET ROLE;
SELECT pg_temp.hw824check((SELECT count(*) FROM public.player_homework WHERE squad_player_id = pg_temp.hw824id(40)) = 0
  AND (SELECT count(*) FROM public.player_homework) = 1 AND (SELECT count(*) FROM public.homework_done) = 1,
  '5 deleting his account removes his homework and its Done rows, and only his');

DO $$
DECLARE failed text;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') INTO failed FROM pg_temp.hw824_results WHERE NOT ok;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Homework checks failed: %', failed; END IF;
 IF (SELECT count(*) FROM pg_temp.hw824_results) < 28 THEN RAISE EXCEPTION 'Homework: only % checks ran', (SELECT count(*) FROM pg_temp.hw824_results); END IF;
END $$;
ROLLBACK;
