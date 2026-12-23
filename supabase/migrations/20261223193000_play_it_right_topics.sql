-- TRAK-997 (Play It Right, new content 2/12, index TRAK-995; DB18): a coach can send one new topic as homework, and a
-- player keeps their own best at a practice. Nothing is removed: today's homework of a part's five moments still sends
-- and opens, through the same functions, until step 12.
--
-- A topic is homework like a part is: a play_it_right_homework row (part = the topic's id, tec05; moment_ids = its
-- rounds, tec051…) and a task answered Done, so my_play_it_right_homework, my_tasks, respond_to_task, task_answers and
-- coach_tasks work unchanged. Every rule stays, and topics and parts share the two a week: both sends take the same
-- lock and count the same rows. The topics live in the app; the database checks their shape, and knows which are never
-- homework and which go to a whole squad only.
-- A best is one number per player and practice. Only its player reads or saves it: no coach, parent or academy.
--   way back (run once on a throwaway database, 23 Dec):
--   DELETE FROM public.trak_tasks t USING public.play_it_right_homework h
--     WHERE t.source_type = 'play_it_right' AND t.source_id = h.id AND h.part ~ '^(tec|tac|phy|att)[0-9]{2}$';
--   DELETE FROM public.play_it_right_homework WHERE part ~ '^(tec|tac|phy|att)[0-9]{2}$';
--   DROP FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[]);
--   DROP FUNCTION public.save_play_it_right_best(text, integer);
--   DROP TABLE public.play_it_right_best;
--   ALTER TABLE public.play_it_right_homework
--     DROP CONSTRAINT play_it_right_homework_part_check, DROP CONSTRAINT play_it_right_homework_moment_ids_check,
--     ADD CONSTRAINT play_it_right_homework_part_check CHECK (part IN ('commit', 'attitude', 'sport', 'train', 'match', 'off')),
--     ADD CONSTRAINT play_it_right_homework_moment_ids_check CHECK (cardinality(moment_ids) = 5);
--   COMMENT ON TABLE public.play_it_right_homework IS the words 20261218233000 gave it.

ALTER TABLE public.play_it_right_homework
  DROP CONSTRAINT play_it_right_homework_part_check,
  DROP CONSTRAINT play_it_right_homework_moment_ids_check,
  ADD CONSTRAINT play_it_right_homework_part_check
    CHECK (part IN ('commit', 'attitude', 'sport', 'train', 'match', 'off') OR part ~ '^(tec|tac|phy|att)[0-9]{2}$'),
  ADD CONSTRAINT play_it_right_homework_moment_ids_check
    CHECK (CASE WHEN part ~ '^(tec|tac|phy|att)[0-9]{2}$' THEN cardinality(moment_ids) BETWEEN 3 AND 9
      ELSE cardinality(moment_ids) = 5 END);
COMMENT ON TABLE public.play_it_right_homework IS
  'TRAK-892, TRAK-997: Play It Right homework, one part''s five moments or one topic''s rounds, for a squad (squad_player_id null) or one player, due by due_on. The coach who sent it reads it; the player reads theirs through my_play_it_right_homework(); written only by create_play_it_right_homework() and send_play_it_right_topic().';

