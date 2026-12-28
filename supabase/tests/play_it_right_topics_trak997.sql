-- @trak-suite mode=--play-it-right-topics in-all=true
-- TRAK-997 (DB18): a coach sends one new topic as Play It Right homework, and a player keeps their own best at a
-- practice. Two homework items a week, and homework from before the topics counts; topics that are never
-- homework are refused, and whole-squad topics are refused for one player. A best is read and saved only by its player,
-- and a lower number never replaces a better one. Synthetic fixtures; the suite rolls back.
-- TRAK-1014 (DB20): a topic can carry one line of why it helps, read only by the player it was sent to, and a best
-- keeps the academy's day of each time it was beaten.
-- TRAK-1007 (DB21): the old send is gone. One of its rows still counts, still opens for its player and still takes Done.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing Play It Right homework fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.p997id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('99970000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE p997_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON p997_results TO authenticated, anon;
CREATE TEMP TABLE p997_kept(name text PRIMARY KEY, id uuid);
GRANT SELECT, INSERT ON p997_kept TO authenticated, anon;
CREATE FUNCTION pg_temp.p997actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.p997id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.p997check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.p997_results VALUES(label, ok IS TRUE, detail)
$$;
-- True only when the statement fails with exactly this SQLSTATE: a failure for any other reason proves nothing.
CREATE FUNCTION pg_temp.p997refused(statement text, code text DEFAULT '42501') RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
CREATE FUNCTION pg_temp.p997k(name text) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT id FROM pg_temp.p997_kept WHERE p997_kept.name = $1
$$;
-- A day in a week to come: week 0 is next Monday's week (always after today), dow 1 is Monday.
CREATE FUNCTION pg_temp.p997day(week integer, dow integer) RETURNS date LANGUAGE sql STABLE AS $$
 SELECT current_date + (8 - extract(isodow FROM current_date)::integer) + 7 * week + (dow - 1)
$$;
-- A send, as SQL text: squad U16, the player (null for the squad), the topic, the due day and its rounds.
CREATE FUNCTION pg_temp.p997send(player integer, topic text, due date, rounds text DEFAULT NULL, name text DEFAULT 'First touch') RETURNS text LANGUAGE sql STABLE AS $$
 SELECT format('SELECT public.send_play_it_right_topic(%L, %L::uuid, %L, %L, %L::date, %L::text[])',
   'U16', CASE WHEN player IS NULL THEN NULL ELSE pg_temp.p997id(player) END, topic, name, due,
   coalesce(rounds, format('{%1$s1,%1$s2,%1$s3,%1$s9}', topic)))
$$;
-- The same send with a line of why it helps, to the squad.
CREATE FUNCTION pg_temp.p997why(topic text, due date, why text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT regexp_replace(pg_temp.p997send(NULL, topic, due), '\)$', format(', p_why_line => %L)', why))
$$;
CREATE FUNCTION pg_temp.p997sent(player integer, topic text, due date) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE pg_temp.p997send(player, topic, due); RETURN true; END $$;
-- The words of a refusal, or 'sent'.
CREATE FUNCTION pg_temp.p997says(statement text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN insufficient_privilege THEN RETURN SQLERRM; END;
 RETURN 'sent';
END $$;
CREATE FUNCTION pg_temp.p997rows() RETURNS bigint LANGUAGE sql STABLE AS $$
 SELECT (SELECT count(*) FROM public.play_it_right_homework) + (SELECT count(*) FROM public.trak_tasks WHERE source_type = 'play_it_right')
$$;
-- Who answered, as the caller reads it: "Name=answer" in the order returned, or "none".
CREATE FUNCTION pg_temp.p997who(about uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT coalesce(string_agg(replace(a.player_name, 'Synthetic Player ', '') || '=' || a.answer_kind, ', ' ORDER BY a.ord), 'none')
 FROM public.task_answers(about) WITH ORDINALITY a(squad_player_id, player_name, answer_kind, answered_at, time_zone, ord)
$$;
-- What someone else reads of the bests, then what saving one says.
CREATE FUNCTION pg_temp.p997seen(who integer) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_temp.p997actor(who);
 RETURN (CASE WHEN EXISTS (SELECT 1 FROM public.play_it_right_best) THEN 'some' ELSE 'none' END)
   || ', ' || pg_temp.p997says('SELECT public.save_play_it_right_best(''tec059'', 50)');
END $$;

-- True when this person reads no line: refused the task, and none in the table.
CREATE FUNCTION pg_temp.p997line(who integer, name text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_temp.p997actor(who);
 RETURN pg_temp.p997refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p997k(name)))
   AND NOT EXISTS (SELECT 1 FROM public.play_it_right_homework WHERE why_line IS NOT NULL);
END $$;
-- True when this coach reads no homework row and no answer to the squad's.
CREATE FUNCTION pg_temp.p997others(who integer) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_temp.p997actor(who);
 RETURN NOT EXISTS (SELECT 1 FROM public.play_it_right_homework) AND pg_temp.p997who(pg_temp.p997k('squad-touch')) = 'none';
END $$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Academy A (100): Coach One (10) has U16: Ola (40, adult, 20), Kai (42, 14, parent 30 consented), Quinn (44, 14,
-- parent 31 hasn't) and Leo (48, adult, 28), whose report-day home drill runs from before week 0 to week 3's Monday.
-- Coach Two (11) is in A with no squad. Academy B (101): Coach Three (12) has U16 with Max (46, adult, 26).
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.p997id(n),'synthetic-'||n||'@pir997.invalid',now() FROM unnest(ARRAY[1,2,10,11,12,20,22,24,26,28,30,31]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.p997id(1),'club','Synthetic Admin A'),(pg_temp.p997id(2),'club','Synthetic Admin B'),
 (pg_temp.p997id(10),'coach','Synthetic Coach One'),(pg_temp.p997id(11),'coach','Synthetic Coach Two'),
 (pg_temp.p997id(12),'coach','Synthetic Coach Three'),
 (pg_temp.p997id(20),'player','Synthetic Player Ola'),(pg_temp.p997id(22),'player','Synthetic Player Kai'),
 (pg_temp.p997id(24),'player','Synthetic Player Quinn'),(pg_temp.p997id(26),'player','Synthetic Player Max'),
 (pg_temp.p997id(28),'player','Synthetic Player Leo'),
 (pg_temp.p997id(30),'parent','Synthetic Parent Kai'),(pg_temp.p997id(31),'parent','Synthetic Parent Quinn');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES
 (pg_temp.p997id(100),pg_temp.p997id(1),'Homework Academy A','P997A1'),(pg_temp.p997id(101),pg_temp.p997id(2),'Homework Academy B','P997B1');
INSERT INTO public.coach_details(user_id,organization_id) VALUES
 (pg_temp.p997id(10),pg_temp.p997id(100)),(pg_temp.p997id(11),pg_temp.p997id(100)),(pg_temp.p997id(12),pg_temp.p997id(101));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES
 (pg_temp.p997id(20), current_date - interval '20 years'),(pg_temp.p997id(22), current_date - interval '14 years'),
 (pg_temp.p997id(24), current_date - interval '14 years'),(pg_temp.p997id(26), current_date - interval '20 years'),
 (pg_temp.p997id(28), current_date - interval '20 years');
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES
 (pg_temp.p997id(22),pg_temp.p997id(30)),(pg_temp.p997id(24),pg_temp.p997id(31));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id) VALUES
 (pg_temp.p997id(40),pg_temp.p997id(10),'Synthetic Player Ola','U16',pg_temp.p997id(20)),
 (pg_temp.p997id(42),pg_temp.p997id(10),'Synthetic Player Kai','U16',pg_temp.p997id(22)),
 (pg_temp.p997id(44),pg_temp.p997id(10),'Synthetic Player Quinn','U16',pg_temp.p997id(24)),
 (pg_temp.p997id(48),pg_temp.p997id(10),'Synthetic Player Leo','U16',pg_temp.p997id(28)),
 (pg_temp.p997id(46),pg_temp.p997id(12),'Synthetic Player Max','U16',pg_temp.p997id(26));
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on) VALUES
 (pg_temp.p997id(50),pg_temp.p997id(10),'U16',pg_temp.p997day(-4,1),pg_temp.p997day(8,1));
INSERT INTO public.season_evaluations(id,plan_id,due_on) VALUES (pg_temp.p997id(70),pg_temp.p997id(50),pg_temp.p997day(-1,1));
INSERT INTO public.player_homework(id,squad_player_id,evaluation_id,area,drill,per_week,starts_on,ends_on) VALUES
 (pg_temp.p997id(90),pg_temp.p997id(48),pg_temp.p997id(70),'attitude','att-talk',2,pg_temp.p997day(-1,1),pg_temp.p997day(3,1));
DELETE FROM public.academy_features WHERE feature = 'tasks';
INSERT INTO public.academy_features(organization_id,feature)
 SELECT o, 'tasks' FROM unnest(ARRAY[pg_temp.p997id(100),pg_temp.p997id(101)]) o;
SELECT pg_temp.p997check((SELECT count(*) FROM public.squad_players WHERE coach_user_id = pg_temp.p997id(10)
    AND organization_id = pg_temp.p997id(100) AND status = 'active') = 4,
  '0 CONTROL Coach One''s roster rows carry academy A and are active');
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997actor(30);
SELECT public.record_parental_consent(pg_temp.p997id(22), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');

-- ── 1. A coach sends a topic ────────────────────────────────────────────────
SELECT pg_temp.p997actor(10);
INSERT INTO pg_temp.p997_kept SELECT 'squad-touch', public.send_play_it_right_topic(' U16 ', NULL, 'tec05', '  First touch ', pg_temp.p997day(0,3),
  ARRAY['tec051','tec052','tec053','tec059']);
RESET ROLE;
SELECT pg_temp.p997check((SELECT t.source_type = 'play_it_right' AND t.answer_kind = 'done' AND t.squad = 'U16' AND t.squad_player_id IS NULL
    AND t.title = 'Play It Right: First touch' AND t.status = 'open'
    AND t.due_at = (pg_temp.p997day(0,3) + 1)::timestamp AT TIME ZONE trak_private.academy_time_zone(pg_temp.p997id(100))
    AND h.part = 'tec05' AND h.moment_ids = ARRAY['tec051','tec052','tec053','tec059'] AND h.due_on = pg_temp.p997day(0,3)
    AND h.coach_user_id = pg_temp.p997id(10) AND h.organization_id = pg_temp.p997id(100)
    FROM public.trak_tasks t JOIN public.play_it_right_homework h ON h.id = t.source_id WHERE t.id = pg_temp.p997k('squad-touch')),
  '1 a squad topic is a Done task whose source is the homework row, due by the end of the day on the academy''s clock');
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check(pg_temp.p997sent(NULL, 'tac01', pg_temp.p997day(0,5)), '1 a second topic the same week works');
SELECT pg_temp.p997check(pg_temp.p997says(pg_temp.p997send(NULL, 'att02', pg_temp.p997day(0,7))) = 'This squad has two homework items that week',
  '1 a third is refused with today''s words');
SELECT pg_temp.p997check(pg_temp.p997says(pg_temp.p997send(42, 'att02', pg_temp.p997day(0,2))) = 'This player has two homework items that week',
  '1 a player with the squad''s two that week gets none of their own');
INSERT INTO pg_temp.p997_kept SELECT 'kai-shoot', public.send_play_it_right_topic('U16', pg_temp.p997id(42), 'tec08', repeat('Long name ', 9), pg_temp.p997day(1,4),
  ARRAY['tec081','tec082','tec083']);
RESET ROLE;
SELECT pg_temp.p997check((SELECT title = 'Play It Right: ' || btrim(left(repeat('Long name ', 9), 60)) AND char_length(title) <= 75 AND squad_player_id = pg_temp.p997id(42)
    FROM public.trak_tasks WHERE id = pg_temp.p997k('kai-shoot')), '1 one player gets a topic; a long name is cut at 60');
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check(pg_temp.p997sent(48, 'tec08', pg_temp.p997day(2,2))
    AND pg_temp.p997says(pg_temp.p997send(48, 'tec07', pg_temp.p997day(2,3))) = 'This player has two homework items that week',
  '1 a report-day home drill running that week counts as one of the two');
SELECT pg_temp.p997check(pg_temp.p997sent(40, 'tac01', pg_temp.p997day(2,2)) AND pg_temp.p997sent(40, 'tac03', pg_temp.p997day(2,3))
    AND pg_temp.p997says(pg_temp.p997send(40, 'tec05', pg_temp.p997day(2,7))) = 'This player has two homework items that week',
  '1 a player with no home drill gets two of their own, and the third is refused');

-- TRAK-1014: the line of why it helps. Squad in week 3, Kai alone and the squad in week 4.
INSERT INTO pg_temp.p997_kept SELECT 'squad-why', public.send_play_it_right_topic('U16', NULL, 'tec06', 'Turning', pg_temp.p997day(3,2),
  ARRAY['tec061','tec062','tec063'], E'  You turn away from\npressure  sooner. ');
INSERT INTO pg_temp.p997_kept SELECT 'kai-why', public.send_play_it_right_topic('U16', pg_temp.p997id(42), 'tec07', 'Passing', pg_temp.p997day(4,2),
  ARRAY['tec071','tec072','tec073'], repeat('Ω', 90));
INSERT INTO pg_temp.p997_kept SELECT 'squad-blank', public.send_play_it_right_topic('U16', NULL, 'tac02', 'Width', pg_temp.p997day(4,3),
  ARRAY['tac021','tac022','tac023'], '   ');
SELECT pg_temp.p997check((SELECT h.why_line = 'You turn away from pressure sooner.' FROM public.play_it_right_homework h WHERE h.part = 'tec06'),
  '1 a topic sent with why it helps keeps it, as one trimmed line, and its coach reads it');
SELECT pg_temp.p997check((SELECT h.why_line = repeat('Ω', 90) FROM public.play_it_right_homework h WHERE h.part = 'tec07'),
  '1 90 characters are kept, in Greek too');
SELECT pg_temp.p997check((SELECT count(*) = 2 AND bool_and(h.why_line IS NULL) FROM public.play_it_right_homework h WHERE h.part IN ('tac02', 'tec05')),
  '1 a topic sent without one, or with a blank one, keeps none');
SELECT pg_temp.p997check(pg_temp.p997sent(48, 'tec05', pg_temp.p997day(3,3)),
  '1 the week the home drill has ended in it no longer counts: the squad''s one and Leo''s own make two');

-- ── 2. Homework from before the topics (TRAK-1007) ──────────────────────────
-- A row as the old send left it, in week 5.
RESET ROLE;
SELECT pg_temp.p997check(NOT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'create_play_it_right_homework'), '2 the old send is gone');
INSERT INTO public.play_it_right_homework(id,organization_id,coach_user_id,squad,part,moment_ids,due_on) VALUES
 (pg_temp.p997id(80),pg_temp.p997id(100),pg_temp.p997id(10),'U16','commit','{c1,c2,c4,c5,c7}',pg_temp.p997day(5,2));
INSERT INTO public.trak_tasks(id,organization_id,coach_user_id,squad,source_type,source_id,answer_kind,title,due_at) VALUES
 (pg_temp.p997id(81),pg_temp.p997id(100),pg_temp.p997id(10),'U16','play_it_right',pg_temp.p997id(80),'done','Play It Right: Commitment',pg_temp.p997day(5,3));
INSERT INTO pg_temp.p997_kept VALUES('squad-old', pg_temp.p997id(81));
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check(pg_temp.p997sent(NULL, 'tec05', pg_temp.p997day(5,3))
    AND pg_temp.p997says(pg_temp.p997send(NULL, 'tac01', pg_temp.p997day(5,4))) = 'This squad has two homework items that week',
  '2 it still counts: with a topic it makes two, and a third is refused');
RESET ROLE;
SELECT pg_temp.p997check((SELECT prosrc ~ 'pg_advisory_xact_lock\(' FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname = 'send_play_it_right_topic'),
  '2 sends to one squad wait for each other');

-- ── 3. What is refused, and nothing is kept ─────────────────────────────────
CREATE TEMP TABLE p997_count AS SELECT pg_temp.p997rows() AS n;
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997says(pg_temp.p997send(who, topic, pg_temp.p997day(6,2))) = 'This topic is never homework')
    FROM unnest(ARRAY['tec11','tec12','phy14','phy15','att17']) topic, unnest(ARRAY[NULL, 40]) who),
  '3 Heading, Tackling, Head knocks, Heat and Ask for help are never homework, for a squad or a player');
