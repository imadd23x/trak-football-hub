-- @trak-suite mode=--player-reflections in-all=true
-- TRAK-818 (IDP 8/27): the player's self-reflection. A player sends one per report day, and once on joining the squad:
-- a word for each open shared objective (none on joining), one to three things that went best and that were hard,
-- and what to work on next or where to play next. Only the linked player sends, with the academy's idp switch on and
-- consent in place. The player and their coach read it; parents, teammates, other coaches and the admin never do.
-- The coach's Remind asks the players who haven't sent, once each, and sending closes the ask. The export has them and
-- deleting the account removes them. TRAK-820: a report sent since the switch went on waits for the player's
-- self-reflection for its report day (my_locked_reports); parents' and coaches' copies never wait. TRAK-833: Remind with
-- no report day asks who hasn't answered on joining, answering closes it, and a player's own choice saved among their
-- objectives stays theirs. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing self-reflection fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.rf818id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98180000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE rf818_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON rf818_results TO authenticated, anon;
CREATE TEMP TABLE rf818_kept(name text PRIMARY KEY, body jsonb);
GRANT SELECT, INSERT ON rf818_kept TO authenticated;
CREATE FUNCTION pg_temp.rf818actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.rf818id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.rf818check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.rf818_results VALUES(label, ok IS TRUE, detail)
$$;
CREATE FUNCTION pg_temp.rf818refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
CREATE FUNCTION pg_temp.rf818kept(name text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT body FROM pg_temp.rf818_kept WHERE rf818_kept.name = $1
$$;
-- Report days of the U16 season, and a valid answer to build each case from.
CREATE FUNCTION pg_temp.rf818day(n integer) RETURNS date LANGUAGE sql STABLE AS $$ SELECT current_date + n $$;
CREATE FUNCTION pg_temp.rf818words(word1 text, word2 text) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_array(jsonb_build_object('objective_id', pg_temp.rf818id(60), 'word', word1),
   jsonb_build_object('objective_id', pg_temp.rf818id(61), 'word', word2))
$$;
CREATE FUNCTION pg_temp.rf818answer(objectives jsonb, changes jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT (jsonb_build_object('objectives', objectives, 'best', '["Passing"]'::jsonb, 'hard', '["Heading", "Left foot"]'::jsonb,
   'why', 'Taller players', 'next', '{"title": "Win more headers", "band": "physical"}'::jsonb) || changes)
$$;
-- send_reflection as a statement, for the refused checks.
CREATE FUNCTION pg_temp.rf818send(player integer, day date, answer jsonb) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT format('SELECT public.send_reflection(%L, %L, %L)', pg_temp.rf818id(player), day, answer)
$$;
CREATE FUNCTION pg_temp.rf818seen() RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT count(*) FROM public.player_reflections $$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Academy (100), season plan and idp on. Coach One (10), U16: Ola (40, adult, 20), Kai (42, 14, parent 30, consent)
-- and Zoe (43, 14, parent 31, no consent yet). Coach Two (11) in the same academy; parent 32 has no child here. The U16
-- season began 60 days ago and ends in 200; its plan is shared. Ola has two open shared objectives (60, 61); Kai has
-- one his coach hasn't shared yet (62).
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.rf818id(n),'synthetic-'||n||'@reflect818.invalid',now() FROM unnest(ARRAY[1,10,11,20,22,23,30,31,32]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.rf818id(1),'club','Synthetic Admin'),
 (pg_temp.rf818id(10),'coach','Synthetic Coach One'),(pg_temp.rf818id(11),'coach','Synthetic Coach Two'),
 (pg_temp.rf818id(20),'player','Synthetic Player Ola'),(pg_temp.rf818id(22),'player','Synthetic Player Kai'),
 (pg_temp.rf818id(23),'player','Synthetic Player Zoe'),
 (pg_temp.rf818id(30),'parent','Synthetic Parent Kai'),(pg_temp.rf818id(31),'parent','Synthetic Parent Zoe'),
 (pg_temp.rf818id(32),'parent','Synthetic Parent Other');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES (pg_temp.rf818id(100),pg_temp.rf818id(1),'Reflection Academy','RF818N');
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.rf818id(10),pg_temp.rf818id(100)),(pg_temp.rf818id(11),pg_temp.rf818id(100));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES
 (pg_temp.rf818id(20), current_date - interval '20 years'),
 (pg_temp.rf818id(22), current_date - interval '14 years'),
 (pg_temp.rf818id(23), current_date - interval '14 years');
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES
 (pg_temp.rf818id(22),pg_temp.rf818id(30)),(pg_temp.rf818id(23),pg_temp.rf818id(31));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id,position,created_at) VALUES
 (pg_temp.rf818id(40),pg_temp.rf818id(10),'Synthetic Player Ola','U16',pg_temp.rf818id(20),'Attacker',now() - interval '90 days'),
 (pg_temp.rf818id(42),pg_temp.rf818id(10),'Synthetic Player Kai','U16',pg_temp.rf818id(22),'Defender',now() - interval '90 days'),
 (pg_temp.rf818id(43),pg_temp.rf818id(10),'Synthetic Player Zoe','U16',pg_temp.rf818id(23),'Midfielder',now() - interval '90 days');
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.rf818id(100),'season_plan'),(pg_temp.rf818id(100),'idp') ON CONFLICT DO NOTHING;
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on) VALUES
 (pg_temp.rf818id(50),pg_temp.rf818id(10),'U16',current_date - 60,current_date + 200);
