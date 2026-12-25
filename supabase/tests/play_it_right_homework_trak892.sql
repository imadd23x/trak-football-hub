-- @trak-suite mode=--play-it-right-homework in-all=true
-- TRAK-892 (B1): Play It Right homework. A coach sends one part's five moments as homework to their squad or one player
-- on it, as a task answered Done. Refused: a squad that isn't the coach's, a player waiting for consent or off the squad,
-- a day in the past, Off the Field to one player, anything but five moments of that part, a third homework in a week
-- (a player's report-day home drills count), the tasks switch off, and anyone but a coach. The player reads their five
-- through their own open task and answers Done; the coach lists what they sent and who answered; nobody else reads
-- anything, and no call is kept anywhere. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing Play It Right homework fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.p892id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98920000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE p892_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON p892_results TO authenticated, anon;
CREATE TEMP TABLE p892_kept(name text PRIMARY KEY, id uuid);
GRANT SELECT, INSERT ON p892_kept TO authenticated, anon;
CREATE FUNCTION pg_temp.p892actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.p892id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.p892check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.p892_results VALUES(label, ok IS TRUE, detail)
$$;
-- True only when the statement fails with exactly this SQLSTATE: a failure for any other reason proves nothing.
CREATE FUNCTION pg_temp.p892refused(statement text, code text DEFAULT '42501') RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
CREATE FUNCTION pg_temp.p892k(name text) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT id FROM pg_temp.p892_kept WHERE p892_kept.name = $1
$$;
-- A day in a week to come: week 0 is next Monday's week (always after today), dow 1 is Monday.
CREATE FUNCTION pg_temp.p892day(week integer, dow integer) RETURNS date LANGUAGE sql STABLE AS $$
 SELECT current_date + (8 - extract(isodow FROM current_date)::integer) + 7 * week + (dow - 1)
$$;
-- A send, as SQL text: squad U16, the player (null for the squad), the part, the due day and the five moments.
CREATE FUNCTION pg_temp.p892send(player integer, part text, due date, moments text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT format('SELECT public.create_play_it_right_homework(%L, %L::uuid, %L, %L::date, %L::text[])',
   'U16', CASE WHEN player IS NULL THEN NULL ELSE pg_temp.p892id(player) END, part, due, moments)
$$;
CREATE FUNCTION pg_temp.p892sent(player integer, part text, due date, moments text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE pg_temp.p892send(player, part, due, moments); RETURN true; END $$;
CREATE FUNCTION pg_temp.p892rows() RETURNS bigint LANGUAGE sql STABLE AS $$
 SELECT (SELECT count(*) FROM public.play_it_right_homework) + (SELECT count(*) FROM public.trak_tasks WHERE source_type = 'play_it_right')
$$;
-- Who answered, as the caller reads it: "Name=answer" in the order returned, or "none".
CREATE FUNCTION pg_temp.p892who(about uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT coalesce(string_agg(replace(a.player_name, 'Synthetic Player ', '') || '=' || a.answer_kind, ', ' ORDER BY a.ord), 'none')
 FROM public.task_answers(about) WITH ORDINALITY a(squad_player_id, player_name, answer_kind, answered_at, time_zone, ord)
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Academy A (100): Coach One (10) has U16: Ola (40, adult, 20), Kai (42, 14, parent 30 consented), Quinn (44, 14,
-- parent 31 hasn't) and Leo (48, adult, 28), whose report-day home drill runs from before week 0 to week 3's Monday.
-- Coach Two (11) is in A with no squad. Academy B (101): Coach Three (12) has U16 with Max (46, adult, 26).
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.p892id(n),'synthetic-'||n||'@pir892.invalid',now() FROM unnest(ARRAY[1,2,10,11,12,20,22,24,26,28,30,31]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.p892id(1),'club','Synthetic Admin A'),(pg_temp.p892id(2),'club','Synthetic Admin B'),
 (pg_temp.p892id(10),'coach','Synthetic Coach One'),(pg_temp.p892id(11),'coach','Synthetic Coach Two'),
 (pg_temp.p892id(12),'coach','Synthetic Coach Three'),
 (pg_temp.p892id(20),'player','Synthetic Player Ola'),(pg_temp.p892id(22),'player','Synthetic Player Kai'),
 (pg_temp.p892id(24),'player','Synthetic Player Quinn'),(pg_temp.p892id(26),'player','Synthetic Player Max'),
 (pg_temp.p892id(28),'player','Synthetic Player Leo'),
 (pg_temp.p892id(30),'parent','Synthetic Parent Kai'),(pg_temp.p892id(31),'parent','Synthetic Parent Quinn');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES
 (pg_temp.p892id(100),pg_temp.p892id(1),'Homework Academy A','P892A1'),(pg_temp.p892id(101),pg_temp.p892id(2),'Homework Academy B','P892B1');
INSERT INTO public.coach_details(user_id,organization_id) VALUES
 (pg_temp.p892id(10),pg_temp.p892id(100)),(pg_temp.p892id(11),pg_temp.p892id(100)),(pg_temp.p892id(12),pg_temp.p892id(101));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES
 (pg_temp.p892id(20), current_date - interval '20 years'),(pg_temp.p892id(22), current_date - interval '14 years'),
 (pg_temp.p892id(24), current_date - interval '14 years'),(pg_temp.p892id(26), current_date - interval '20 years'),
 (pg_temp.p892id(28), current_date - interval '20 years');
INSERT INTO public.player_parent_links(player_user_id,parent_user_id) VALUES
 (pg_temp.p892id(22),pg_temp.p892id(30)),(pg_temp.p892id(24),pg_temp.p892id(31));
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id) VALUES
 (pg_temp.p892id(40),pg_temp.p892id(10),'Synthetic Player Ola','U16',pg_temp.p892id(20)),
 (pg_temp.p892id(42),pg_temp.p892id(10),'Synthetic Player Kai','U16',pg_temp.p892id(22)),
 (pg_temp.p892id(44),pg_temp.p892id(10),'Synthetic Player Quinn','U16',pg_temp.p892id(24)),
 (pg_temp.p892id(48),pg_temp.p892id(10),'Synthetic Player Leo','U16',pg_temp.p892id(28)),
 (pg_temp.p892id(46),pg_temp.p892id(12),'Synthetic Player Max','U16',pg_temp.p892id(26));
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on) VALUES
 (pg_temp.p892id(50),pg_temp.p892id(10),'U16',pg_temp.p892day(-4,1),pg_temp.p892day(8,1));
INSERT INTO public.season_evaluations(id,plan_id,due_on) VALUES (pg_temp.p892id(70),pg_temp.p892id(50),pg_temp.p892day(-1,1));
INSERT INTO public.player_homework(id,squad_player_id,evaluation_id,area,drill,per_week,starts_on,ends_on) VALUES
 (pg_temp.p892id(90),pg_temp.p892id(48),pg_temp.p892id(70),'attitude','att-talk',2,pg_temp.p892day(-1,1),pg_temp.p892day(3,1));
DELETE FROM public.academy_features WHERE feature = 'tasks';
INSERT INTO public.academy_features(organization_id,feature)
 SELECT o, 'tasks' FROM unnest(ARRAY[pg_temp.p892id(100),pg_temp.p892id(101)]) o;
SELECT pg_temp.p892check((SELECT count(*) FROM public.squad_players WHERE coach_user_id = pg_temp.p892id(10)
    AND organization_id = pg_temp.p892id(100) AND status = 'active') = 4,
  '0 CONTROL Coach One''s roster rows carry academy A and are active');
SET LOCAL ROLE authenticated;
SELECT pg_temp.p892actor(30);
SELECT public.record_parental_consent(pg_temp.p892id(22), 'parent', '{"coaching_records":true}'::jsonb, 'synthetic-v1', 'Synthetic disposable consent.');

-- ── 1. Coach One sends; the cap holds ───────────────────────────────────────
SELECT pg_temp.p892actor(10);
INSERT INTO pg_temp.p892_kept SELECT 'squad-att', public.create_play_it_right_homework('U16', NULL, 'attitude', pg_temp.p892day(0,3),
  ARRAY['a1','a2','a4','a5','a7']);
RESET ROLE;
SELECT pg_temp.p892check((SELECT t.source_type = 'play_it_right' AND t.answer_kind = 'done' AND t.squad = 'U16' AND t.squad_player_id IS NULL
    AND t.title = 'Play It Right: Behaviour and attitude' AND t.status = 'open'
    AND t.due_at = (pg_temp.p892day(0,3) + 1)::timestamp AT TIME ZONE trak_private.academy_time_zone(pg_temp.p892id(100))
    AND h.part = 'attitude' AND h.moment_ids = ARRAY['a1','a2','a4','a5','a7'] AND h.due_on = pg_temp.p892day(0,3)
    AND h.coach_user_id = pg_temp.p892id(10) AND h.organization_id = pg_temp.p892id(100)
    FROM public.trak_tasks t JOIN public.play_it_right_homework h ON h.id = t.source_id WHERE t.id = pg_temp.p892k('squad-att')),
  '1 squad homework: a Done task for U16 whose source is the homework row, due by the end of the day on the academy''s clock');
SET LOCAL ROLE authenticated;
SELECT pg_temp.p892actor(10);
INSERT INTO pg_temp.p892_kept SELECT 'squad-off', public.create_play_it_right_homework(' U16 ', NULL, 'off', pg_temp.p892day(0,5),
  ARRAY['o1','o2','o4','o5','o7']);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'match', pg_temp.p892day(0,7), '{m1,m2,m3,m4,m5}')),
  '1 a third squad homework in the same week is refused');
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(42, 'commit', pg_temp.p892day(0,2), '{c1,c2,c4,c5,c7}')),
  '1 a player with the squad''s two that week gets no homework of their own');
