-- TRAK-892 (B1, step 4 of 6, index TRAK-888; Imad, 18 Dec): Play It Right homework. Makis was told in #build-players_ui
-- on 18 Dec (DB15). A coach sends one Play It Right part as homework, to their squad or to one player on it: five "make
-- the call" moments of that part, due by a day. Each is a task like any other (trak_tasks.source_type = 'play_it_right',
-- source_id = the homework row, answered Done), so my_tasks, respond_to_task, undo_task_response and task_answers work
-- unchanged, and coach_tasks lists it in Sent.
-- The five are chosen when it is sent: the next five of the part the squad or player hasn't had as homework yet. The
-- moments live in the app, so the app picks them from the coach's own homework rows and the database checks their
-- shape (five different ids of that part).
-- At most two homework items a week, in the academy's Monday to Sunday week of the due day. A one-player send is
-- refused when the player already has two that week: the squad's and their own Play It Right homework, and their
-- report-day home drills (player_homework) running that week, all count. A squad send is refused when the squad
-- already has two that week. Off the Field goes to the whole squad only.
-- The player reads their five through their own open task; the coach reads the homework they sent; parents read
-- nothing. Nothing records a call: play_it_right_played keeps only that a moment was played.
--   way back: DELETE FROM public.trak_tasks WHERE source_type = 'play_it_right'; DROP FUNCTION
--   public.my_play_it_right_homework(uuid, uuid), public.create_play_it_right_homework(text, uuid, text, date, text[]);
--   DROP TABLE public.play_it_right_homework; and coach_tasks() as 20261202100000 left it.

CREATE TABLE public.play_it_right_homework (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  coach_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  squad text NOT NULL CHECK (squad = btrim(squad) AND squad <> ''),
  squad_player_id uuid REFERENCES public.squad_players(id) ON DELETE CASCADE,
  part text NOT NULL CHECK (part IN ('commit', 'attitude', 'sport', 'train', 'match', 'off')),
  moment_ids text[] NOT NULL CHECK (cardinality(moment_ids) = 5),
  due_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT play_it_right_homework_off_squad CHECK (part <> 'off' OR squad_player_id IS NULL)
);
CREATE INDEX play_it_right_homework_squad_idx ON public.play_it_right_homework (coach_user_id, squad, due_on);
CREATE INDEX play_it_right_homework_player_idx ON public.play_it_right_homework (squad_player_id) WHERE squad_player_id IS NOT NULL;
COMMENT ON TABLE public.play_it_right_homework IS
  'TRAK-892: Play It Right homework, one part''s five moments for a squad (squad_player_id null) or one player, due by due_on. The coach who sent it reads it; the player reads theirs through my_play_it_right_homework(); written only by create_play_it_right_homework().';

ALTER TABLE public.play_it_right_homework ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.play_it_right_homework FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.play_it_right_homework TO authenticated;
CREATE POLICY "The coach reads the Play It Right homework they sent" ON public.play_it_right_homework
  FOR SELECT TO authenticated
  USING (coach_user_id = (SELECT auth.uid()) AND organization_id = (SELECT public.my_coach_organization_id()));

