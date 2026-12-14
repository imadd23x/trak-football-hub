-- TRAK-833 (IDP 23/27, spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the coach sees who has answered the
-- three questions on joining the squad (TRAK-832), reminds the rest, and adds each player's choice to their objectives.
-- Three functions change, each as its last version with one difference:
--   remind_reflections(): a null report day reminds those who haven't answered on joining. The task's fingerprint is
--     'joining', its title "About your game" and its source the squad row, so the player's app tells it apart.
--   send_reflection(): answering on joining closes that task, as a report day's self-reflection closes its own.
--   save_player_objectives(): an objective that is the player's own choice, on joining or in a self-reflection, is
--     stored as theirs (source 'player'), when the coach adds it and whenever the list is saved again after. Until now
--     a later save in the set-up turned a choice added on report day (TRAK-821) back into the coach's.

CREATE OR REPLACE FUNCTION public.remind_reflections(p_squad text, p_report_day date)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_org uuid := public.my_coach_organization_id();
 v_squad text := btrim(coalesce(p_squad, ''));
 v_count integer;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT public.is_coach() OR v_org IS NULL THEN
  RAISE EXCEPTION 'Only a coach reminds their squad' USING ERRCODE = '42501';
 END IF;
 IF NOT public.feature_on('idp') THEN
  RAISE EXCEPTION 'Self-reflections are switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF p_report_day IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.season_plans pl
     WHERE pl.coach_user_id = (SELECT auth.uid()) AND pl.squad = v_squad AND pl.shared_at IS NOT NULL
       AND p_report_day BETWEEN pl.starts_on AND pl.ends_on) THEN
  RAISE EXCEPTION 'That is not a report day of your squad''s season' USING ERRCODE = '22023';
 END IF;
 INSERT INTO public.trak_tasks (organization_id, coach_user_id, squad, squad_player_id, source_type, source_id, source_fingerprint, answer_kind, title)
 SELECT v_org, (SELECT auth.uid()), v_squad, sp.id, 'reflection', CASE WHEN p_report_day IS NULL THEN sp.id END,
   coalesce(p_report_day::text, 'joining'), 'done', CASE WHEN p_report_day IS NULL THEN 'About your game' ELSE 'Your self-reflection' END
  FROM public.squad_players sp
  WHERE sp.coach_user_id = (SELECT auth.uid()) AND btrim(sp.age_group) = v_squad AND sp.organization_id = v_org
    AND sp.status = 'active' AND sp.linked_player_id IS NOT NULL
    AND NOT trak_private.squad_player_consent_required(sp.id)
    AND NOT EXISTS (SELECT 1 FROM public.player_reflections r WHERE r.squad_player_id = sp.id AND r.report_day IS NOT DISTINCT FROM p_report_day)
 ON CONFLICT (squad_player_id, source_fingerprint) WHERE source_type = 'reflection' DO NOTHING;
 GET DIAGNOSTICS v_count = ROW_COUNT;
 RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.send_reflection(p_squad_player_id uuid, p_report_day date, p_answers jsonb)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_sp public.squad_players%ROWTYPE;
 v_a jsonb := coalesce(p_answers, '{}'::jsonb);
 v_best text[] := trak_private.reflection_list(v_a -> 'best');
 v_hard text[] := trak_private.reflection_list(v_a -> 'hard');
 v_id uuid;