SELECT pg_temp.p997check((SELECT count(*) = 9 AND bool_and(pg_temp.p997says(pg_temp.p997send(40, topic, pg_temp.p997day(6,2))) = 'This topic goes to the whole squad')
    FROM unnest(ARRAY['phy08','phy09','phy10','phy12','att12','att14','att15','att16','att18']) topic),
  '3 the nine whole-squad topics are refused for one player');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997says(pg_temp.p997send(NULL, topic, pg_temp.p997day(6,2), '{tec051,tec052,tec053}')) = 'Select a Play It Right topic')
    FROM unnest(ARRAY['commit','tec5','tec055','abc01','TEC05',NULL]) topic), '3 a topic that isn''t one is refused');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997says(pg_temp.p997send(NULL, 'tec05', pg_temp.p997day(6,2), '{tec051,tec052,tec053}', name)) = 'Select a Play It Right topic')
    FROM unnest(ARRAY['', '   ', NULL]) name), '3 a topic with no name is refused');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997says(pg_temp.p997send(NULL, 'tec05', pg_temp.p997day(6,2), rounds)) = 'Send the rounds of that topic')
    FROM unnest(ARRAY['{}','{tec051,tec052}','{tec051,tec052,tec052}','{tec051,tec052,tac011}','{tec050,tec051,tec052}','{tec051,tec052,tec0533}',
      '{tec051,tec052,NULL}','{{tec051,tec052,tec053},{tec054,tec055,tec056}}',
      '{tec051,tec052,tec053,tec054,tec055,tec056,tec057,tec058,tec059,tec059}']) rounds)
    AND pg_temp.p997says(format('SELECT public.send_play_it_right_topic(''U16'', NULL, ''tec05'', ''First touch'', %L, NULL)', pg_temp.p997day(6,2))) = 'Send the rounds of that topic',
  '3 anything but 3 to 9 different rounds of that topic is refused');