UPDATE public.season_plans SET shared_at = now() - interval '50 days', last_shared_at = now() - interval '50 days' WHERE id = pg_temp.rf818id(50);
INSERT INTO public.player_objectives(id,squad_player_id,slot,title,source,shared_at) VALUES
 (pg_temp.rf818id(60),pg_temp.rf818id(40),1,'Scan before receiving','library',now() - interval '40 days'),
 (pg_temp.rf818id(61),pg_temp.rf818id(40),2,'Win more headers','own',now() - interval '40 days'),
 (pg_temp.rf818id(62),pg_temp.rf818id(42),1,'Talk to the back line','library',NULL);
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(30);
SELECT public.record_parental_consent(pg_temp.rf818id(22), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');

-- ── 1. Sending ──────────────────────────────────────────────────────────────
SELECT pg_temp.rf818actor(20);
INSERT INTO pg_temp.rf818_kept SELECT 'ola-day', to_jsonb(public.send_reflection(pg_temp.rf818id(40), pg_temp.rf818day(3),
  pg_temp.rf818answer(pg_temp.rf818words('on_track', 'some_progress'))));
SELECT pg_temp.rf818check((SELECT count(*) FROM public.player_reflections r WHERE r.id = (pg_temp.rf818kept('ola-day') #>> '{}')::uuid
    AND r.report_day = pg_temp.rf818day(3) AND r.best = ARRAY['Passing'] AND r.hard = ARRAY['Heading', 'Left foot']
    AND r.hard_why = 'Taller players' AND r.next_title = 'Win more headers' AND r.next_band = 'physical' AND r.next_position IS NULL
    AND r.objectives = pg_temp.rf818words('on_track', 'some_progress')) = 1,
  '1 the player sends a self-reflection for a report day, kept as written');
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(3),
    pg_temp.rf818answer(pg_temp.rf818words('met', 'met'))), '23505'),
  '1 once per report day: a second one is refused');
SELECT public.send_reflection(pg_temp.rf818id(40), NULL, pg_temp.rf818answer('[]', '{"next": null, "where": "Midfielder", "why": null}'));
SELECT pg_temp.rf818check((SELECT r.next_position = 'Midfielder' AND r.next_title IS NULL AND r.hard_why IS NULL FROM public.player_reflections r
    WHERE r.squad_player_id = pg_temp.rf818id(40) AND r.report_day IS NULL),
  '1 on joining: no objectives, no report day, where to play next, no why');
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, NULL, pg_temp.rf818answer('[]')), '23505'),
  '1 the joining questions are answered once');
SELECT pg_temp.rf818actor(22);
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(42, pg_temp.rf818day(3),
    pg_temp.rf818answer(jsonb_build_array(jsonb_build_object('objective_id', pg_temp.rf818id(62), 'word', 'not_yet')))), '22023'),
  '1 an objective the coach hasn''t shared gets no word');
SELECT pg_temp.rf818check(public.send_reflection(pg_temp.rf818id(42), pg_temp.rf818day(3), pg_temp.rf818answer('[]')) IS NOT NULL,
  '1 a player with no shared objective answers the other questions');