INSERT INTO pg_temp.p892_kept SELECT 'kai-commit', public.create_play_it_right_homework('U16', pg_temp.p892id(42), 'commit', pg_temp.p892day(1,4),
  ARRAY['c1','c2','c4','c5','c7']);
INSERT INTO pg_temp.p892_kept SELECT 'squad-match', public.create_play_it_right_homework('U16', NULL, 'match', pg_temp.p892day(1,1),
  ARRAY['m1','m2','m3','m5','m6']);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(42, 'sport', pg_temp.p892day(1,6), '{s1,s2,s4,s5,s7}')),
  '1 the squad''s one and a player''s own make two: a third for that player is refused');
SELECT pg_temp.p892check(pg_temp.p892sent(40, 'sport', pg_temp.p892day(2,2), '{s1,s2,s4,s5,s7}')
    AND pg_temp.p892sent(40, 'train', pg_temp.p892day(2,3), '{t1,t2,t4,t5,t7}')
    AND pg_temp.p892refused(pg_temp.p892send(40, 'commit', pg_temp.p892day(2,7), '{c8,c10,c11,c13,c14}')),
  '1 a player with no home drill gets two of their own in a week, and the third is refused');
SELECT pg_temp.p892check(pg_temp.p892sent(48, 'sport', pg_temp.p892day(2,2), '{s1,s2,s4,s5,s7}')
    AND pg_temp.p892refused(pg_temp.p892send(48, 'train', pg_temp.p892day(2,3), '{t1,t2,t4,t5,t7}')),
  '1 a report-day home drill running that week counts: one Play It Right homework makes two');