SELECT pg_temp.p997check(pg_temp.p997says(pg_temp.p997why('tec05', pg_temp.p997day(6,2), repeat('a', 91))) = 'Why it helps is up to 90 characters',
  '3 why it helps over 90 characters is refused');
SELECT pg_temp.p997check(pg_temp.p997says(pg_temp.p997send(44, 'tec05', pg_temp.p997day(6,2))) = 'This player isn''t on that squad, or is waiting for consent'
    AND pg_temp.p997says(pg_temp.p997send(46, 'tec05', pg_temp.p997day(6,2))) = 'This player isn''t on that squad, or is waiting for consent',
  '3 a player waiting for consent, or on another coach''s squad, is refused');
SELECT pg_temp.p997check(pg_temp.p997says(pg_temp.p997send(NULL, 'tec05', current_date - 2)) = 'Select a day from today on'
    AND pg_temp.p997says(pg_temp.p997send(NULL, 'tec05', NULL)) = 'Select a day from today on', '3 a day in the past, or none, is refused');
SELECT pg_temp.p997check(pg_temp.p997says(replace(pg_temp.p997send(NULL, 'tec05', pg_temp.p997day(6,2)), 'U16', 'U18')) = 'This squad isn''t one of yours',
  '3 a squad the coach doesn''t have is refused');
