-- @trak-suite mode=--pilot-j7-review in-all=true
-- ============================================================
-- J7 (TRAK-10): assessments per coach this week, counted from the assessments
-- themselves (TRAK-1043: Trak keeps no usage records, so nothing else feeds it).
--
-- Every number the report must NOT count has a decoy here, next to one that
-- must count, so each exclusion can fail:
--   * a synthetic (Rehearsal FC) coach inside the pilot academy;
--   * a real coach in another academy;
--   * last week's work.
-- The pilot coach who did nothing must still appear, with 0.
-- Families given their child's report: family_report_count_trak1043.sql.
-- ============================================================
BEGIN;

DO $test$
BEGIN
  IF current_setting('trak.test_database', true) IS DISTINCT FROM 'disposable' THEN
    RAISE EXCEPTION 'Refusing J7 fixtures outside the disposable test harness';
  END IF;
END;
$test$;

CREATE FUNCTION pg_temp.jid(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $test$
  SELECT ('07000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid;
$test$;

CREATE FUNCTION pg_temp.assert_true(ok boolean, description text)
RETURNS void LANGUAGE plpgsql AS $test$
BEGIN
  IF ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Assertion failed: %', description;
  END IF;
END;
$test$;

CREATE FUNCTION pg_temp.metric(m text, who uuid DEFAULT NULL) RETURNS bigint
LANGUAGE sql AS $test$
  SELECT value FROM public.pilot_j7_this_week
  WHERE metric = m AND coach_user_id IS NOT DISTINCT FROM who;
$test$;

-- ── Fixture ─────────────────────────────────────────────────
-- Real-looking domains for the people who must count; the synthetic coach is
-- on Rehearsal FC's domain.
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (pg_temp.jid(1),  'alex.coach@j7academy.org',      now()),  -- pilot coach, busy
  (pg_temp.jid(2),  'zoe.coach@j7academy.org',       now()),  -- pilot coach, idle
  (pg_temp.jid(3),  'coach.u15@rehearsal.trak.test', now()),  -- synthetic, in the pilot academy (TRAK-89)
  (pg_temp.jid(4),  'ben.coach@otheracademy.org',    now()),  -- real, other academy
  (pg_temp.jid(11), 'child.one@j7family.org',        now()),
  (pg_temp.jid(12), 'child.two@j7family.org',        now()),
  (pg_temp.jid(21), 'parent.one@j7family.org',       now()),  -- linked to child one
  (pg_temp.jid(22), 'parent.stranger@j7family.org',  now()),  -- linked to nobody here
  (pg_temp.jid(31), 'admin@j7academy.org',           now());

INSERT INTO public.profiles (user_id, role, full_name) VALUES
  (pg_temp.jid(1),  'coach',  'Alex Coach'),
  (pg_temp.jid(2),  'coach',  'Zoe Coach'),
  (pg_temp.jid(3),  'coach',  'Rehearsal Coach'),
  (pg_temp.jid(4),  'coach',  'Ben Coach'),
  (pg_temp.jid(11), 'player', 'Child One'),
  (pg_temp.jid(12), 'player', 'Child Two'),
  (pg_temp.jid(21), 'parent', 'Parent One'),
  (pg_temp.jid(22), 'parent', 'Parent Stranger'),
  (pg_temp.jid(31), 'club',   'Admin');

INSERT INTO public.organizations (id, admin_user_id, name, join_code) VALUES
  (pg_temp.jid(101), pg_temp.jid(31), 'J7 Academy',    'J7-PILOT'),
  (pg_temp.jid(102), pg_temp.jid(31), 'Other Academy', 'J7-OTHER');

INSERT INTO public.coach_details (user_id, organization_id) VALUES
  (pg_temp.jid(1), pg_temp.jid(101)),
  (pg_temp.jid(2), pg_temp.jid(101)),
  (pg_temp.jid(3), pg_temp.jid(101)),
  (pg_temp.jid(4), pg_temp.jid(102));

INSERT INTO public.squad_players (id, coach_user_id, player_name, linked_player_id) VALUES
  (pg_temp.jid(201), pg_temp.jid(1), 'Child One', pg_temp.jid(11)),
  (pg_temp.jid(202), pg_temp.jid(1), 'Child Two', pg_temp.jid(12)),
  (pg_temp.jid(203), pg_temp.jid(3), 'Rehearsal Child', NULL),
  (pg_temp.jid(204), pg_temp.jid(4), 'Other Child', NULL);

INSERT INTO public.player_parent_links (player_user_id, parent_user_id)
VALUES (pg_temp.jid(11), pg_temp.jid(21));

INSERT INTO public.coach_assessments (id, squad_player_id, coach_user_id, created_at) VALUES
  (pg_temp.jid(301), pg_temp.jid(201), pg_temp.jid(1), now()),                      -- child one
  (pg_temp.jid(302), pg_temp.jid(202), pg_temp.jid(1), now()),                      -- child two
  (pg_temp.jid(303), pg_temp.jid(201), pg_temp.jid(1), now() - interval '8 days'),  -- child one, last week
  (pg_temp.jid(304), pg_temp.jid(203), pg_temp.jid(3), now()),                      -- the synthetic coach's
  (pg_temp.jid(305), pg_temp.jid(204), pg_temp.jid(4), now());                      -- the other academy's
-- An edit is the same assessment.
UPDATE public.coach_assessments SET work_rate = 6 WHERE id = pg_temp.jid(301);

UPDATE public.pilot_config
   SET org_id = pg_temp.jid(101), starts_on = current_date, weeks = 8, count_synthetic = false
 WHERE id;

-- Reports run as service_role, the operator workflow (docs/pilot-runbook.md).
SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

-- ── A. The answer ───────────────────────────────────────────
SELECT pg_temp.assert_true(pg_temp.metric('assessments', pg_temp.jid(1)) = 2,
  'A1: Alex made 2 assessments this week (one edited counts once)');
SELECT pg_temp.assert_true(pg_temp.metric('assessments', pg_temp.jid(2)) = 0,
  'A2: the idle pilot coach is listed with 0, not missing');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.pilot_j7_this_week) = 2
  AND (SELECT bool_and(week = public.pilot_week(now()) AND metric = 'assessments') FROM public.pilot_j7_this_week),
  'A3: exactly two rows, both for the current pilot week: Alex and Zoe. No count of opens');