CREATE FUNCTION public.create_play_it_right_homework(
  p_squad text, p_squad_player_id uuid, p_part text, p_due_on date, p_moment_ids text[]
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_me uuid := (SELECT auth.uid());
 v_squad text := btrim(p_squad);
 v_org uuid := public.my_coach_organization_id();
 v_monday date;
 v_count integer;
 v_homework uuid;
 v_task uuid;
BEGIN
 -- create_task's checks: the coach, the squad, the switch, the player and their consent, the day.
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
 IF p_part IS NULL OR p_part NOT IN ('commit', 'attitude', 'sport', 'train', 'match', 'off') THEN
  RAISE EXCEPTION 'Select a Play It Right part' USING ERRCODE = '42501';
 END IF;
 IF p_part = 'off' AND p_squad_player_id IS NOT NULL THEN
  RAISE EXCEPTION 'Off the Field goes to the whole squad' USING ERRCODE = '42501';
 END IF;
 -- Five different moments of that part: a part's ids are its first letter and a number (c1, a12, o30).
 IF p_moment_ids IS NULL OR cardinality(p_moment_ids) <> 5 OR array_ndims(p_moment_ids) <> 1
   OR (SELECT count(DISTINCT m) FROM unnest(p_moment_ids) m WHERE m ~ ('^' || left(p_part, 1) || '[1-9][0-9]?$')) <> 5 THEN
  RAISE EXCEPTION 'Send five moments of that part' USING ERRCODE = '42501';
 END IF;
 IF p_due_on IS NULL OR p_due_on < trak_private.academy_today(v_org) THEN
  RAISE EXCEPTION 'Select a day from today on' USING ERRCODE = '42501';
 END IF;

 -- Two a week. Sends to one squad wait for each other, so a double tap can't pass the count twice.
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
 VALUES (v_org, v_me, v_squad, p_squad_player_id, p_part, p_moment_ids, p_due_on)
 RETURNING id INTO v_homework;
 INSERT INTO public.trak_tasks (organization_id, coach_user_id, squad, squad_player_id, source_type, source_id, answer_kind, title, due_at)
 VALUES (v_org, v_me, v_squad, p_squad_player_id, 'play_it_right', v_homework, 'done',
   'Play It Right: ' || CASE p_part WHEN 'commit' THEN 'Commitment' WHEN 'attitude' THEN 'Behaviour and attitude'
     WHEN 'sport' THEN 'Sportsmanship' WHEN 'train' THEN 'Training conduct' WHEN 'match' THEN 'Match day'
     ELSE 'Off the field' END,
   (p_due_on + 1)::timestamp AT TIME ZONE trak_private.academy_time_zone(v_org))
 RETURNING id INTO v_task;
 RETURN v_task;
END $$;
COMMENT ON FUNCTION public.create_play_it_right_homework(text, uuid, text, date, text[]) IS
  'TRAK-892: a coach sends one Play It Right part as homework to their squad or one player on it, five moments of that part due by the end of p_due_on on the academy''s clock, as a task answered Done; returns the task. create_task''s checks, plus Off the Field to the squad only and two homework items a week (a player''s count includes their report-day home drills). Every refusal is 42501.';

CREATE FUNCTION public.my_play_it_right_homework(p_task_id uuid, p_child uuid DEFAULT NULL)
RETURNS TABLE (part text, moment_ids text[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 -- 42501 unless the task is open for the caller, as respond_to_task.
 PERFORM trak_private.my_task_copy(p_task_id, p_child);
 RETURN QUERY
  SELECT h.part, h.moment_ids
  FROM public.trak_tasks t JOIN public.play_it_right_homework h ON h.id = t.source_id
  WHERE t.id = p_task_id AND t.source_type = 'play_it_right';
END $$;
COMMENT ON FUNCTION public.my_play_it_right_homework(uuid, uuid) IS
  'TRAK-892: the part and five moments of a Play It Right homework task, for the player it is open for; 42501 for anyone else, after the due time, with consent missing or the switch off.';

REVOKE ALL ON FUNCTION public.create_play_it_right_homework(text, uuid, text, date, text[]),
  public.my_play_it_right_homework(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_play_it_right_homework(text, uuid, text, date, text[]),
  public.my_play_it_right_homework(uuid, uuid) TO authenticated;

-- Sent lists Play It Right homework beside the tasks sent from "+". Same columns.
CREATE OR REPLACE FUNCTION public.coach_tasks()
RETURNS TABLE (
  task_id uuid, squad text, squad_player_id uuid, player_name text, answer_kind text, title text, due_at timestamptz,
  sent_at timestamptz, time_zone text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id, t.squad, t.squad_player_id, btrim(sp.player_name), t.answer_kind, t.title, t.due_at, t.created_at,
    trak_private.academy_time_zone(t.organization_id)
  FROM public.trak_tasks t
  LEFT JOIN public.squad_players sp ON sp.id = t.squad_player_id
  WHERE t.coach_user_id = (SELECT auth.uid())
    AND t.organization_id = public.my_coach_organization_id()
    AND t.source_type IN ('manual', 'play_it_right')
    AND (t.squad_player_id IS NULL OR (sp.coach_user_id = t.coach_user_id AND sp.status = 'active'
      AND NOT trak_private.squad_player_consent_required(sp.id)))
    AND public.is_coach()
    AND public.feature_on('tasks')
  ORDER BY t.created_at DESC, t.id;
$$;
COMMENT ON FUNCTION public.coach_tasks() IS
  'TRAK-670, TRAK-892: the caller''s tasks sent from "+" and their Play It Right homework, newest first, past ones included. Coaches only, their own, with the tasks switch on; a one-player task leaves once that player''s consent is withdrawn or they leave the roster.';