SELECT pg_temp.p892check(pg_temp.p892sent(48, 'train', pg_temp.p892day(3,2), '{t1,t2,t4,t5,t7}')
    AND pg_temp.p892sent(48, 'commit', pg_temp.p892day(3,3), '{c1,c2,c4,c5,c7}'),
  '1 the week the home drill has ended in, it no longer counts');

-- ── 2. What is refused, and nothing is kept ─────────────────────────────────
RESET ROLE;
CREATE TEMP TABLE p892_count AS SELECT pg_temp.p892rows() AS n;
SET LOCAL ROLE authenticated;
SELECT pg_temp.p892actor(10);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(44, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 a player waiting for consent is refused');
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(46, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 a player on another coach''s squad is refused');
SELECT pg_temp.p892check(pg_temp.p892refused(format('SELECT public.create_play_it_right_homework(%L, NULL, %L, %L::date, %L::text[])',
    'U18', 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 a squad the coach doesn''t have is refused');
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', current_date - 2, '{c1,c2,c4,c5,c7}')),
  '2 a due day in the past is refused');
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(40, 'off', pg_temp.p892day(4,2), '{o1,o2,o4,o5,o7}')),
  '2 Off the Field to one player is refused');
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'technical', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, NULL, pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 a part that isn''t one of the six is refused');
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7,c8}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c5}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,a7}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c0,c1,c2,c4,c5}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c100}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,NULL}'))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), NULL))
    AND pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{{c1,c2,c4,c5,c7},{c8,c10,c11,c13,c14}}')),
  '2 anything but five different moments of that part is refused');
SELECT pg_temp.p892actor(11);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 another coach in the academy can''t send to the squad');
SELECT pg_temp.p892actor(12);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(42, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 a coach in another academy can''t send to Coach One''s player');
SELECT pg_temp.p892actor(20);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 a player can''t send homework');
SELECT pg_temp.p892actor(30);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(42, 'commit', pg_temp.p892day(4,2), '{c1,c2,c4,c5,c7}')),
  '2 a parent can''t send homework');
RESET ROLE;
SELECT pg_temp.p892check(pg_temp.p892rows() = (SELECT n FROM pg_temp.p892_count),
  '2 nothing is left behind by a refused send');
SET LOCAL ROLE authenticated;