-- ── 2. What is refused ──────────────────────────────────────────────────────
SELECT pg_temp.rf818actor(20);
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10),
    pg_temp.rf818answer(jsonb_build_array(jsonb_build_object('objective_id', pg_temp.rf818id(60), 'word', 'met')))), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'great'))), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met')
    || jsonb_build_array(jsonb_build_object('objective_id', pg_temp.rf818id(62), 'word', 'met')))), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer('[]')), '22023'),
  '2 a word for each open objective: none missing, no other word, no one else''s objective');
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"best": []}')), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"hard": ["a", "b", "c", "d"]}')), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"best": ["Passing", "passing"]}')), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), jsonb_build_object('best', jsonb_build_array(repeat('x', 41))))), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"best": [" Passing"]}')), '22023'),
  '2 one to three things, each once, each a short trimmed line');
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"where": "Defender"}')), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"next": null}')), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met')) - 'next'), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"next": {"title": "Be calm", "band": "mental"}}')), '23514')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"next": {"title": "Be calm"}}')), '23514')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), '{"next": null, "where": "Striker"}')), '23514')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'), jsonb_build_object('why', repeat('x', 281)))), '23514'),
  '2 what next or where next, one of the two, from the four rating bands or the four positions; a short why');
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, current_date + 300, pg_temp.rf818answer(pg_temp.rf818words('met', 'met'))), '22023')
  AND pg_temp.rf818refused(pg_temp.rf818send(40, current_date - 61, pg_temp.rf818answer(pg_temp.rf818words('met', 'met'))), '22023'),
  '2 a day outside the squad''s season is refused');
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(42, pg_temp.rf818day(10), pg_temp.rf818answer('[]')), '42501'),
  '2 a teammate can''t send for her');
SELECT pg_temp.rf818actor(10);
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'))), '42501'),
  '2 nor can her coach');
SELECT pg_temp.rf818actor(30);
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(42, pg_temp.rf818day(10), pg_temp.rf818answer('[]')), '42501'),
  '2 nor a parent for his child');
SELECT pg_temp.rf818actor(23);
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(43, pg_temp.rf818day(10), pg_temp.rf818answer('[]')), '42501'),
  '2 a child without consent sends nothing');
RESET ROLE;
DELETE FROM public.academy_features WHERE organization_id = pg_temp.rf818id(100) AND feature = 'idp';
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(20);
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'))), '42501'),
  '2 with the idp switch off, nothing is sent');
RESET ROLE;
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.rf818id(100),'idp');
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT pg_temp.rf818check(pg_temp.rf818refused(pg_temp.rf818send(40, pg_temp.rf818day(10), pg_temp.rf818answer(pg_temp.rf818words('met', 'met'))), '42501')
  AND pg_temp.rf818refused('SELECT count(*) FROM public.player_reflections', '42501'),
  '2 a visitor who isn''t signed in sends and reads nothing');
RESET ROLE;

-- ── 3. Who reads them ───────────────────────────────────────────────────────
-- Ola has two (a report day and joining), Kai one.
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(10);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 3, '3 the coach reads his players'' self-reflections', pg_temp.rf818seen()::text);
SELECT pg_temp.rf818actor(11);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 0, '3 another coach in the academy reads none', pg_temp.rf818seen()::text);
SELECT pg_temp.rf818actor(1);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 0, '3 the academy''s admin reads none', pg_temp.rf818seen()::text);
SELECT pg_temp.rf818actor(20);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 2
  AND NOT EXISTS (SELECT 1 FROM public.player_reflections WHERE squad_player_id <> pg_temp.rf818id(40)),
  '3 a player reads her own only, never a teammate''s', pg_temp.rf818seen()::text);
SELECT pg_temp.rf818actor(30);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 0, '3 a parent never reads his child''s', pg_temp.rf818seen()::text);
SELECT pg_temp.rf818actor(32);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 0, '3 nor does a parent of another child', pg_temp.rf818seen()::text);
SELECT pg_temp.rf818actor(20);
SELECT pg_temp.rf818check(pg_temp.rf818refused(format('INSERT INTO public.player_reflections(squad_player_id,best,hard,next_position) VALUES (%L,''{a}'',''{b}'',''Defender'')',
    pg_temp.rf818id(40)), '42501')
  AND pg_temp.rf818refused('UPDATE public.player_reflections SET hard_why = ''x''', '42501')
  AND pg_temp.rf818refused('DELETE FROM public.player_reflections', '42501'),
  '3 nobody signed in writes, changes or removes one directly');
