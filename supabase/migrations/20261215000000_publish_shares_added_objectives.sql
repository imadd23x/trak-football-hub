-- TRAK-838 (IDP, index TRAK-810; Imad, 14 Dec): an objective the coach adds on report day, their own or the player's
-- choice, is shared as the report is sent. Before, it had no shared_at, so the player's page and their next
-- self-reflection left it out until the coach shared the plan again. Objectives added in the plan after sharing still
-- wait for the next share. Production had none added at Send without shared_at on 14 Dec, so nothing is filled in.
-- publish_evaluation_with_objectives() is 20261214240000's, with shared_at on the insert.

CREATE OR REPLACE FUNCTION public.publish_evaluation_with_objectives(p_plan_id uuid, p_due_on date, p_players jsonb, p_objectives jsonb,
  p_close boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_list jsonb := coalesce(p_objectives, '[]'::jsonb);
 v_result jsonb;
 v_evaluation uuid;
 v_player uuid;
 v_entry jsonb;
 v_progress jsonb;
 v_row jsonb;
 v_open uuid[];
 v_seen uuid[];
 v_oid uuid;
 v_status text;
 v_title text;
 v_slot smallint;
 v_position text;
 v_hw jsonb;
 v_rated jsonb;
 v_starts date;
 v_ends date;
 v_gap integer;
 v_next date;
BEGIN
 IF jsonb_typeof(v_list) <> 'array' THEN
  RAISE EXCEPTION 'Objectives come as a list' USING ERRCODE = '22023';
 END IF;
 IF jsonb_typeof(p_players) = 'array' AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_players) e
     WHERE jsonb_typeof(e) = 'object' AND e ? 'report_note'
       AND (jsonb_typeof(e -> 'report_note') NOT IN ('string', 'null') OR char_length(btrim(coalesce(e ->> 'report_note', ''))) > 600)) THEN
  RAISE EXCEPTION 'A note is up to 600 characters' USING ERRCODE = '22023';
 END IF;
 v_result := public.publish_evaluation(p_plan_id, p_due_on, p_players);
 v_evaluation := (v_result ->> 'evaluation_id')::uuid;
 -- TRAK-824: the next report day, counted back from the season's last as player_report() counts them. Homework runs
 -- from this report day until it.
 SELECT pl.starts_on, pl.ends_on, left(pl.eval_every, -1)::int * 7 INTO v_starts, v_ends, v_gap FROM public.season_plans pl
  WHERE pl.id = p_plan_id;
 SELECT min(d.day) INTO v_next FROM generate_series(0, (v_ends - v_starts) / v_gap) k, LATERAL (SELECT v_ends - k * v_gap AS day) d
  WHERE d.day > p_due_on AND d.day - v_starts > v_gap / 2.0;

 -- Only for players in this evaluation, each once.
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_list) e
     WHERE jsonb_typeof(e) <> 'object' OR jsonb_typeof(e -> 'squad_player_id') IS DISTINCT FROM 'string'
       OR NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_players) p WHERE p ->> 'squad_player_id' = e ->> 'squad_player_id'))
   OR (SELECT count(DISTINCT e ->> 'squad_player_id') FROM jsonb_array_elements(v_list) e) <> jsonb_array_length(v_list) THEN
  RAISE EXCEPTION 'Objectives are for players in this evaluation, each once' USING ERRCODE = '22023';
 END IF;

 FOR v_player IN SELECT (p ->> 'squad_player_id')::uuid FROM jsonb_array_elements(p_players) p LOOP
  SELECT e INTO v_entry FROM jsonb_array_elements(v_list) e WHERE e ->> 'squad_player_id' = v_player::text;
  v_progress := coalesce(v_entry -> 'progress', '[]'::jsonb);
  IF jsonb_typeof(v_progress) <> 'array' OR jsonb_typeof(coalesce(v_entry -> 'add', '[]'::jsonb)) <> 'array' THEN
   RAISE EXCEPTION 'Progress and added objectives come as lists' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(array_agg(po.id), '{}') INTO v_open FROM public.player_objectives po
   WHERE po.squad_player_id = v_player AND po.status = 'open';
  v_seen := '{}';
  FOR v_row IN SELECT e FROM jsonb_array_elements(v_progress) e LOOP
   IF jsonb_typeof(v_row) <> 'object' OR jsonb_typeof(v_row -> 'player_objective_id') IS DISTINCT FROM 'string'
     OR coalesce(v_row ->> 'status', '') NOT IN ('not_yet', 'some_progress', 'on_track', 'met') THEN
    RAISE EXCEPTION 'Each objective gets Not yet, Some progress, On track or Met' USING ERRCODE = '22023';
   END IF;
   v_oid := (v_row ->> 'player_objective_id')::uuid;
   IF NOT v_oid = ANY (v_open) OR v_oid = ANY (v_seen) THEN
    RAISE EXCEPTION 'Progress is for a player''s open objectives, each once' USING ERRCODE = '22023';
   END IF;
   v_seen := v_seen || v_oid;
   v_status := v_row ->> 'status';
   INSERT INTO public.objective_progress (evaluation_id, player_objective_id, status) VALUES (v_evaluation, v_oid, v_status);
   IF v_status = 'met' THEN
    UPDATE public.player_objectives SET status = 'met', retired_at = now() WHERE id = v_oid;
   END IF;
  END LOOP;
  IF cardinality(v_open) <> cardinality(v_seen) THEN
   RAISE EXCEPTION 'Say how each of a player''s objectives is going' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_entry -> 'add', '[]'::jsonb)) a WHERE jsonb_typeof(a) <> 'string') THEN
   RAISE EXCEPTION 'An objective is one line of 1 to 120 characters' USING ERRCODE = '22023';
  END IF;
  FOR v_title IN SELECT e FROM jsonb_array_elements_text(coalesce(v_entry -> 'add', '[]'::jsonb)) e LOOP
   IF v_title <> btrim(v_title) OR char_length(v_title) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'An objective is one line of 1 to 120 characters' USING ERRCODE = '22023';
   END IF;
   SELECT sp.position INTO v_position FROM public.squad_players sp WHERE sp.id = v_player;
   IF v_position IS NULL OR v_position NOT IN ('Goalkeeper', 'Defender', 'Midfielder', 'Attacker') THEN
    RAISE EXCEPTION 'Give them a position first' USING ERRCODE = '22023';
   END IF;
   IF EXISTS (SELECT 1 FROM public.player_objectives po
       WHERE po.squad_player_id = v_player AND po.status = 'open' AND lower(po.title) = lower(v_title)) THEN
    RAISE EXCEPTION 'They are already working on that objective' USING ERRCODE = '22023';
   END IF;
   SELECT s INTO v_slot FROM unnest(ARRAY[1, 2]::smallint[]) s
    WHERE NOT EXISTS (SELECT 1 FROM public.player_objectives po
      WHERE po.squad_player_id = v_player AND po.status = 'open' AND po.slot = s)
    ORDER BY s LIMIT 1;
   IF v_slot IS NULL THEN
    RAISE EXCEPTION 'A player works on up to two objectives at once' USING ERRCODE = '22023';
   END IF;
   -- TRAK-821: the player's own choice from their self-reflection for this report day, added by the coach, is theirs.
   -- TRAK-838: sent with the report, so shared now: the player's page and their next self-reflection have it at once.
   INSERT INTO public.player_objectives (squad_player_id, slot, title, source, created_by, shared_at)
    VALUES (v_player, v_slot, v_title,
      CASE WHEN EXISTS (SELECT 1 FROM public.player_reflections r WHERE r.squad_player_id = v_player AND r.report_day = p_due_on
          AND lower(r.next_title) = lower(v_title)) THEN 'player' ELSE 'own' END, auth.uid(), now());
  END LOOP;

  -- TRAK-824: homework for a band rated low (Developing or Difficult; Exploring in stages): a drill, 1 to 3 times a
  -- week, one per band.
  v_hw := coalesce(v_entry -> 'homework', '[]'::jsonb);
  IF jsonb_typeof(v_hw) <> 'array' THEN
   RAISE EXCEPTION 'Homework is one drill a band, 1 to 3 times a week' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(v_hw) > 0 THEN
   IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_hw) h
       WHERE jsonb_typeof(h) <> 'object' OR coalesce(h ->> 'area', '') NOT IN ('technical', 'tactical', 'physical', 'attitude')
         OR jsonb_typeof(h -> 'drill') IS DISTINCT FROM 'string' OR jsonb_typeof(h -> 'per_week') IS DISTINCT FROM 'number'
         OR h ->> 'per_week' NOT IN ('1', '2', '3'))
     OR (SELECT count(DISTINCT h ->> 'area') FROM jsonb_array_elements(v_hw) h) <> jsonb_array_length(v_hw) THEN
    RAISE EXCEPTION 'Homework is one drill a band, 1 to 3 times a week' USING ERRCODE = '22023';
   END IF;
   IF NOT public.feature_on('idp') THEN
    RAISE EXCEPTION 'Homework is switched off for your academy' USING ERRCODE = '42501';
   END IF;
   SELECT p INTO v_rated FROM jsonb_array_elements(p_players) p WHERE p ->> 'squad_player_id' = v_player::text;
   IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_hw) h
       WHERE (v_rated ->> (h ->> 'area'))::numeric > CASE WHEN v_rated ->> 'scale' = 'stages' THEN 0 ELSE 4 END) THEN
    RAISE EXCEPTION 'Homework is for a band rated Developing or lower' USING ERRCODE = '22023';
   END IF;
   IF v_next IS NULL THEN
    RAISE EXCEPTION 'No homework after the season''s last report day' USING ERRCODE = '22023';
   END IF;
   INSERT INTO public.player_homework (squad_player_id, evaluation_id, area, drill, per_week, starts_on, ends_on, created_by)
   SELECT v_player, v_evaluation, h ->> 'area', h ->> 'drill', (h ->> 'per_week')::smallint, p_due_on, v_next, auth.uid()
   FROM jsonb_array_elements(v_hw) h;
  END IF;
 END LOOP;
 -- TRAK-528: each player's report as sent, once the objectives' answers are in.
 PERFORM trak_private.send_reports(v_evaluation);
 -- TRAK-531: these players' reports go now, whenever the day was first sent, with the note in both copies.
 UPDATE public.report_for_player r SET sent_at = now(),
   note = CASE WHEN btrim(coalesce(p ->> 'report_note', '')) <> '' THEN btrim(p ->> 'report_note') ELSE r.note END
  FROM jsonb_array_elements(p_players) p
  WHERE r.evaluation_id = v_evaluation AND r.squad_player_id = (p ->> 'squad_player_id')::uuid;
 UPDATE public.report_for_family r SET sent_at = now(), note = btrim(coalesce(p ->> 'report_note', ''))
  FROM jsonb_array_elements(p_players) p
  WHERE r.evaluation_id = v_evaluation AND r.squad_player_id = (p ->> 'squad_player_id')::uuid;
 IF p_close IS FALSE THEN
  UPDATE public.season_evaluations SET closed_at = NULL WHERE id = v_evaluation;
 END IF;
 RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.publish_evaluation_with_objectives(uuid, date, jsonb, jsonb, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.publish_evaluation_with_objectives(uuid, date, jsonb, jsonb, boolean) TO authenticated;
COMMENT ON FUNCTION public.publish_evaluation_with_objectives(uuid, date, jsonb, jsonb, boolean) IS
  'TRAK-365, TRAK-528, TRAK-531, TRAK-821, TRAK-824, TRAK-838: publish_evaluation() plus each open objective''s progress, Met, and added objectives (the player''s own choice from their self-reflection as theirs; TRAK-838: shared as they are sent), homework for a band rated low until the next report day, then each player''s report as sent, with the note to the player and parents in both copies; p_close false keeps the report day open for the rest. All or nothing.';