-- ── 3. The player reads their five ──────────────────────────────────────────
SELECT pg_temp.p892actor(22);
SELECT pg_temp.p892check((SELECT part = 'commit' AND moment_ids = ARRAY['c1','c2','c4','c5','c7']
    FROM public.my_play_it_right_homework(pg_temp.p892k('kai-commit'))),
  '3 Kai reads his own homework: the part and the five, in the order sent');
SELECT pg_temp.p892check((SELECT part = 'attitude' AND moment_ids = ARRAY['a1','a2','a4','a5','a7']
    FROM public.my_play_it_right_homework(pg_temp.p892k('squad-att'))),
  '3 Kai reads the squad''s homework');
SELECT pg_temp.p892check((SELECT count(*) FROM public.my_tasks() m WHERE m.source_type = 'play_it_right' AND m.answer_kind = 'done'
    AND NOT m.answered AND m.source_id IS NOT NULL) = 4,
  '3 Kai''s tasks list his four: the squad''s three and his own, each asking for Done');
SELECT pg_temp.p892check((SELECT count(*) FROM public.play_it_right_homework) = 0,
  '3 a player reads no homework rows directly');
SELECT pg_temp.p892actor(20);
SELECT pg_temp.p892check(pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p892k('kai-commit'))),
  '3 Ola can''t read Kai''s own homework');
SELECT pg_temp.p892actor(24);
SELECT pg_temp.p892check(pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p892k('squad-att'))),
  '3 Quinn, waiting for consent, can''t read the squad''s homework');
SELECT pg_temp.p892actor(30);
SELECT pg_temp.p892check(pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p892k('kai-commit')))
    AND pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L, %L)', pg_temp.p892k('kai-commit'), pg_temp.p892id(22)))
    AND (SELECT count(*) FROM public.play_it_right_homework) = 0,
  '3 Kai''s parent reads nothing of it');
SELECT pg_temp.p892actor(10);
SELECT pg_temp.p892check(pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p892k('kai-commit'))),
  '3 the coach doesn''t read it as a player would');

-- ── 4. Done, and the coach's lists ──────────────────────────────────────────
SELECT pg_temp.p892actor(22);
SELECT public.respond_to_task(pg_temp.p892k('squad-att'));
SELECT public.respond_to_task(pg_temp.p892k('kai-commit'));
SELECT pg_temp.p892check((SELECT answered FROM public.my_tasks() WHERE task_id = pg_temp.p892k('squad-att'))
    AND (SELECT answered FROM public.my_tasks() WHERE task_id = pg_temp.p892k('kai-commit')),
  '4 Kai answers Done on both');
SELECT pg_temp.p892actor(20);
SELECT public.respond_to_task(pg_temp.p892k('squad-att'));
SELECT pg_temp.p892actor(10);
SELECT pg_temp.p892check(pg_temp.p892who(pg_temp.p892k('squad-att')) IN ('Ola=done, Kai=done', 'Kai=done, Ola=done')
    AND pg_temp.p892who(pg_temp.p892k('kai-commit')) = 'Kai=done' AND pg_temp.p892who(pg_temp.p892k('squad-off')) = 'none',
  '4 the coach reads who answered Done, by name', pg_temp.p892who(pg_temp.p892k('squad-att')));
SELECT pg_temp.p892check((SELECT count(*) FROM public.coach_tasks() c WHERE c.title LIKE 'Play It Right: %') = 9
    AND (SELECT c.player_name FROM public.coach_tasks() c WHERE c.task_id = pg_temp.p892k('kai-commit')) = 'Synthetic Player Kai',
  '4 Sent lists every Play It Right homework the coach sent, a player''s with their name',
  (SELECT string_agg(coalesce(c.player_name, 'squad') || ':' || c.title, '; ') FROM public.coach_tasks() c));
SELECT pg_temp.p892check((SELECT count(*) FROM public.play_it_right_homework) = 9
    AND (SELECT count(*) FROM public.play_it_right_homework WHERE squad_player_id = pg_temp.p892id(42)) = 1,
  '4 the coach reads the homework they sent, with the five moments of each');
SELECT pg_temp.p892actor(22);
SELECT public.undo_task_response(pg_temp.p892k('kai-commit'));
SELECT pg_temp.p892actor(10);
SELECT pg_temp.p892check(pg_temp.p892who(pg_temp.p892k('kai-commit')) = 'none',
  '4 Done taken back leaves the list');
SELECT pg_temp.p892actor(11);
SELECT pg_temp.p892check((SELECT count(*) FROM public.play_it_right_homework) = 0 AND pg_temp.p892who(pg_temp.p892k('squad-att')) = 'none',
  '4 another coach in the academy reads none of it');