SELECT pg_temp.p997actor(11);
SELECT pg_temp.p997check(pg_temp.p997says(pg_temp.p997send(NULL, 'tec05', pg_temp.p997day(6,2))) = 'This squad isn''t one of yours', '3 another coach in the academy is refused');
SELECT pg_temp.p997actor(12);
SELECT pg_temp.p997check(pg_temp.p997refused(pg_temp.p997send(42, 'tec05', pg_temp.p997day(6,2))), '3 a coach in another academy can''t send to Coach One''s player');
SELECT pg_temp.p997actor(20);
SELECT pg_temp.p997check(pg_temp.p997refused(pg_temp.p997send(NULL, 'tec05', pg_temp.p997day(6,2))), '3 a player can''t send');
SELECT pg_temp.p997actor(30);
SELECT pg_temp.p997check(pg_temp.p997refused(pg_temp.p997send(42, 'tec05', pg_temp.p997day(6,2))), '3 a parent can''t send');
RESET ROLE;
SELECT pg_temp.p997check(pg_temp.p997rows() = (SELECT n FROM pg_temp.p997_count), '3 nothing is left behind by a refused send');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997refused(format(
    'INSERT INTO public.play_it_right_homework(organization_id,coach_user_id,squad,part,moment_ids,due_on) VALUES(%L,%L,''U16'',%L,%L,current_date)',
    pg_temp.p997id(100), pg_temp.p997id(10), part, ids), '23514'))
    FROM (VALUES ('commit','{c1,c2,c3}'), ('tec05','{tec051,tec052}'), ('tec5','{a,b,c,d,e}')) bad(part, ids)),
  '3 the table itself still wants five for an old part and 3 to 9 for a topic');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997refused(format(
    'UPDATE public.play_it_right_homework SET why_line = %L WHERE part = ''tec06''', line), '23514'))
    FROM unnest(ARRAY[repeat('a', 91), '', ' a']) line), '3 the table itself wants a trimmed line of 1 to 90 characters, or none');

