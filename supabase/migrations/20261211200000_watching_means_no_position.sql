-- TRAK-795 (Kostas, 11 Dec): watching means "no position yet". A coach who answered Not yet, then placed everyone,
-- still saw every player as Watching, apart from their line, until each was given objectives. Now:
--  * placing a player ends their watch, whatever the answer to "Do you know where they play yet?";
--  * watch_players() skips a placed player, as it already skips one with objectives;
--  * the watches of players already placed end here, once.
-- Both functions are as TRAK-353 (set_player_position) and TRAK-355 (watch_players) wrote them, plus these lines.

CREATE OR REPLACE FUNCTION public.set_player_position(p_squad_player_id uuid, p_position text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_from text;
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
 IF p_position IS NULL OR p_position NOT IN ('Goalkeeper', 'Defender', 'Midfielder', 'Attacker') THEN
  RAISE EXCEPTION 'A position is Goalkeeper, Defender, Midfielder or Attacker' USING ERRCODE = '22023';
 END IF;
 SELECT sp.position INTO v_from FROM public.squad_players sp WHERE sp.id = p_squad_player_id FOR UPDATE;
 -- TRAK-795: a placed player isn't watched, even when the position is the one they had.
 DELETE FROM public.player_watches WHERE squad_player_id = p_squad_player_id;
 IF v_from IS NOT DISTINCT FROM p_position THEN RETURN p_position; END IF;
 UPDATE public.squad_players SET position = p_position WHERE id = p_squad_player_id;
 DELETE FROM public.squad_player_also_plays WHERE squad_player_id = p_squad_player_id AND position = p_position;
 INSERT INTO public.squad_position_history (squad_player_id, from_position, to_position, changed_by)
  VALUES (p_squad_player_id, v_from, p_position, auth.uid());
 RETURN p_position;
END $$;

CREATE OR REPLACE FUNCTION public.watch_players(p_squad_player_ids uuid[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 v_id uuid;
 v_n integer := 0;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_coach() THEN
  RAISE EXCEPTION 'Only a coach watches players' USING ERRCODE = '42501';
 END IF;
 IF NOT public.feature_on('season_plan') THEN
  RAISE EXCEPTION 'The season plan is switched off for your academy' USING ERRCODE = '42501';
 END IF;
 FOREACH v_id IN ARRAY coalesce(p_squad_player_ids, '{}') LOOP
  IF v_id IS NULL OR NOT public.squad_player_is_mine(v_id) THEN
   RAISE EXCEPTION 'Not authorized for this squad player' USING ERRCODE = '42501';
  END IF;
  IF trak_private.squad_player_consent_required(v_id) THEN
   RAISE EXCEPTION 'Waiting for consent: nothing is recorded about this player yet' USING ERRCODE = '42501';
  END IF;
  CONTINUE WHEN EXISTS (SELECT 1 FROM public.player_objectives po WHERE po.squad_player_id = v_id AND po.status = 'open');
  -- TRAK-795: a placed player isn't watched.
  CONTINUE WHEN EXISTS (SELECT 1 FROM public.squad_players sp WHERE sp.id = v_id
    AND sp.position IN ('Goalkeeper', 'Defender', 'Midfielder', 'Attacker'));
  INSERT INTO public.player_watches (squad_player_id, since, started_by) VALUES (v_id, now(), auth.uid())
   ON CONFLICT (squad_player_id) DO UPDATE SET since = now(), started_by = auth.uid();
  v_n := v_n + 1;
 END LOOP;
 RETURN v_n;
END $$;
COMMENT ON FUNCTION public.watch_players(uuid[]) IS
  'TRAK-355: watches the coach''s consented players instead of setting them up now, restarting any running clock. Checks the coach, the squad, consent and the season_plan switch. TRAK-795: a player with a position is skipped.';

-- TRAK-795: the watches of players already placed end.
DELETE FROM public.player_watches pw
 USING public.squad_players sp
 WHERE sp.id = pw.squad_player_id AND sp.position IN ('Goalkeeper', 'Defender', 'Midfielder', 'Attacker');