CREATE FUNCTION public.send_play_it_right_topic(
  p_squad text, p_squad_player_id uuid, p_topic text, p_topic_name text, p_due_on date, p_round_ids text[]
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_me uuid := (SELECT auth.uid());
 v_squad text := btrim(p_squad);
 v_org uuid := public.my_coach_organization_id();
 v_name text := btrim(left(btrim(p_topic_name), 60));
 v_monday date;
 v_count integer;
 v_homework uuid;
 v_task uuid;
BEGIN
 -- create_play_it_right_homework's checks, in its order: the coach, the squad, the switch, the player and their consent.
 IF v_me IS NULL OR NOT public.is_coach() OR v_org IS NULL OR NOT trak_private.coaches_squad(v_squad) THEN
  RAISE EXCEPTION 'This squad isn''t one of yours' USING ERRCODE = '42501';
 END IF;
 IF NOT public.feature_on('tasks') THEN
  RAISE EXCEPTION 'Tasks are switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF p_squad_player_id IS NOT NULL AND NOT EXISTS (
   SELECT 1 FROM public.squad_players sp
   WHERE sp.id = p_squad_player_id AND sp.coach_user_id = v_me AND btrim(sp.age_group) = v_squad
     AND sp.organization_id = v_org AND sp.status = 'active'
     AND NOT trak_private.squad_player_consent_required(sp.id)) THEN
  RAISE EXCEPTION 'This player isn''t on that squad, or is waiting for consent' USING ERRCODE = '42501';
 END IF;
 IF p_topic IS NULL OR p_topic !~ '^(tec|tac|phy|att)[0-9]{2}$' OR coalesce(v_name, '') = '' THEN
  RAISE EXCEPTION 'Select a Play It Right topic' USING ERRCODE = '42501';
 END IF;
 -- Heading and Tackling are for training with the coach; Head knocks, Heat and Ask for help are safety, always open.
 IF p_topic IN ('tec11', 'tec12', 'phy14', 'phy15', 'att17') THEN
  RAISE EXCEPTION 'This topic is never homework' USING ERRCODE = '42501';
 END IF;
 -- Sent to one player, these would single them out (sleep, food, growing, being left out…).
 IF p_squad_player_id IS NOT NULL
   AND p_topic IN ('phy08', 'phy09', 'phy10', 'phy12', 'att12', 'att14', 'att15', 'att16', 'att18') THEN
  RAISE EXCEPTION 'This topic goes to the whole squad' USING ERRCODE = '42501';
 END IF;
 -- 3 to 9 different rounds of that topic: a round's id is its topic's and one digit.
 IF p_round_ids IS NULL OR cardinality(p_round_ids) NOT BETWEEN 3 AND 9 OR array_ndims(p_round_ids) <> 1
   OR (SELECT count(DISTINCT r) FROM unnest(p_round_ids) r WHERE r ~ ('^' || p_topic || '[1-9]$')) <> cardinality(p_round_ids) THEN
  RAISE EXCEPTION 'Send the rounds of that topic' USING ERRCODE = '42501';
 END IF;
 IF p_due_on IS NULL OR p_due_on < trak_private.academy_today(v_org) THEN
  RAISE EXCEPTION 'Select a day from today on' USING ERRCODE = '42501';
 END IF;

 -- Two a week, parts and topics together: the same lock and the same count as create_play_it_right_homework.
 PERFORM pg_advisory_xact_lock(hashtextextended('play_it_right_homework/' || v_me || '/' || v_squad, 0));
 v_monday := p_due_on - (extract(isodow FROM p_due_on)::integer - 1);
 SELECT count(*) INTO v_count FROM public.play_it_right_homework h
 WHERE h.coach_user_id = v_me AND h.organization_id = v_org AND h.squad = v_squad
   AND h.due_on BETWEEN v_monday AND v_monday + 6
   AND (h.squad_player_id IS NULL OR h.squad_player_id = p_squad_player_id);
 IF p_squad_player_id IS NULL AND v_count >= 2 THEN
  RAISE EXCEPTION 'This squad has two homework items that week' USING ERRCODE = '42501';
 END IF;
 IF p_squad_player_id IS NOT NULL THEN
  v_count := v_count + (SELECT count(*) FROM public.player_homework w
    WHERE w.squad_player_id = p_squad_player_id AND w.starts_on <= v_monday + 6 AND w.ends_on > v_monday);
  IF v_count >= 2 THEN
   RAISE EXCEPTION 'This player has two homework items that week' USING ERRCODE = '42501';
  END IF;
 END IF;

 INSERT INTO public.play_it_right_homework (organization_id, coach_user_id, squad, squad_player_id, part, moment_ids, due_on)
 VALUES (v_org, v_me, v_squad, p_squad_player_id, p_topic, p_round_ids, p_due_on)
 RETURNING id INTO v_homework;
 INSERT INTO public.trak_tasks (organization_id, coach_user_id, squad, squad_player_id, source_type, source_id, answer_kind, title, due_at)
 VALUES (v_org, v_me, v_squad, p_squad_player_id, 'play_it_right', v_homework, 'done', 'Play It Right: ' || v_name,
   (p_due_on + 1)::timestamp AT TIME ZONE trak_private.academy_time_zone(v_org))
 RETURNING id INTO v_task;
 RETURN v_task;
END $$;
COMMENT ON FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[]) IS
  'TRAK-997: a coach sends one Play It Right topic (its id, name and 3 to 9 of its rounds) as homework to their squad or one player on it, due by the end of p_due_on on the academy''s clock, as a task answered Done; returns the task. create_play_it_right_homework''s checks and its two a week, shared; five topics are never homework and nine go to the whole squad only. Every refusal is 42501.';

-- A practice's round ends in 9 (tec059). The safety topics keep nothing: a saved row would say a child opened them.
CREATE TABLE public.play_it_right_best (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  round_id text NOT NULL CHECK (round_id ~ '^(tec|tac|phy|att)[0-9]{2}9$' AND round_id NOT IN ('phy149', 'phy159', 'att179')),
  best integer NOT NULL CHECK (best BETWEEN 0 AND 999),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, round_id)
);
COMMENT ON TABLE public.play_it_right_best IS
  'TRAK-997: a player''s own best at a Play It Right practice, one number each. Only its player reads it; written only by save_play_it_right_best().';
ALTER TABLE public.play_it_right_best ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.play_it_right_best FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.play_it_right_best TO authenticated;
CREATE POLICY "Players read their own best" ON public.play_it_right_best
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.save_play_it_right_best(p_round_id text, p_best integer)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_me uuid := (SELECT auth.uid());
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = v_me AND p.role = 'player') THEN
  RAISE EXCEPTION 'Only a player keeps their own best' USING ERRCODE = '42501';
 END IF;
 IF p_round_id IS NULL OR p_round_id !~ '^(tec|tac|phy|att)[0-9]{2}9$' OR p_round_id IN ('phy149', 'phy159', 'att179') THEN
  RAISE EXCEPTION 'This round keeps no best' USING ERRCODE = '42501';
 END IF;
 IF p_best IS NULL OR p_best NOT BETWEEN 0 AND 999 THEN
  RAISE EXCEPTION 'Enter a number from 0 to 999' USING ERRCODE = '42501';
 END IF;
 INSERT INTO public.play_it_right_best AS b (user_id, round_id, best) VALUES (v_me, p_round_id, p_best)
 ON CONFLICT (user_id, round_id) DO UPDATE SET best = EXCLUDED.best, updated_at = now() WHERE b.best < EXCLUDED.best;
 RETURN (SELECT b.best FROM public.play_it_right_best b WHERE b.user_id = v_me AND b.round_id = p_round_id);
END $$;
COMMENT ON FUNCTION public.save_play_it_right_best(text, integer) IS
  'TRAK-997: the calling player''s number at a practice, kept only when it beats their best; returns their best. Every refusal is 42501.';

REVOKE ALL ON FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[]),
  public.save_play_it_right_best(text, integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[]),
  public.save_play_it_right_best(text, integer) TO authenticated;
