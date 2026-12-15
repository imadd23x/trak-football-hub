-- @trak-suite mode=--coach-own-homework in-all=true
-- TRAK-841 (Coach fixes 2/6): on report day the coach can give their own homework for a band rated low, as well as one
-- of the set drills: a name (up to 60 characters) and what to do (up to 500), 1 to 3 times a week, to the next report
-- day. A homework is a set drill or the coach's own, never both. The report sent keeps the coach's words, the next
-- report names it, the player reads it and marks it done, and the export has it. Synthetic fixtures; the suite rolls back.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
DO $$ BEGIN
 IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
  RAISE EXCEPTION 'Refusing homework fixtures outside disposable harness';
 END IF;
END $$;
CREATE FUNCTION pg_temp.hw841id(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
 SELECT ('98410000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
CREATE TEMP TABLE hw841_results(label text, ok boolean, detail text);
GRANT SELECT, INSERT ON hw841_results TO authenticated, anon;
CREATE TEMP TABLE hw841_kept(name text PRIMARY KEY, body jsonb);
GRANT SELECT, INSERT ON hw841_kept TO authenticated, anon;
CREATE FUNCTION pg_temp.hw841actor(n integer) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claims',jsonb_build_object('role','authenticated','sub',pg_temp.hw841id(n))::text,true)::text
$$;
CREATE FUNCTION pg_temp.hw841check(ok boolean, label text, detail text DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
 INSERT INTO pg_temp.hw841_results VALUES(label, ok IS TRUE, detail)
$$;
CREATE FUNCTION pg_temp.hw841refused(statement text, code text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE st text;
BEGIN
 BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN st := SQLSTATE; END;
 RETURN st IS NOT DISTINCT FROM code;
END $$;
CREATE FUNCTION pg_temp.hw841kept(name text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT body FROM pg_temp.hw841_kept WHERE hw841_kept.name = $1
$$;
-- Bukayo's ratings on report day: Technical 3 and Attitude 2 are low, Tactical 7 and Physical 8 are not.
CREATE FUNCTION pg_temp.hw841rated() RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_array(jsonb_build_object('squad_player_id', pg_temp.hw841id(40), 'technical', 3, 'tactical', 7,
   'physical', 8, 'attitude', 2, 'scale', 'bands'))
$$;
CREATE FUNCTION pg_temp.hw841publish(homework jsonb) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT format('SELECT public.publish_evaluation_with_objectives(%L, %L, %L, %L)', pg_temp.hw841id(50), current_date - 8,
   pg_temp.hw841rated(), jsonb_build_array(jsonb_build_object('squad_player_id', pg_temp.hw841id(40), 'progress', '[]'::jsonb,
     'add', '[]'::jsonb, 'homework', homework)))
$$;

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Academy (100) with the season plan and idp on. Coach Mikel (10), U16: Bukayo (40, adult player 20). The season began
-- 50 days ago and ends in 76; its reports come every six weeks, counted back from its end: 8 days ago, in 34 and in 76.
INSERT INTO auth.users(id,email,email_confirmed_at)
 SELECT pg_temp.hw841id(n),'synthetic-'||n||'@homework841.invalid',now() FROM unnest(ARRAY[1,10,20]) n;
INSERT INTO public.profiles(user_id,role,full_name) VALUES
 (pg_temp.hw841id(1),'club','Synthetic Admin'),(pg_temp.hw841id(10),'coach','Synthetic Coach Mikel'),
 (pg_temp.hw841id(20),'player','Synthetic Player Bukayo');
INSERT INTO public.organizations(id,admin_user_id,name,join_code) VALUES (pg_temp.hw841id(100),pg_temp.hw841id(1),'Own Homework Academy','HW841N');
INSERT INTO public.coach_details(user_id,organization_id) VALUES (pg_temp.hw841id(10),pg_temp.hw841id(100));
INSERT INTO public.player_details(user_id,date_of_birth) VALUES (pg_temp.hw841id(20), current_date - interval '20 years');
INSERT INTO public.squad_players(id,coach_user_id,player_name,age_group,linked_player_id,position,created_at) VALUES
 (pg_temp.hw841id(40),pg_temp.hw841id(10),'Synthetic Player Bukayo','U16',pg_temp.hw841id(20),'Attacker',now() - interval '90 days');
INSERT INTO public.academy_features(organization_id,feature) VALUES(pg_temp.hw841id(100),'season_plan'),(pg_temp.hw841id(100),'idp') ON CONFLICT DO NOTHING;
INSERT INTO public.season_plans(id,coach_user_id,squad,starts_on,ends_on,eval_every) VALUES
 (pg_temp.hw841id(50),pg_temp.hw841id(10),'U16',current_date - 50,current_date + 76,'6w');
UPDATE public.season_plans SET shared_at = now() - interval '45 days', last_shared_at = now() - interval '45 days' WHERE id = pg_temp.hw841id(50);

-- ── 1. What the coach may send ──────────────────────────────────────────────
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw841actor(10);
SELECT pg_temp.hw841check(pg_temp.hw841refused(pg_temp.hw841publish('[{"area": "attitude", "title": "Talk to your teammates", "per_week": 2}]'), '22023'), '1 refused: a name with no words');
SELECT pg_temp.hw841check(pg_temp.hw841refused(pg_temp.hw841publish('[{"area": "attitude", "steps": "Say one good thing after each drill.", "per_week": 2}]'), '22023'), '1 refused: words with no name');
SELECT pg_temp.hw841check(pg_temp.hw841refused(pg_temp.hw841publish('[{"area": "attitude", "title": "   ", "steps": "Say one good thing.", "per_week": 2}]'), '22023'), '1 refused: a blank name');
SELECT pg_temp.hw841check(pg_temp.hw841refused(pg_temp.hw841publish('[{"area": "attitude", "title": "Talk", "steps": "  ", "per_week": 2}]'), '22023'), '1 refused: blank words');
SELECT pg_temp.hw841check(pg_temp.hw841refused(pg_temp.hw841publish('[{"area": "attitude", "title": 7, "steps": "Say one good thing.", "per_week": 2}]'), '22023'), '1 refused: a name that is not text');
SELECT pg_temp.hw841check(pg_temp.hw841refused(pg_temp.hw841publish('[{"area": "technical", "drill": "wall-passes", "title": "Wall passes", "steps": "Pass.", "per_week": 2}]'), '22023'), '1 refused: a set drill with a name too');
SELECT pg_temp.hw841check(
  pg_temp.hw841refused(pg_temp.hw841publish(jsonb_build_array(jsonb_build_object('area', 'attitude', 'title', repeat('n', 61),
    'steps', 'Say one good thing.', 'per_week', 2))), '22023')
  AND pg_temp.hw841refused(pg_temp.hw841publish(jsonb_build_array(jsonb_build_object('area', 'attitude', 'title', 'Talk',
    'steps', repeat('s', 501), 'per_week', 2))), '22023'),
  '1 a name up to 60 characters, what to do up to 500');
SELECT pg_temp.hw841check(pg_temp.hw841refused(pg_temp.hw841publish(
    '[{"area": "tactical", "title": "Watch a match", "steps": "Watch the full-backs.", "per_week": 1}]'), '22023'),
  '1 own homework only for a band rated low, as a set drill: Tactical 7 is refused');
SELECT pg_temp.hw841check((SELECT count(*) FROM public.player_homework) = 0, '1 nothing refused left any homework behind');

-- ── 2. Sent: a set drill and the coach's own, side by side ──────────────────
INSERT INTO pg_temp.hw841_kept SELECT 'sent', public.publish_evaluation_with_objectives(pg_temp.hw841id(50), current_date - 8,
  pg_temp.hw841rated(), jsonb_build_array(jsonb_build_object('squad_player_id', pg_temp.hw841id(40), 'progress', '[]'::jsonb,
    'add', '[]'::jsonb, 'homework', '[{"area": "technical", "drill": "wall-passes", "per_week": 2},
      {"area": "attitude", "title": "  Talk to your teammates  ", "steps": " Say one good thing to a teammate after each drill. ", "per_week": 3}]'::jsonb)));
RESET ROLE;
SELECT pg_temp.hw841check((SELECT string_agg(h.area || ':' || coalesce(h.drill, '-') || ':' || coalesce(h.title, '-') || ':' || coalesce(h.steps, '-')
      || ':' || h.per_week, ' | ' ORDER BY h.area) FROM public.player_homework h
    WHERE h.squad_player_id = pg_temp.hw841id(40) AND h.starts_on = current_date - 8 AND h.ends_on = current_date + 34)
    = 'attitude:-:Talk to your teammates:Say one good thing to a teammate after each drill.:3 | technical:wall-passes:-:-:2',
  '2 the set drill and the coach''s own are given, the coach''s words trimmed');
SELECT pg_temp.hw841check(pg_temp.hw841refused(format('INSERT INTO public.player_homework(squad_player_id,evaluation_id,area,drill,title,steps,per_week,starts_on,ends_on)
    VALUES (%L,%L,''physical'',''skipping'',''Skip'',''Skip.'',1,current_date,current_date + 7)', pg_temp.hw841id(40),
    pg_temp.hw841kept('sent') ->> 'evaluation_id'), '23514')
  AND pg_temp.hw841refused(format('INSERT INTO public.player_homework(squad_player_id,evaluation_id,area,per_week,starts_on,ends_on)
    VALUES (%L,%L,''physical'',1,current_date,current_date + 7)', pg_temp.hw841id(40), pg_temp.hw841kept('sent') ->> 'evaluation_id'), '23514'),
  '2 the table keeps a homework to a set drill or the coach''s own, never both or neither');
SELECT pg_temp.hw841check((SELECT r.report -> 'homework' FROM public.report_for_player r
    WHERE r.squad_player_id = pg_temp.hw841id(40) AND r.evaluation_id = (pg_temp.hw841kept('sent') ->> 'evaluation_id')::uuid)
    @> '[{"area": "attitude", "drill": null,
      "title": "Talk to your teammates", "steps": "Say one good thing to a teammate after each drill."},
      {"area": "technical", "drill": "wall-passes", "title": null}]',
  '2 the report sent keeps the coach''s words');

-- ── 3. The player reads and marks it; the next report names it ──────────────
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw841actor(20);
SELECT pg_temp.hw841check((SELECT title || ' / ' || steps FROM public.player_homework WHERE area = 'attitude')
    = 'Talk to your teammates / Say one good thing to a teammate after each drill.',
  '3 the player reads the coach''s name and words');
SELECT pg_temp.hw841check(public.mark_homework_done((SELECT id FROM public.player_homework WHERE area = 'attitude')) = 1,
  '3 the player marks it done');
RESET ROLE;
SELECT pg_temp.hw841check(trak_private.player_report(pg_temp.hw841id(40), current_date + 34, current_date - 8) -> 'last_homework'
    @> '[{"area": "attitude", "title": "Talk to your teammates", "done": 1}]',
  '3 the next report names the coach''s own homework and how much was done');
SET LOCAL ROLE authenticated;
SELECT pg_temp.hw841actor(20);
SELECT pg_temp.hw841check(public.export_my_account() -> 'homework' @> '[{"area": "attitude", "title": "Talk to your teammates"}]',
  '3 the player''s export has it');
RESET ROLE;

DO $$
DECLARE failed text;
BEGIN
 SELECT string_agg(label || coalesce(' [' || detail || ']', ''), '; ') INTO failed FROM pg_temp.hw841_results WHERE NOT ok;
 IF failed IS NOT NULL THEN RAISE EXCEPTION 'Own homework checks failed: %', failed; END IF;
 IF (SELECT count(*) FROM pg_temp.hw841_results) < 16 THEN RAISE EXCEPTION 'Own homework: only % checks ran', (SELECT count(*) FROM pg_temp.hw841_results); END IF;
END $$;
ROLLBACK;
