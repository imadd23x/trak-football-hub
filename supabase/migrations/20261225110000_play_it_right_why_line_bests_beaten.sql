-- TRAK-1014 (Play It Right, new look 3/15, index TRAK-1011; DB20): two things to keep, and no screen changes.
-- Why it helps: a topic sent as homework can carry one line of up to 90 characters (step 11 writes and shows it). The
-- player it was sent to reads it with the homework, and the coach who sent it reads it on their own row; nobody else.
-- Bests beaten: each time a player's number beats their best at a practice, the academy's day is added to beaten_on, so
-- how many times is how many days it holds (step 12's New best badge). A first, same or lower number adds nothing.
-- Only its player reads it, as before. A best saved before this starts with none.
-- The app live today keeps working: the new argument may be left out, the new column comes after the old ones, and
-- saving a best still answers the best. Each changed function is replaced here, so two versions never sit side by side.
--   way back, once no app sends p_why_line or reads why_line or beaten_on (run on a throwaway database, 25 Dec):
--   DROP FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[], text);
--   DROP FUNCTION public.my_play_it_right_homework(uuid, uuid);
--   DROP FUNCTION public.save_play_it_right_best(text, integer);
--   ALTER TABLE public.play_it_right_homework DROP COLUMN why_line;
--   ALTER TABLE public.play_it_right_best DROP COLUMN beaten_on;
--   then send_play_it_right_topic and save_play_it_right_best again from 20261223193000, and my_play_it_right_homework
--   from 20261218233000, each with its comment, REVOKE and GRANT, and the comment on play_it_right_best.

ALTER TABLE public.play_it_right_homework
  ADD COLUMN why_line text
    CONSTRAINT play_it_right_homework_why_line_check CHECK (why_line = btrim(why_line) AND char_length(why_line) BETWEEN 1 AND 90);
COMMENT ON COLUMN public.play_it_right_homework.why_line IS
  'TRAK-1014: why the topic helps, in one line the coach sent with it; null when they sent none.';

ALTER TABLE public.play_it_right_best
  ADD COLUMN beaten_on date[] NOT NULL DEFAULT '{}';
COMMENT ON COLUMN public.play_it_right_best.beaten_on IS
  'TRAK-1014: the academy''s day of each time the player beat this best, oldest first; how many days it holds is how many times.';
COMMENT ON TABLE public.play_it_right_best IS
  'TRAK-997, TRAK-1014: a player''s own best at a Play It Right practice, one number each, and the days they beat it. Only its player reads it; written only by save_play_it_right_best().';

DROP FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[]);
CREATE FUNCTION public.send_play_it_right_topic(
  p_squad text, p_squad_player_id uuid, p_topic text, p_topic_name text, p_due_on date, p_round_ids text[],
  p_why_line text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_me uuid := (SELECT auth.uid());
 v_squad text := btrim(p_squad);
 v_org uuid := public.my_coach_organization_id();
 v_name text := btrim(left(btrim(p_topic_name), 60));
 -- One line: every run of spaces or line breaks is one space, and a blank line is none.
 v_why text := nullif(btrim(regexp_replace(p_why_line, '\s+', ' ', 'g')), '');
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
 IF char_length(v_why) > 90 THEN
  RAISE EXCEPTION 'Why it helps is up to 90 characters' USING ERRCODE = '42501';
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

 INSERT INTO public.play_it_right_homework (organization_id, coach_user_id, squad, squad_player_id, part, moment_ids, due_on, why_line)
 VALUES (v_org, v_me, v_squad, p_squad_player_id, p_topic, p_round_ids, p_due_on, v_why)
 RETURNING id INTO v_homework;
 INSERT INTO public.trak_tasks (organization_id, coach_user_id, squad, squad_player_id, source_type, source_id, answer_kind, title, due_at)
 VALUES (v_org, v_me, v_squad, p_squad_player_id, 'play_it_right', v_homework, 'done', 'Play It Right: ' || v_name,
   (p_due_on + 1)::timestamp AT TIME ZONE trak_private.academy_time_zone(v_org))
 RETURNING id INTO v_task;
 RETURN v_task;
END $$;
COMMENT ON FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[], text) IS
  'TRAK-997, TRAK-1014: a coach sends one Play It Right topic (its id, name and 3 to 9 of its rounds) as homework to their squad or one player on it, due by the end of p_due_on on the academy''s clock, with why it helps in one line of up to 90 characters or none, as a task answered Done; returns the task. create_play_it_right_homework''s checks and its two a week, shared; five topics are never homework and nine go to the whole squad only. Every refusal is 42501.';

DROP FUNCTION public.my_play_it_right_homework(uuid, uuid);
CREATE FUNCTION public.my_play_it_right_homework(p_task_id uuid, p_child uuid DEFAULT NULL)
RETURNS TABLE (part text, moment_ids text[], why_line text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 -- 42501 unless the task is open for the caller, as respond_to_task.
 PERFORM trak_private.my_task_copy(p_task_id, p_child);
 RETURN QUERY
  SELECT h.part, h.moment_ids, h.why_line
  FROM public.trak_tasks t JOIN public.play_it_right_homework h ON h.id = t.source_id
  WHERE t.id = p_task_id AND t.source_type = 'play_it_right';
END $$;
COMMENT ON FUNCTION public.my_play_it_right_homework(uuid, uuid) IS
  'TRAK-892, TRAK-1014: the part or topic of a Play It Right homework task, its rounds and why it helps (null when none was sent), for the player it is open for; 42501 for anyone else, after the due time, with consent missing or the switch off.';

CREATE OR REPLACE FUNCTION public.save_play_it_right_best(p_round_id text, p_best integer)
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
 ON CONFLICT (user_id, round_id) DO UPDATE SET best = EXCLUDED.best, updated_at = now(),
  -- The day on the academy's clock, found as my_badge_counts() finds it (TRAK-887).
  beaten_on = b.beaten_on || (now() AT TIME ZONE coalesce((SELECT o.time_zone FROM public.squad_players sp
    JOIN public.organizations o ON o.id = sp.organization_id
    WHERE sp.linked_player_id = v_me AND sp.status <> 'coach_departed' AND o.time_zone IS NOT NULL
    ORDER BY sp.created_at LIMIT 1), 'UTC'))::date
 WHERE b.best < EXCLUDED.best;
 RETURN (SELECT b.best FROM public.play_it_right_best b WHERE b.user_id = v_me AND b.round_id = p_round_id);
END $$;
COMMENT ON FUNCTION public.save_play_it_right_best(text, integer) IS
  'TRAK-997, TRAK-1014: the calling player''s number at a practice, kept only when it beats their best, with the academy''s day it did; returns their best. Every refusal is 42501.';

REVOKE ALL ON FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[], text),
  public.my_play_it_right_homework(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.send_play_it_right_topic(text, uuid, text, text, date, text[], text),
  public.my_play_it_right_homework(uuid, uuid) TO authenticated;