-- ── 4. The player opens it and answers Done ─────────────────────────────────
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check(pg_temp.p997sent(NULL, 'phy08', pg_temp.p997day(7,2)), '4 a whole-squad topic goes to the squad');
SELECT pg_temp.p997actor(22);
SELECT pg_temp.p997check((SELECT part = 'tec05' AND moment_ids = ARRAY['tec051','tec052','tec053','tec059'] FROM public.my_play_it_right_homework(pg_temp.p997k('squad-touch')))
    AND (SELECT part = 'tec08' FROM public.my_play_it_right_homework(pg_temp.p997k('kai-shoot'))),
  '4 Kai reads the squad''s topic and his own, rounds in the order sent');
SELECT pg_temp.p997check((SELECT why_line = 'You turn away from pressure sooner.' FROM public.my_play_it_right_homework(pg_temp.p997k('squad-why')))
    AND (SELECT why_line = repeat('Ω', 90) FROM public.my_play_it_right_homework(pg_temp.p997k('kai-why')))
    AND (SELECT count(*) = 2 AND bool_and(why_line IS NULL) FROM (SELECT * FROM public.my_play_it_right_homework(pg_temp.p997k('squad-touch'))
      UNION ALL SELECT * FROM public.my_play_it_right_homework(pg_temp.p997k('squad-blank'))) x),
  '4 Kai reads why it helps on the squad''s and his own, and none where none was sent');
