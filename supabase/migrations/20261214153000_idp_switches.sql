-- TRAK-811 (IDP 1/27, index TRAK-810; Imad, 14 Dec): two per-academy switches for the player development flow (v7).
-- 'idp' holds the whole flow: four rating bands, self-reflection, the new report, homework, lines played and the
-- joining questions. 'badges' holds the badges on My card and Home. Both are on for Trak Test Academy only. New
-- academies don't get them yet; TRAK-837 turns them on for every academy and adds them to new ones.
--
--   switch on:  INSERT INTO public.academy_features(organization_id, feature) VALUES ('<academy id>', 'idp');
--   switch off: DELETE FROM public.academy_features WHERE organization_id = '<academy id>' AND feature = 'idp';
ALTER TABLE public.academy_features
  DROP CONSTRAINT academy_features_feature_check,
  ADD CONSTRAINT academy_features_feature_check
    CHECK (feature IN ('events', 'games', 'training', 'season_plan', 'family_look', 'tasks', 'announcements', 'demo',
                       'adult_squads', 'club_drills', 'player_frame', 'squad_grid', 'player_pictures', 'player_look',
                       'awards', 'idp', 'badges'));

-- By name, so a database without Trak Test Academy (a local one, a test run) simply gets no row.
INSERT INTO public.academy_features(organization_id, feature)
SELECT o.id, f.feature FROM public.organizations o CROSS JOIN (VALUES ('idp'), ('badges')) AS f(feature)
WHERE o.name = 'Trak Test Academy'
ON CONFLICT DO NOTHING;