-- ── B. Each exclusion, named ────────────────────────────────
SELECT pg_temp.assert_true(
  NOT EXISTS (SELECT 1 FROM public.pilot_j7_this_week WHERE coach_user_id IN (pg_temp.jid(3), pg_temp.jid(4))),
  'B1: neither the synthetic coach nor the other academy''s coach is listed');
SELECT pg_temp.assert_true(
  NOT EXISTS (SELECT 1 FROM public.pilot_j7_assessments WHERE assessment_id IN (pg_temp.jid(304), pg_temp.jid(305))),
  'B2: their assessments are not counted');
SELECT pg_temp.assert_true(
  (SELECT week FROM public.pilot_j7_assessments WHERE assessment_id = pg_temp.jid(303)) < public.pilot_week(now()),
  'B3: last week''s assessment is counted in its own week, not this one');

-- ── C. The switches ─────────────────────────────────────────
-- The rehearsal switch brings the synthetic coach in, and only them.
RESET ROLE;
UPDATE public.pilot_config SET count_synthetic = true WHERE id;
SET LOCAL ROLE service_role;
SELECT pg_temp.assert_true(pg_temp.metric('assessments', pg_temp.jid(3)) = 1
  AND pg_temp.metric('assessments', pg_temp.jid(1)) = 2
  AND NOT EXISTS (SELECT 1 FROM public.pilot_j7_this_week WHERE coach_user_id = pg_temp.jid(4)),
  'C1: count_synthetic = true (rehearsal) counts the synthetic coach, still not the other academy');

-- No academy configured: every academy counts, synthetic still excluded.
RESET ROLE;
UPDATE public.pilot_config SET count_synthetic = false, org_id = NULL WHERE id;
SET LOCAL ROLE service_role;
SELECT pg_temp.assert_true(pg_temp.metric('assessments', pg_temp.jid(4)) = 1
  AND NOT EXISTS (SELECT 1 FROM public.pilot_j7_this_week WHERE coach_user_id = pg_temp.jid(3)),
  'C2: with no pilot academy set, the other academy counts and the synthetic coach still does not');

RESET ROLE;
UPDATE public.pilot_config SET org_id = pg_temp.jid(101) WHERE id;

-- ── D. Reports are for the operator only ────────────────────
DO $test$
DECLARE actor record; report text; denied boolean;
BEGIN
  FOR actor IN SELECT * FROM (VALUES ('anon', NULL::integer), ('authenticated', 1), ('authenticated', 21)) AS a(db_role, n) LOOP
    EXECUTE format('SET LOCAL ROLE %I', actor.db_role);
    PERFORM set_config('request.jwt.claims',
      jsonb_build_object('role', actor.db_role, 'sub', pg_temp.jid(actor.n))::text, true);
    FOREACH report IN ARRAY ARRAY['pilot_j7_this_week', 'pilot_j7_assessments'] LOOP
      BEGIN
        EXECUTE format('SELECT count(*) FROM public.%I', report);
        denied := false;
      EXCEPTION WHEN insufficient_privilege THEN denied := true;
      END;
      IF NOT denied THEN
        RAISE EXCEPTION 'Assertion failed: D1: % (user %) can read %', actor.db_role, actor.n, report;
      END IF;
    END LOOP;
    BEGIN
      PERFORM count(*) FROM public.pilot_synthetic_user_ids();
      denied := false;
    EXCEPTION WHEN insufficient_privilege THEN denied := true;
    END;
    IF NOT denied THEN
      RAISE EXCEPTION 'Assertion failed: D2: % can list synthetic account ids', actor.db_role;
    END IF;
    RESET ROLE;
  END LOOP;
