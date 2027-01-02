import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { rosterSquad } from '@/lib/roster-squad'

/* TRAK-726 (player look 3/15): the player's shirt number and squad, for the frame's badge and My card. The number is the
   one on the coach's roster (an active row); with none there, the one the player gave at sign-up (player_details). The
   squad is the roster's only, as on Home and Profile. RLS
   lets a player read his own rows of both ("Players read own squad record", "Players can read own details"), and a
   linked parent the child's (TRAK-1119: "Parents read squad players for child", "Parents can read linked child details"). */

export type PlayerShirt = { shirt: number | null; squad: string | null }

export const playerShirtKey = (userId: string) => ['player-shirt', userId] as const

export function usePlayerShirt(userId: string | undefined) {
  return useQuery({
    queryKey: playerShirtKey(userId ?? ''),
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }): Promise<PlayerShirt> => {
      const [roster, details] = await Promise.all([
        supabase.from('squad_players').select('age_group, status, shirt_number').eq('linked_player_id', userId!).abortSignal(signal),
        supabase.from('player_details').select('shirt_number').eq('user_id', userId!).abortSignal(signal).maybeSingle(),
      ])
      if (roster.error) throw roster.error
      if (details.error) throw details.error
      const onRoster = roster.data.find(row => row.status === 'active' && row.shirt_number != null)?.shirt_number
      return { shirt: onRoster ?? details.data?.shirt_number ?? null, squad: rosterSquad(roster.data) }
    },
  })
}