SELECT pg_temp.p892actor(12);
SELECT pg_temp.p892check((SELECT count(*) FROM public.play_it_right_homework) = 0 AND pg_temp.p892who(pg_temp.p892k('squad-att')) = 'none',
  '4 a coach in another academy reads none of it');

-- ── 5. No call is kept, and the coach never reads one ───────────────────────
SELECT pg_temp.p892actor(22);
INSERT INTO public.play_it_right_played(moment_id) VALUES ('c1');
SELECT pg_temp.p892check((SELECT count(*) FROM public.play_it_right_played) = 1, '5 CONTROL Kai''s played moment is saved for him');
SELECT pg_temp.p892actor(10);
SELECT pg_temp.p892check((SELECT count(*) FROM public.play_it_right_played) = 0, '5 the coach reads none of what Kai played');
RESET ROLE;
SELECT pg_temp.p892check((SELECT array_agg(column_name::text ORDER BY ordinal_position) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'play_it_right_homework')
    = ARRAY['id','organization_id','coach_user_id','squad','squad_player_id','part','moment_ids','due_on','created_at','why_line']
    AND (SELECT array_agg(column_name::text ORDER BY ordinal_position) FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'play_it_right_played') = ARRAY['user_id','moment_id','played_at']
    AND (SELECT proargnames FROM pg_proc WHERE oid = 'public.my_play_it_right_homework(uuid,uuid)'::regprocedure)
      = ARRAY['p_task_id','p_child','part','moment_ids','why_line'],
  '5 no column anywhere holds a call: these are all of them');

-- ── 6. The switch, and who may call ─────────────────────────────────────────
DELETE FROM public.academy_features WHERE organization_id = pg_temp.p892id(100) AND feature = 'tasks';
SET LOCAL ROLE authenticated;
SELECT pg_temp.p892actor(10);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(5,2), '{c1,c2,c4,c5,c7}'))
    AND (SELECT count(*) FROM public.coach_tasks()) = 0,
  '6 with the tasks switch off, nothing is sent and Sent is empty');
SELECT pg_temp.p892actor(22);
SELECT pg_temp.p892check(pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p892k('squad-att'))),
  '6 with the switch off, the player reads nothing');
RESET ROLE;
UPDATE public.trak_tasks SET due_at = now() - interval '1 minute' WHERE id = pg_temp.p892k('squad-match');
INSERT INTO public.academy_features(organization_id,feature) VALUES (pg_temp.p892id(100),'tasks');
SET LOCAL ROLE authenticated;
SELECT pg_temp.p892actor(22);
SELECT pg_temp.p892check(pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p892k('squad-match')))
    AND (SELECT part = 'attitude' FROM public.my_play_it_right_homework(pg_temp.p892k('squad-att'))),
  '6 after its due time the homework closes for the player; the rest stays');
RESET ROLE;
SELECT pg_temp.p892check(has_function_privilege('authenticated', 'public.create_play_it_right_homework(text,uuid,text,date,text[])', 'EXECUTE')
    AND has_function_privilege('authenticated', 'public.my_play_it_right_homework(uuid,uuid)', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.create_play_it_right_homework(text,uuid,text,date,text[])', 'EXECUTE')
    AND NOT has_function_privilege('anon', 'public.my_play_it_right_homework(uuid,uuid)', 'EXECUTE')
    AND has_table_privilege('authenticated', 'public.play_it_right_homework', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.play_it_right_homework', 'INSERT,UPDATE,DELETE,TRUNCATE')
    AND NOT has_table_privilege('anon', 'public.play_it_right_homework', 'SELECT'),
  '6 signed-in users may call both and only read the table; a visitor may do neither');
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT pg_temp.p892check(pg_temp.p892refused(pg_temp.p892send(NULL, 'commit', pg_temp.p892day(5,2), '{c1,c2,c4,c5,c7}'))
    AND pg_temp.p892refused(format('SELECT * FROM public.my_play_it_right_homework(%L)', pg_temp.p892k('squad-att')))
    AND pg_temp.p892refused('SELECT 1 FROM public.play_it_right_homework'),
  '6 a visitor who isn''t signed in can''t call them or read the table');
RESET ROLE;

DO $$
DECLARE failed text;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') INTO failed FROM pg_temp.p892_results WHERE NOT ok;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Play It Right homework checks failed: %', failed; END IF;
 IF (SELECT count(*) FROM pg_temp.p892_results) < 42 THEN RAISE EXCEPTION 'Play It Right homework: only % checks ran', (SELECT count(*) FROM pg_temp.p892_results); END IF;
END $$;
ROLLBACK;
