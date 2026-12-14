-- TRAK-821 (IDP 11/27, spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the coach reads the self-reflections on
-- report day and can add the player's own choice of what to work on next as one of their two objectives. As
-- 20261123090000, with one change: an added objective that is the player's choice in their self-reflection for this
-- report day is stored as theirs (source 'player', allowed since TRAK-818); every other added one stays 'own'. Two at
-- a time is refused here as before.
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
   INSERT INTO public.player_objectives (squad_player_id, slot, title, source, created_by)
    VALUES (v_player, v_slot, v_title,
      CASE WHEN EXISTS (SELECT 1 FROM public.player_reflections r WHERE r.squad_player_id = v_player AND r.report_day = p_due_on
          AND lower(r.next_title) = lower(v_title)) THEN 'player' ELSE 'own' END, auth.uid());
  END LOOP;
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
  'TRAK-365, TRAK-528, TRAK-531, TRAK-821: publish_evaluation() plus each open objective''s progress, Met, and added objectives (the player''s own choice from their self-reflection as theirs), then each player''s report as sent, with the note to the player and parents in both copies; p_close false keeps the report day open for the rest. All or nothing.';