SELECT pg_temp.p997check((SELECT part = 'commit' AND cardinality(moment_ids) = 5 AND why_line IS NULL
    FROM public.my_play_it_right_homework(pg_temp.p997k('squad-old'))), '4 homework from before the topics is still read, with no line');
SELECT public.respond_to_task(pg_temp.p997k('squad-touch'));
SELECT public.respond_to_task(pg_temp.p997k('squad-old'));
SELECT public.respond_to_task(pg_temp.p997k('kai-shoot'));
SELECT pg_temp.p997check((SELECT count(*) FROM public.play_it_right_homework) = 0, '4 a player reads no line from the table');
SELECT pg_temp.p997actor(20);
SELECT pg_temp.p997check((SELECT why_line IS NOT NULL FROM public.my_play_it_right_homework(pg_temp.p997k('squad-why')))
    AND pg_temp.p997refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p997k('kai-why'))),
  '4 Ola reads the squad''s line and never Kai''s own');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997line(who, 'squad-why') AND pg_temp.p997line(who, 'kai-why')) FROM unnest(ARRAY[1, 11, 12, 26, 30]) who),
  '4 the academy, other coaches, another academy''s player and Kai''s parent read no line');
SELECT pg_temp.p997actor(20);
SELECT pg_temp.p997check(pg_temp.p997refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p997k('kai-shoot'))), '4 Ola can''t read Kai''s own');
SELECT pg_temp.p997actor(24);
SELECT pg_temp.p997check(pg_temp.p997refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p997k('squad-touch'))),
  '4 Quinn, waiting for consent, can''t read the squad''s');
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check(pg_temp.p997who(pg_temp.p997k('squad-old')) = 'Kai=done', '4 homework from before the topics still takes Done');
SELECT pg_temp.p997check((SELECT player_name = 'Synthetic Player Kai' FROM public.coach_tasks() WHERE task_id = pg_temp.p997k('kai-shoot'))
    AND pg_temp.p997who(pg_temp.p997k('kai-shoot')) = 'Kai=done', '4 the coach''s Sent names the one player, who answered Done');
SELECT pg_temp.p997actor(22);
SELECT public.undo_task_response(pg_temp.p997k('kai-shoot'));
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check(pg_temp.p997who(pg_temp.p997k('kai-shoot')) = 'none', '4 Done taken back leaves the list');
SELECT pg_temp.p997check(pg_temp.p997who(pg_temp.p997k('squad-touch')) = 'Kai=done'
    AND (SELECT count(*) FROM public.coach_tasks() WHERE title = 'Play It Right: First touch') >= 1, '4 the coach''s Sent lists it, and who answered Done');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997others(who)) FROM unnest(ARRAY[11, 12]) who),
  '4 other coaches read no homework and nobody''s Done');
