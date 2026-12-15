-- TRAK-837 (IDP 27/27, index TRAK-810). A new academy starts with the player development switches, idp and badges, and
-- with the player frame they need: the self-reflection, the homework page, the reports and My card are frame screens,
-- so idp without the frame would leave a player unable to send a self-reflection or open a report sent after the switch.
--
-- Existing academies keep the switches they have (Imad, 15 Dec): the two demo academies stay as they are while they are
-- in their demo phase, and the test academy has all three already. So there is no backfill. This folds in TRAK-708
-- step 2 (#942, closed 15 Dec) without its backfill.
--
-- The trigger that gives a new academy its switches was last redefined in 20261206085000 (awards); its list is kept.
--
--   way back for one academy:
--   DELETE FROM public.academy_features WHERE organization_id = '<academy id>' AND feature IN ('idp', 'badges', 'player_frame');

CREATE OR REPLACE FUNCTION public.new_academy_starts_with_events_on()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.academy_features(organization_id, feature)
  SELECT NEW.id, f FROM unnest(ARRAY['events', 'games', 'training', 'family_look', 'season_plan', 'tasks', 'announcements', 'squad_grid',
                                     'awards', 'player_frame', 'idp', 'badges']) f
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
