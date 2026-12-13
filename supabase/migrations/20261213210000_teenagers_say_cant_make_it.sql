-- ============================================================
-- TRAK-808 (Kostas, 13 Dec): everyone counts as coming, and a teenager says
-- "Can't make it" for themselves. From 13, a player reports (and undoes, and
-- reads) their own absences, whatever their academy's consent age. Under 13,
-- a linked guardian reports, as before.
--
-- TRAK-183 (20261015160000) tied this to the academy's consent age
-- (TRAK-177), which is 18 at every live academy, so no under-18 player could
-- say it. The consent age still decides who agrees to Trak keeping a
-- player's records: that is unchanged, and so is the check that nothing is
-- recorded until consent is in place. Every other check of absence_target
-- stays: published, events on, current squad, not cancelled, before kickoff
-- in the academy's zone.
-- ============================================================

-- The age from which a player reports their own absences.
CREATE FUNCTION trak_private.own_absence_age()
RETURNS integer
LANGUAGE sql IMMUTABLE
SET search_path TO ''
AS $function$ SELECT 13 $function$;
REVOKE ALL ON FUNCTION trak_private.own_absence_age() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION trak_private.own_absence_age() TO authenticated, service_role;

-- Whether this player reports their own absences. No date of birth: no.
CREATE FUNCTION trak_private.reports_own_absence(p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT COALESCE(public.player_age_years(p_user) >= trak_private.own_absence_age(), false);
$function$;
REVOKE ALL ON FUNCTION trak_private.reports_own_absence(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION trak_private.reports_own_absence(uuid) TO authenticated, service_role;

-- As 20261015160000, with the age rule above. Answers only for the caller.
CREATE OR REPLACE FUNCTION trak_private.my_own_absence_row(p_squad_player_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.squad_players sp
    WHERE sp.id = p_squad_player_id AND sp.linked_player_id = (SELECT auth.uid())
  ) AND trak_private.reports_own_absence((SELECT auth.uid()));
$function$;

ALTER POLICY "Players who consent for themselves read their own absences" ON public.event_absences
  RENAME TO "Players from 13 read their own absences";

-- As 20261017140000, with one change: the player themselves may report from 13.
CREATE OR REPLACE FUNCTION trak_private.absence_target(p_event_id uuid, p_child uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_event public.coach_calendar_events;
  v_squad_player uuid;
  v_deadline timestamptz;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    EXISTS (
      SELECT 1 FROM public.player_parent_links l
      WHERE l.player_user_id = p_child AND l.parent_user_id = auth.uid()
    )
    OR (p_child = auth.uid()
        AND trak_private.reports_own_absence(p_child))
  ) THEN
    RAISE EXCEPTION 'Only a linked guardian, or the player themselves from age 13, can say a child can''t make it' USING ERRCODE = '42501';
  END IF;
  IF public.player_consent_required(p_child) THEN
    RAISE EXCEPTION 'Waiting for consent: nothing is recorded about this child until a guardian approves' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_event FROM public.coach_calendar_events WHERE id = p_event_id;
  SELECT sp.id INTO v_squad_player FROM public.squad_players sp
  WHERE sp.linked_player_id = p_child
    AND sp.coach_user_id = v_event.coach_user_id
    AND sp.organization_id = v_event.organization_id
    AND sp.status <> 'coach_departed'
    AND (v_event.squad IS NULL OR sp.age_group = v_event.squad)
  LIMIT 1;
  IF NOT FOUND OR v_event.id IS NULL OR NOT v_event.published THEN
    RAISE EXCEPTION 'This event is not available for this child' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.academy_features f
                 WHERE f.organization_id = v_event.organization_id AND f.feature = 'events') THEN
    RAISE EXCEPTION 'Events are switched off for this academy' USING ERRCODE = '42501';
  END IF;
  IF v_event.status = 'cancelled' THEN
    RAISE EXCEPTION 'This event is cancelled' USING ERRCODE = '42501';
  END IF;

  v_deadline := CASE
    WHEN v_event.event_date IS NULL THEN v_event.starts_at
    WHEN v_event.start_time IS NULL
      THEN (v_event.event_date + 1)::timestamp AT TIME ZONE trak_private.academy_time_zone(v_event.organization_id)
    ELSE (v_event.event_date + v_event.start_time) AT TIME ZONE trak_private.academy_time_zone(v_event.organization_id)
  END;
  IF now() >= v_deadline THEN
    RAISE EXCEPTION 'This event has started; tell the coach directly' USING ERRCODE = '42501';
  END IF;
  RETURN v_squad_player;
END;
$function$;