RESET ROLE;
SELECT pg_temp.p997check((SELECT array_agg(column_name::text ORDER BY ordinal_position) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'play_it_right_homework')
    = ARRAY['id','organization_id','coach_user_id','squad','squad_player_id','part','moment_ids','due_on','created_at','why_line']
    AND (SELECT array_agg(column_name::text ORDER BY ordinal_position) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'play_it_right_played') = ARRAY['user_id','moment_id','played_at']
    AND (SELECT proargnames FROM pg_proc WHERE oid = 'public.my_play_it_right_homework(uuid,uuid)'::regprocedure)
      = ARRAY['p_task_id','p_child','part','moment_ids','why_line'],
  '4 no column anywhere holds an answer: these are all of them');
SET LOCAL ROLE authenticated;

-- ── 5. A player's own best ──────────────────────────────────────────────────
SELECT pg_temp.p997actor(22);
SELECT pg_temp.p997check(public.save_play_it_right_best('tec059', 24) = 24, '5 Kai saves his best');
SELECT pg_temp.p997check((SELECT beaten_on = '{}' FROM public.play_it_right_best WHERE round_id = 'tec059'), '5 a first number beats nothing');
SELECT pg_temp.p997check(public.save_play_it_right_best('tec059', 19) = 24, '5 a lower number answers the best');
SELECT pg_temp.p997check(public.save_play_it_right_best('tec059', 24) = 24, '5 the same number answers the best');
SELECT pg_temp.p997check((SELECT beaten_on = '{}' FROM public.play_it_right_best WHERE round_id = 'tec059'), '5 a lower or the same number beats nothing');
SELECT pg_temp.p997check((SELECT best = 24 FROM public.play_it_right_best WHERE round_id = 'tec059'),
  '5 a lower number never replaces it');
-- Two clocks that are never on the same day (UTC+14 and UTC-11): each beat is dated on the academy's.
RESET ROLE;
ALTER TABLE public.organizations DROP CONSTRAINT organizations_time_zone_supported;
UPDATE public.organizations SET time_zone = 'Pacific/Kiritimati' WHERE id = pg_temp.p997id(100);
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997check(public.save_play_it_right_best('tec059', 30) = 30, '5 saving 30 answers 30');
RESET ROLE;
UPDATE public.organizations SET time_zone = 'Pacific/Pago_Pago' WHERE id = pg_temp.p997id(100);
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997check(public.save_play_it_right_best('tec059', 31) = 31, '5 saving 31 answers 31');
SELECT pg_temp.p997check((SELECT beaten_on = ARRAY[(now() AT TIME ZONE 'Pacific/Kiritimati')::date, (now() AT TIME ZONE 'Pacific/Pago_Pago')::date]
    AND beaten_on[1] <> beaten_on[2] FROM public.play_it_right_best WHERE round_id = 'tec059'),
  '5 each higher number adds one, with its day on the academy''s clock, oldest first');
SELECT pg_temp.p997check((SELECT count(*) = 1 AND max(best) = 31 FROM public.play_it_right_best), '5 a higher one does, in the same row');
SELECT pg_temp.p997check(public.save_play_it_right_best('tec019', 0) = 0 AND public.save_play_it_right_best('tec029', 999) = 999, '5 0 and 999 are numbers too');
SELECT pg_temp.p997check(public.save_play_it_right_best('tec019', 1) = 1, '5 saving 1 answers 1');
SELECT pg_temp.p997check((SELECT array_agg(cardinality(beaten_on) ORDER BY round_id) = ARRAY[1, 0, 2] FROM public.play_it_right_best),
  '5 1 beats a best of 0, and each practice counts its own');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997says(format('SELECT public.save_play_it_right_best(''tec059'', %L)', n)) = 'Enter a number from 0 to 999')
    FROM unnest(ARRAY[-1, 1000, NULL]) n), '5 other numbers are refused');
SELECT pg_temp.p997check((SELECT bool_and(pg_temp.p997says(format('SELECT public.save_play_it_right_best(%L, 5)', id)) = 'This round keeps no best')
    FROM unnest(ARRAY['tec051','c9','tec9','phy149','phy159','att179',NULL]) id), '5 only a practice keeps one, and never a safety topic''s');