SELECT pg_temp.rf818actor(22);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 1, '3 CONTROL Kai reads his', pg_temp.rf818seen()::text);
SELECT pg_temp.rf818actor(30);
SELECT pg_temp.rf818check(public.withdraw_parental_consent(pg_temp.rf818id(22)) >= 1, '3 Kai''s parent withdraws consent');
SELECT pg_temp.rf818actor(22);
SELECT pg_temp.rf818check(pg_temp.rf818seen() = 0, '3 without consent the child reads nothing', pg_temp.rf818seen()::text);
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(30);
SELECT public.record_parental_consent(pg_temp.rf818id(22), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');

-- ── 4. Remind ───────────────────────────────────────────────────────────────
-- A later report day, 17 days on: nobody has sent yet. Zoe has no consent, so she isn't asked.
SELECT pg_temp.rf818actor(10);
INSERT INTO pg_temp.rf818_kept SELECT 'reminded', to_jsonb(public.remind_reflections(' U16 ', pg_temp.rf818day(17)));
INSERT INTO pg_temp.rf818_kept SELECT 'again', to_jsonb(public.remind_reflections('U16', pg_temp.rf818day(17)));
SELECT pg_temp.rf818check(pg_temp.rf818kept('reminded') = '2' AND pg_temp.rf818kept('again') = '0',
  '4 Remind asks each player who hasn''t sent, once', pg_temp.rf818kept('reminded')::text || ' then ' || pg_temp.rf818kept('again')::text);
RESET ROLE;
SELECT pg_temp.rf818check((SELECT array_agg(t.squad_player_id ORDER BY t.squad_player_id) FROM public.trak_tasks t
    WHERE t.source_type = 'reflection' AND t.source_fingerprint = pg_temp.rf818day(17)::text AND t.status = 'open'
      AND t.title = 'Your self-reflection' AND t.answer_kind = 'done' AND t.squad = 'U16' AND t.coach_user_id = pg_temp.rf818id(10))
    = ARRAY[pg_temp.rf818id(40), pg_temp.rf818id(42)],
  '4 one open task each, for Ola and Kai');
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(20);
SELECT public.send_reflection(pg_temp.rf818id(40), pg_temp.rf818day(17), pg_temp.rf818answer(pg_temp.rf818words('met', 'on_track')));
RESET ROLE;
SELECT pg_temp.rf818check((SELECT string_agg(t.squad_player_id::text || '=' || t.status, ',' ORDER BY t.squad_player_id) FROM public.trak_tasks t
    WHERE t.source_type = 'reflection' AND t.source_fingerprint = pg_temp.rf818day(17)::text)
    = pg_temp.rf818id(40)::text || '=closed,' || pg_temp.rf818id(42)::text || '=open',
  '4 sending closes the player''s own ask, and only hers');
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(10);
SELECT pg_temp.rf818check(public.remind_reflections('U16', pg_temp.rf818day(3)) = 0,
  '4 nobody is asked for a day they''ve all sent');
SELECT pg_temp.rf818check(pg_temp.rf818refused(format('SELECT public.remind_reflections(''U16'', %L)', current_date + 300), '22023'),
  '4 a day outside the season is refused');
-- TRAK-833: no report day reminds who hasn't answered on joining: Kai (Ola has; Zoe has no consent).
INSERT INTO pg_temp.rf818_kept SELECT 'joining', to_jsonb(public.remind_reflections('U16', NULL));
INSERT INTO pg_temp.rf818_kept SELECT 'joining-again', to_jsonb(public.remind_reflections('U16', NULL));
SELECT pg_temp.rf818check(pg_temp.rf818kept('joining') = '1' AND pg_temp.rf818kept('joining-again') = '0',
  '4 TRAK-833: Remind on joining asks only who hasn''t answered, once', pg_temp.rf818kept('joining')::text || ' then ' || pg_temp.rf818kept('joining-again')::text);
RESET ROLE;
SELECT pg_temp.rf818check((SELECT array_agg(t.squad_player_id::text || ' ' || t.title || ' ' || t.source_id::text) FROM public.trak_tasks t
    WHERE t.source_type = 'reflection' AND t.source_fingerprint = 'joining' AND t.status = 'open' AND t.answer_kind = 'done')
    = ARRAY[pg_temp.rf818id(42)::text || ' About your game ' || pg_temp.rf818id(42)::text],
  '4 TRAK-833: Kai''s ask is About your game, from his squad row');
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(22);
SELECT public.send_reflection(pg_temp.rf818id(42), NULL, pg_temp.rf818answer('[]'));
RESET ROLE;
SELECT pg_temp.rf818check((SELECT string_agg(t.source_fingerprint || '=' || t.status, ',' ORDER BY t.source_fingerprint) FROM public.trak_tasks t
    WHERE t.source_type = 'reflection' AND t.squad_player_id = pg_temp.rf818id(42))
    = pg_temp.rf818day(17)::text || '=open,joining=closed',
  '4 TRAK-833: answering on joining closes that ask, not the report day''s');
-- TRAK-833: the player's own choice (Kai's on joining, Ola's on report day 3) saved among their objectives is theirs,
-- added now (Kai) or already there as the coach's (Ola), and stays theirs when the list is saved again.
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(10);
SELECT public.save_player_objectives(pg_temp.rf818id(42), '[{"title": "Talk to the back line", "source": "library"}, {"title": "Win more headers", "source": "own"}]');
SELECT public.save_player_objectives(pg_temp.rf818id(42), '[{"title": "Talk to the back line", "source": "library"}, {"title": "Win more headers", "source": "own"}]');
SELECT public.save_player_objectives(pg_temp.rf818id(40), '[{"title": "Scan before receiving", "source": "library"}, {"title": "Win more headers", "source": "own"}]');
RESET ROLE;
SELECT pg_temp.rf818check((SELECT string_agg(po.squad_player_id::text || ' ' || po.title || '=' || po.source, ',' ORDER BY po.squad_player_id, po.slot)
    FROM public.player_objectives po WHERE po.squad_player_id IN (pg_temp.rf818id(40), pg_temp.rf818id(42)) AND po.status = 'open')
    = pg_temp.rf818id(40)::text || ' Scan before receiving=library,' || pg_temp.rf818id(40)::text || ' Win more headers=player,'
      || pg_temp.rf818id(42)::text || ' Talk to the back line=library,' || pg_temp.rf818id(42)::text || ' Win more headers=player',
  '4 TRAK-833: a player''s own choice among their objectives is theirs, and stays theirs');
-- Kai back as the later sections expect: one self-reflection, one objective.
DELETE FROM public.player_reflections WHERE squad_player_id = pg_temp.rf818id(42) AND report_day IS NULL;
DELETE FROM public.player_objectives WHERE squad_player_id = pg_temp.rf818id(42) AND title = 'Win more headers';
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(10);
SELECT pg_temp.rf818actor(11);
SELECT pg_temp.rf818check(pg_temp.rf818refused(format('SELECT public.remind_reflections(''U16'', %L)', pg_temp.rf818day(24)), '22023'),
  '4 another coach can''t remind a squad that isn''t his');
SELECT pg_temp.rf818actor(20);
SELECT pg_temp.rf818check(pg_temp.rf818refused(format('SELECT public.remind_reflections(''U16'', %L)', pg_temp.rf818day(24)), '42501'),
  '4 a player can''t remind');
RESET ROLE;
DELETE FROM public.academy_features WHERE organization_id = pg_temp.rf818id(100) AND feature = 'idp';
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(10);
SELECT pg_temp.rf818check(pg_temp.rf818refused(format('SELECT public.remind_reflections(''U16'', %L)', pg_temp.rf818day(24)), '42501'),
  '4 with the idp switch off, Remind is refused');
RESET ROLE;
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.rf818id(100),'idp');