END;
$test$;

SELECT pg_temp.assert_true(
  has_table_privilege('service_role', 'public.pilot_j7_this_week', 'SELECT')
  AND NOT has_table_privilege('service_role', 'public.pilot_j7_this_week', 'INSERT,UPDATE,DELETE,TRUNCATE'),
  'D3: service_role reads the report and cannot write through it');

-- ── E. A username child is as synthetic as the guardian who made it (TRAK-108)
-- A guardian-made login (TRAK-84) lives at @child.trakfootball.com, which is
-- no test domain. Run 4 (4 Oct): a .test family's three children counted as
-- real. The binding trigger is deferred to COMMIT, so this file's ROLLBACK
-- never runs it. D left a signed-in user's claims behind; fixtures run as none.
SELECT set_config('request.jwt.claims', '', true);
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  (pg_temp.jid(23), 'guardian.r4@rehearsal.trak.test',    now()),  -- synthetic guardian
  (pg_temp.jid(13), 'synthkid7@child.trakfootball.com',   now()),  -- made by the synthetic guardian
  (pg_temp.jid(14), 'realkid7@child.trakfootball.com',    now()),  -- made by real parent one
  (pg_temp.jid(15), 'orphankid7@child.trakfootball.com',  now());  -- its guardian's account is gone
INSERT INTO public.squad_players (id, coach_user_id, player_name, linked_player_id) VALUES
  (pg_temp.jid(205), pg_temp.jid(1), 'Synth Kid',  pg_temp.jid(13)),
  (pg_temp.jid(206), pg_temp.jid(1), 'Real Kid',   pg_temp.jid(14)),
  (pg_temp.jid(207), pg_temp.jid(1), 'Orphan Kid', pg_temp.jid(15));
INSERT INTO public.roster_children (id, organization_id, squad_player_id, date_of_birth, child_email, player_user_id, loaded_by) VALUES
  (pg_temp.jid(401), pg_temp.jid(101), pg_temp.jid(205), '2013-01-01', 'synthkid7@child.trakfootball.com',  pg_temp.jid(13), 'fixture'),
  (pg_temp.jid(402), pg_temp.jid(101), pg_temp.jid(206), '2013-01-01', 'realkid7@child.trakfootball.com',   pg_temp.jid(14), 'fixture'),
  (pg_temp.jid(403), pg_temp.jid(101), pg_temp.jid(207), '2013-01-01', 'orphankid7@child.trakfootball.com', pg_temp.jid(15), 'fixture');
INSERT INTO public.child_logins (roster_child_id, username, created_by, auth_user_id) VALUES
  (pg_temp.jid(401), 'synthkid7',  pg_temp.jid(23), pg_temp.jid(13)),
  (pg_temp.jid(402), 'realkid7',   pg_temp.jid(21), pg_temp.jid(14)),
  (pg_temp.jid(403), 'orphankid7', NULL,            pg_temp.jid(15));

SET LOCAL ROLE service_role;
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);
SELECT pg_temp.assert_true(
  pg_temp.jid(13) IN (SELECT user_id FROM public.pilot_synthetic_user_ids()),
  'E1: a username child made by a synthetic guardian is synthetic');
SELECT pg_temp.assert_true(
  pg_temp.jid(14) NOT IN (SELECT user_id FROM public.pilot_synthetic_user_ids())
  AND pg_temp.jid(15) NOT IN (SELECT user_id FROM public.pilot_synthetic_user_ids()),
  'E2: a username child of a real guardian, or of a deleted one, still counts as real');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.pilot_synthetic_user_ids() WHERE user_id IN (pg_temp.jid(3), pg_temp.jid(23))) = 2
  AND (SELECT count(*) FROM public.pilot_synthetic_user_ids() WHERE user_id IN (pg_temp.jid(1), pg_temp.jid(11), pg_temp.jid(21))) = 0,
  'E3: the domain rule is unchanged (test domains in, real domains out)');
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM public.pilot_synthetic_user_ids() WHERE user_id = pg_temp.jid(13)) = 1,
  'E4: each synthetic account is listed once');
RESET ROLE;

ROLLBACK;
