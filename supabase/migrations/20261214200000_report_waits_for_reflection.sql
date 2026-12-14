-- TRAK-820 (IDP 10/27, spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the report opens after the
-- self-reflection. With the academy's idp switch on, a report sent to the player since the switch went on waits until
-- the player has sent their self-reflection for its report day. my_locked_reports() names those reports for the
-- signed-in player, and the app shows them locked with Start. Reports sent before the switch went on never wait, and
-- parents and coaches get none: their copies never wait. The lock asks for the self-reflection; it guards nothing, so
-- the report's rows stay readable as before.
CREATE FUNCTION public.my_locked_reports()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT r.evaluation_id
  FROM public.report_for_player r
  JOIN public.squad_players sp ON sp.id = r.squad_player_id
  JOIN public.academy_features f ON f.organization_id = sp.organization_id AND f.feature = 'idp'
  WHERE sp.linked_player_id = (SELECT auth.uid())
    AND r.sent_at >= f.switched_on_at
    AND NOT EXISTS (SELECT 1 FROM public.player_reflections pr
                    WHERE pr.squad_player_id = r.squad_player_id AND pr.report_day = (r.report ->> 'report_day')::date);
$$;
REVOKE ALL ON FUNCTION public.my_locked_reports() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_locked_reports() TO authenticated;