-- ── 5. The player's own objective ───────────────────────────────────────────
SELECT pg_temp.rf818check(NOT pg_temp.rf818refused(format('INSERT INTO public.player_objectives(squad_player_id,slot,title,source) VALUES (%L,2,''Shoot with my left'',''player'')',
    pg_temp.rf818id(42)), '23514')
  AND pg_temp.rf818refused(format('INSERT INTO public.player_objectives(squad_player_id,slot,title,source) VALUES (%L,1,''Shoot more'',''ai'')',
    pg_temp.rf818id(43)), '23514'),
  '5 an objective can come from the player; no other new source');

-- ── 6. Download my data, and deleting the account ───────────────────────────
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(20);
INSERT INTO pg_temp.rf818_kept SELECT 'ola-export', public.export_my_account();
SELECT pg_temp.rf818check(jsonb_array_length(pg_temp.rf818kept('ola-export')->'self_reflections') = 3
  AND NOT (pg_temp.rf818kept('ola-export')->'self_reflections'->0 ? 'squad_player_id')
  AND pg_temp.rf818kept('ola-export')->'self_reflections'->0->'best' = '["Passing"]'::jsonb,
  '6 the player''s data download has her self-reflections', pg_temp.rf818kept('ola-export')->>'self_reflections');
SELECT pg_temp.rf818actor(22);
SELECT pg_temp.rf818check(jsonb_array_length(public.export_my_account()->'self_reflections') = 1,
  '6 CONTROL Kai''s download has his one');