BEGIN
 SELECT * INTO v_sp FROM public.squad_players sp WHERE sp.id = p_squad_player_id;
 IF (SELECT auth.uid()) IS NULL OR v_sp.id IS NULL OR v_sp.linked_player_id IS DISTINCT FROM (SELECT auth.uid()) OR v_sp.status <> 'active' THEN
  RAISE EXCEPTION 'Only the player sends their own self-reflection' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.academy_features f WHERE f.organization_id = v_sp.organization_id AND f.feature = 'idp') THEN
  RAISE EXCEPTION 'Self-reflections are switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF public.player_consent_required(v_sp.linked_player_id) THEN
  RAISE EXCEPTION 'Waiting for consent: nothing is recorded about this player yet' USING ERRCODE = '42501';
 END IF;
 IF p_report_day IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.season_plans pl
     WHERE pl.coach_user_id = v_sp.coach_user_id AND pl.squad = btrim(v_sp.age_group) AND pl.shared_at IS NOT NULL
       AND p_report_day BETWEEN pl.starts_on AND pl.ends_on) THEN
  RAISE EXCEPTION 'That is not a report day of your squad''s season' USING ERRCODE = '22023';
 END IF;
 -- A word for each open objective the player has been given, each once; none on joining.
 IF jsonb_typeof(v_a -> 'objectives') IS DISTINCT FROM 'array'
   OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_a -> 'objectives') e
     WHERE jsonb_typeof(e) <> 'object' OR coalesce(e ->> 'word', '') NOT IN ('not_yet', 'some_progress', 'on_track', 'met'))
   OR (SELECT array_agg(e ->> 'objective_id' ORDER BY e ->> 'objective_id') FROM jsonb_array_elements(v_a -> 'objectives') e)
     IS DISTINCT FROM (SELECT array_agg(po.id::text ORDER BY po.id::text) FROM public.player_objectives po
       WHERE p_report_day IS NOT NULL AND po.squad_player_id = v_sp.id AND po.status = 'open' AND po.shared_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Say a word for each of your objectives' USING ERRCODE = '22023';
 END IF;
 IF v_best IS NULL OR v_hard IS NULL THEN
  RAISE EXCEPTION 'Pick one to three things for each question, each once' USING ERRCODE = '22023';
 END IF;
 IF (v_a ? 'why' AND jsonb_typeof(v_a -> 'why') NOT IN ('string', 'null'))
   OR (jsonb_typeof(v_a -> 'next') IS NOT DISTINCT FROM 'object') = (jsonb_typeof(v_a -> 'where') IS NOT DISTINCT FROM 'string') THEN
  RAISE EXCEPTION 'Say what to work on next, or where to play next' USING ERRCODE = '22023';
 END IF;

 INSERT INTO public.player_reflections (squad_player_id, report_day, objectives, best, hard, hard_why, next_title, next_band, next_position)
 VALUES (v_sp.id, p_report_day, v_a -> 'objectives', v_best, v_hard, nullif(v_a ->> 'why', ''),
   v_a -> 'next' ->> 'title', v_a -> 'next' ->> 'band', v_a ->> 'where')
 RETURNING id INTO v_id;
 UPDATE public.trak_tasks SET status = 'closed'
  WHERE source_type = 'reflection' AND squad_player_id = v_sp.id AND source_fingerprint = coalesce(p_report_day::text, 'joining') AND status = 'open';
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.save_player_objectives(p_squad_player_id uuid, p_objectives jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_list jsonb := coalesce(p_objectives, '[]'::jsonb);
 v_player public.squad_players%ROWTYPE;
 v_shared boolean;
 v_item jsonb;
 v_slot smallint;
 v_choices text[];
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_coach() OR NOT public.squad_player_is_mine(p_squad_player_id) THEN
  RAISE EXCEPTION 'Not authorized for this squad player' USING ERRCODE = '42501';
 END IF;
 IF NOT public.feature_on('season_plan') THEN
  RAISE EXCEPTION 'The season plan is switched off for your academy' USING ERRCODE = '42501';
 END IF;
 IF trak_private.squad_player_consent_required(p_squad_player_id) THEN
  RAISE EXCEPTION 'Waiting for consent: nothing is recorded about this player yet' USING ERRCODE = '42501';
 END IF;
 IF jsonb_typeof(v_list) <> 'array' THEN
  RAISE EXCEPTION 'Objectives come as a list' USING ERRCODE = '22023';
 END IF;
 IF jsonb_array_length(v_list) > 2 THEN
  RAISE EXCEPTION 'A player works on up to two objectives at once' USING ERRCODE = '22023';
 END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e
     WHERE jsonb_typeof(e) <> 'object' OR jsonb_typeof(e -> 'title') IS DISTINCT FROM 'string'
       OR (e ->> 'title') <> btrim(e ->> 'title') OR char_length(e ->> 'title') NOT BETWEEN 1 AND 120
       OR coalesce(e ->> 'source', '') NOT IN ('library', 'own')
       OR (e ? 'season_objective_id' AND jsonb_typeof(e -> 'season_objective_id') NOT IN ('string', 'null')))
   OR (SELECT count(DISTINCT lower(e ->> 'title')) FROM jsonb_array_elements(v_list) e) <> jsonb_array_length(v_list) THEN
  RAISE EXCEPTION 'An objective is one line of 1 to 120 characters, from the library or the coach, each once' USING ERRCODE = '22023';
 END IF;

 -- Locks the player's row, so two saves for one player run one after the other.
 SELECT * INTO v_player FROM public.squad_players sp WHERE sp.id = p_squad_player_id FOR UPDATE;
 IF jsonb_array_length(v_list) > 0 AND (v_player.position IS NULL OR v_player.position NOT IN ('Goalkeeper', 'Defender', 'Midfielder', 'Attacker')) THEN
  RAISE EXCEPTION 'Give them a position first' USING ERRCODE = '22023';
 END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e
     WHERE e ->> 'season_objective_id' IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.season_objectives so JOIN public.season_plans pl ON pl.id = so.plan_id
       WHERE so.id::text = e ->> 'season_objective_id' AND pl.coach_user_id = auth.uid() AND pl.squad = btrim(v_player.age_group))) THEN
  RAISE EXCEPTION 'A supported season objective comes from your plan for this squad' USING ERRCODE = '22023';
 END IF;
 SELECT EXISTS (SELECT 1 FROM public.season_plans pl
   WHERE pl.coach_user_id = auth.uid() AND pl.squad = btrim(v_player.age_group) AND pl.shared_at IS NOT NULL) INTO v_shared;
 -- TRAK-833: what the player chose to work on, on joining or in a self-reflection; such an objective is theirs.
 SELECT coalesce(array_agg(DISTINCT lower(r.next_title)), '{}') INTO v_choices
  FROM public.player_reflections r WHERE r.squad_player_id = p_squad_player_id AND r.next_title IS NOT NULL;
 v_list := coalesce((SELECT jsonb_agg(CASE WHEN lower(e ->> 'title') = ANY (v_choices) THEN e || '{"source": "player"}' ELSE e END)
  FROM jsonb_array_elements(v_list) e), '[]'::jsonb);

 -- What's no longer on the list: deleted in a draft, retired once shared.
 IF v_shared THEN
  UPDATE public.player_objectives SET status = 'retired', retired_at = now()
   WHERE squad_player_id = p_squad_player_id AND status = 'open'
     AND lower(title) NOT IN (SELECT lower(e ->> 'title') FROM jsonb_array_elements(v_list) e);
 ELSE
  DELETE FROM public.player_objectives
   WHERE squad_player_id = p_squad_player_id AND status = 'open'
     AND lower(title) NOT IN (SELECT lower(e ->> 'title') FROM jsonb_array_elements(v_list) e);
 END IF;
 -- What stays may name another season objective.
 UPDATE public.player_objectives po SET source = e ->> 'source', season_objective_id = (e ->> 'season_objective_id')::uuid
  FROM jsonb_array_elements(v_list) e
  WHERE po.squad_player_id = p_squad_player_id AND po.status = 'open' AND lower(po.title) = lower(e ->> 'title')
    AND (po.source IS DISTINCT FROM e ->> 'source' OR po.season_objective_id IS DISTINCT FROM (e ->> 'season_objective_id')::uuid);
 -- What's new takes a free place.
 FOR v_item IN SELECT e FROM jsonb_array_elements(v_list) e
   WHERE NOT EXISTS (SELECT 1 FROM public.player_objectives po
     WHERE po.squad_player_id = p_squad_player_id AND po.status = 'open' AND lower(po.title) = lower(e ->> 'title')) LOOP
  SELECT s INTO v_slot FROM unnest(ARRAY[1, 2]::smallint[]) s
   WHERE NOT EXISTS (SELECT 1 FROM public.player_objectives po
     WHERE po.squad_player_id = p_squad_player_id AND po.status = 'open' AND po.slot = s)
   ORDER BY s LIMIT 1;
  INSERT INTO public.player_objectives (squad_player_id, slot, title, source, season_objective_id, created_by)
   VALUES (p_squad_player_id, v_slot, v_item ->> 'title', v_item ->> 'source', (v_item ->> 'season_objective_id')::uuid, auth.uid());
 END LOOP;
 -- TRAK-355: a player with objectives is set up, so no longer watched.
 IF jsonb_array_length(v_list) > 0 THEN
  DELETE FROM public.player_watches WHERE squad_player_id = p_squad_player_id;
 END IF;
END $$;