SELECT pg_temp.p997check(pg_temp.p997refused(format('INSERT INTO public.play_it_right_best(user_id,round_id,best) VALUES(%L,''tec039'',5)', pg_temp.p997id(22)))
    AND pg_temp.p997refused('UPDATE public.play_it_right_best SET best = 1') AND pg_temp.p997refused('DELETE FROM public.play_it_right_best'),
  '5 the table is written only through the function');
SELECT pg_temp.p997actor(20);
SELECT pg_temp.p997check((SELECT count(*) = 0 FROM public.play_it_right_best), '5 another player reads none');
SELECT pg_temp.p997check(public.save_play_it_right_best('tec059', 7) = 7, '5 saving 7 answers 7');
SELECT pg_temp.p997check((SELECT count(*) = 1 AND max(best) = 7 FROM public.play_it_right_best),
  '5 and keeps their own, apart from Kai''s');
SELECT pg_temp.p997check((SELECT bool_and((pg_temp.p997seen(who)) = 'none, Only a player keeps their own best') FROM unnest(ARRAY[10, 1, 30]) who),
  '5 his coach, the academy and his parent read none and save none');
RESET ROLE;
SELECT pg_temp.p997check((SELECT best = 31 FROM public.play_it_right_best WHERE user_id = pg_temp.p997id(22) AND round_id = 'tec059'), '5 Kai''s stays 31');
SELECT pg_temp.p997check((SELECT array_agg(column_name::text ORDER BY ordinal_position) FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'play_it_right_best') = ARRAY['user_id','round_id','best','updated_at','beaten_on'], '5 no answer and no time is kept');
DELETE FROM auth.users WHERE id = pg_temp.p997id(22);
SELECT pg_temp.p997check(NOT EXISTS (SELECT 1 FROM public.play_it_right_best WHERE user_id = pg_temp.p997id(22)), '5 deleting the account removes them');

-- ── 6. The switch, and who may call ─────────────────────────────────────────
DELETE FROM public.academy_features WHERE organization_id = pg_temp.p997id(100) AND feature = 'tasks';
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997actor(10);
SELECT pg_temp.p997check(pg_temp.p997says(pg_temp.p997send(NULL, 'tec05', pg_temp.p997day(6,2))) = 'Tasks are switched off for your academy', '6 with tasks switched off, nothing is sent');
SELECT pg_temp.p997actor(20);
SELECT pg_temp.p997check(pg_temp.p997refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p997k('squad-touch'))),
  '6 with tasks switched off, a player reads none');
RESET ROLE;
INSERT INTO public.academy_features(organization_id,feature) VALUES (pg_temp.p997id(100),'tasks');
UPDATE public.trak_tasks SET due_at = now() - interval '1 minute' WHERE id = pg_temp.p997k('squad-touch');
SET LOCAL ROLE authenticated;
SELECT pg_temp.p997check(pg_temp.p997refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p997k('squad-touch')))
    AND (SELECT part = 'tec06' FROM public.my_play_it_right_homework(pg_temp.p997k('squad-why'))),
  '6 after its due time homework closes for the player; the rest stays');
RESET ROLE;
SELECT pg_temp.p997check(has_function_privilege('authenticated', 'public.my_play_it_right_homework(uuid,uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.my_play_it_right_homework(uuid,uuid)', 'EXECUTE')
    AND has_table_privilege('authenticated', 'public.play_it_right_homework', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.play_it_right_homework', 'INSERT,UPDATE,DELETE,TRUNCATE')
    AND NOT has_table_privilege('anon', 'public.play_it_right_homework', 'SELECT'),
  '6 signed-in users only read the homework table; a visitor reads neither it nor a homework');
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT pg_temp.p997check(pg_temp.p997refused(pg_temp.p997send(NULL, 'tec05', pg_temp.p997day(6,2)))
    AND pg_temp.p997refused('SELECT public.save_play_it_right_best(''tec059'', 5)') AND pg_temp.p997refused('SELECT 1 FROM public.play_it_right_best'),
  '6 a visitor can''t send, save or read');
RESET ROLE;

DO $$
DECLARE failed text; ran integer;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') FILTER (WHERE NOT ok), count(*) INTO failed, ran FROM pg_temp.p997_results;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Play It Right topics checks failed: %', failed; END IF;
 IF ran <> 74 THEN RAISE EXCEPTION 'Play It Right topics: % checks ran; expected 74', ran; END IF;
END $$;
ROLLBACK;
