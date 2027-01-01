import { createContext, useContext } from 'react'
import { useQuery, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { i18n } from '@/lib/i18n'

/* TRAK-85: a parked screen shows as designed, with a small "Coming soon" pill.
   Its actions stay visible; when tapped they say "Coming soon" and send
   nothing. The backend writes stay closed regardless (G7, TRAK-47): this is
   the screen being honest, not the protection. ParkedScreen provides it. */

export const ParkedContext = createContext(false)

/** In a parked screen: `if (parked) return comingSoon()` at the top of every
    handler that would write, call AI, share or download. */
export function useParked() {
  const parked = useContext(ParkedContext)
  return { parked, comingSoon: () => { toast(i18n.t('parked:comingSoon'), { description: i18n.t('parked:comingSoonDetail') }) } }
}

/* TRAK-124 (J8.1): a feature the operator switches on per academy, with no
   deploy (public.academy_features). The database enforces it; this only
   decides whether the screen shows the pill. Loading, a failed read or no
   feature all count as off. TRAK-283: Games is switched on the same way, and
   TRAK-294 Training, and TRAK-350 the season plan. TRAK-441: family_look is
   the family app in the coach's look, read for a player or parent through
   family_feature_on (feature_on knows only a coach's academy). TRAK-602: announcements, a coach's posts to a squad.
   TRAK-695: player_frame, the player app's seven sections in one frame, read for a player as family_look is.
   TRAK-716: squad_grid, Squad's players as picture tiles; player_pictures, a coach's pictures of their players.
   TRAK-724: player_look, the player frame in the next-gen look; retired by TRAK-856 (the look is always on), so no
   screen can read it any more. Its rows stay in academy_features, unused.
   TRAK-744: awards, a coach giving awards again (coach-side, through feature_on).
   TRAK-811: idp, the player development flow (IDP v7, index TRAK-810); badges, the player's badges on My card and Home. */
export type Feature = 'events' | 'games' | 'training' | 'season_plan' | 'family_look' | 'tasks' | 'announcements' | 'player_frame'
  | 'squad_grid' | 'player_pictures' | 'awards' | 'idp' | 'badges'

export function useFeature(feature?: Feature): boolean {
  return useFeatureState(feature).on
}

const featureQuery = (userId: string | undefined, feature: Feature | undefined) => ({
  queryKey: ['feature', userId, feature],
  queryFn: async () => {
    const { data, error } = await supabase.rpc(feature === 'family_look' || feature === 'player_frame' ? 'family_feature_on' : 'feature_on', { p_feature: feature! })
    if (error) throw error
    return data === true
  },
})

/** TRAK-1052: the switch every player page waits for, read before the first one opens. Only for a player who is on a
 *  squad: before that the answer is off. A failed read is left to the page. */
export const readPlayerFrame = (queries: QueryClient, userId: string) => queries.prefetchQuery(featureQuery(userId, 'player_frame'))

/** TRAK-350: also whether the switch has answered, for a screen that must not treat "not known yet" as off. A failed
 *  read counts as known, and off. */
export function useFeatureState(feature?: Feature): { on: boolean; known: boolean } {
  const { user } = useAuth()
  const { data, isSuccess, isError } = useQuery({ ...featureQuery(user?.id, feature), enabled: !!feature && !!user })
  return { on: data === true, known: isSuccess || isError }
}

/** TRAK-747: a switch as a player or parent reads it (family_feature_on), for one a coach reads through feature_on:
 *  awards. Loading, a failed read or no feature count as off. */
export function useFamilyFeature(feature: Feature): boolean {
  return useFamilyFeatureState(feature).on
}

/** TRAK-823: also whether the switch has answered, as useFeatureState. A failed read counts as known, and off. */
export function useFamilyFeatureState(feature: Feature): { on: boolean; known: boolean } {
  const { user } = useAuth()
  const { data, isSuccess, isError } = useQuery({
    queryKey: ['family-feature', user?.id, feature],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('family_feature_on', { p_feature: feature })
      if (error) throw error
      return data === true
    },
    enabled: !!user,
  })
  return { on: data === true, known: isSuccess || isError }
}