SELECT pg_temp.rf818actor(20);
SELECT public.delete_my_account();
RESET ROLE;
SELECT pg_temp.rf818check((SELECT count(*) FROM public.player_reflections WHERE squad_player_id = pg_temp.rf818id(40)) = 0
  AND (SELECT count(*) FROM public.player_reflections) = 1,
  '6 deleting her account removes her self-reflections, and only hers');

-- ── 7. The report waits for the self-reflection (TRAK-820) ──────────────────
-- Kai's reports: for day 3 (he has sent his self-reflection for it), for day -30 (not yet), and for day -45, sent
-- before the switch went on an hour ago.
INSERT INTO public.season_evaluations(id,plan_id,due_on) VALUES
 (pg_temp.rf818id(70),pg_temp.rf818id(50),pg_temp.rf818day(3)),
 (pg_temp.rf818id(71),pg_temp.rf818id(50),pg_temp.rf818day(-30)),
 (pg_temp.rf818id(72),pg_temp.rf818id(50),pg_temp.rf818day(-45));
INSERT INTO public.report_for_player(evaluation_id,squad_player_id,report,sent_at) VALUES
 (pg_temp.rf818id(70),pg_temp.rf818id(42),jsonb_build_object('report_day',pg_temp.rf818day(3)),now()),
 (pg_temp.rf818id(71),pg_temp.rf818id(42),jsonb_build_object('report_day',pg_temp.rf818day(-30)),now()),
 (pg_temp.rf818id(72),pg_temp.rf818id(42),jsonb_build_object('report_day',pg_temp.rf818day(-45)),now() - interval '1 day');
UPDATE public.academy_features SET switched_on_at = now() - interval '1 hour' WHERE organization_id = pg_temp.rf818id(100) AND feature = 'idp';
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(22);
SELECT pg_temp.rf818check((SELECT array_agg(id) FROM public.my_locked_reports() AS id) = ARRAY[pg_temp.rf818id(71)],
  '7 the player''s new report waits for their self-reflection; not one they have sent it for, nor one sent before the switch',
  (SELECT array_agg(id)::text FROM public.my_locked_reports() AS id));
SELECT pg_temp.rf818actor(30);
SELECT pg_temp.rf818check(NOT EXISTS (SELECT 1 FROM public.my_locked_reports()), '7 his parent''s copy never waits');
SELECT pg_temp.rf818actor(10);
SELECT pg_temp.rf818check(NOT EXISTS (SELECT 1 FROM public.my_locked_reports()), '7 nor his coach''s');
SELECT pg_temp.rf818actor(22);
SELECT public.send_reflection(pg_temp.rf818id(42), pg_temp.rf818day(-30), pg_temp.rf818answer('[]'));
SELECT pg_temp.rf818check(NOT EXISTS (SELECT 1 FROM public.my_locked_reports()), '7 sending it opens the report');
RESET ROLE;
DELETE FROM public.player_reflections WHERE squad_player_id = pg_temp.rf818id(42) AND report_day = pg_temp.rf818day(-30);
DELETE FROM public.academy_features WHERE organization_id = pg_temp.rf818id(100) AND feature = 'idp';
SET LOCAL ROLE authenticated;
SELECT pg_temp.rf818actor(22);
SELECT pg_temp.rf818check(NOT EXISTS (SELECT 1 FROM public.my_locked_reports()), '7 with the switch off, nothing waits');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT pg_temp.rf818check(pg_temp.rf818refused('SELECT * FROM public.my_locked_reports()', '42501'), '7 a signed-out caller can''t ask');
RESET ROLE;

DO $$
DECLARE failed text;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') INTO failed FROM pg_temp.rf818_results WHERE NOT ok;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Self-reflection checks failed: %', failed; END IF;
 IF (SELECT count(*) FROM pg_temp.rf818_results) < 43 THEN RAISE EXCEPTION 'Self-reflections: only % checks ran', (SELECT count(*) FROM pg_temp.rf818_results); END IF;
END $$;
ROLLBACK;
