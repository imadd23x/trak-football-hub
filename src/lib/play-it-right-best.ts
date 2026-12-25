import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import type { TopicPlayer } from '@/lib/play-it-right-badges'

/* TRAK-1000 (Play It Right, new content 5/12): a player's own best at a practice, on their account (TRAK-997: only they
   read it, and the database keeps a number only when it beats the best), and the minute they are counting in. */

/** The best at this practice: null when there is none yet, undefined until it's known (or when it can't be). */
export function useBest(userId: string | undefined, roundId: string) {
  const client = useQueryClient()
  const key = ['play-it-right-best', userId]
  const all = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<Record<string, number>> => {
      const { data, error } = await supabase.from('play_it_right_best').select('round_id, best').abortSignal(signal)
      if (error) throw error
      return Object.fromEntries(data.map(r => [r.round_id, r.best]))
    },
  })
  const saving = useMutation({
    mutationFn: async (number: number) => {
      const { data, error } = await supabase.rpc('save_play_it_right_best', { p_round_id: roundId, p_best: number })
      if (error) throw error
      return data
    },
    onSuccess: best => {
      client.setQueryData<Record<string, number>>(key, known => ({ ...known, [roundId]: best }))
      void client.invalidateQueries({ queryKey: beatenKey(userId) })
    },
  })
  const best = all.data && (all.data[roundId] ?? null)
  return { best, save: saving.mutate, failed: saving.isError, saving: saving.isPending }
}

const beatenKey = (userId: string | undefined) => ['play-it-right-beaten', userId]
/** TRAK-1021: the days they beat a best of their own (TRAK-1014), for the New best badge. */
export const useBeaten = (userId: string | undefined) => useQuery({
  queryKey: beatenKey(userId),
  enabled: !!userId,
  staleTime: 60_000,
  queryFn: async ({ signal }) => {
    const { data, error } = await supabase.from('play_it_right_best').select('beaten_on').abortSignal(signal)
    if (error) throw error
    return data.flatMap(r => r.beaten_on)
  },
})

/** TRAK-1021: what decides which topics they see: their birth date, and whether a squad has them as a goalkeeper. */
export const useTopicPlayer = (userId: string | undefined) => useQuery({
  queryKey: ['play-it-right-player', userId],
  enabled: !!userId,
  staleTime: 60_000,
  queryFn: async ({ signal }): Promise<TopicPlayer> => {
    const [details, squads] = await Promise.all([
      supabase.from('player_details').select('date_of_birth').eq('user_id', userId!).abortSignal(signal).maybeSingle(),
      supabase.from('squad_players').select('position').eq('linked_player_id', userId!).eq('status', 'active').abortSignal(signal),
    ])
    if (details.error) throw details.error
    if (squads.error) throw squads.error
    return { born: details.data?.date_of_birth ?? null, keeper: squads.data.some(s => s.position === 'Goalkeeper') }
  },
})

/* One minute runs at a time. It lives in the tab, so a page the phone threw away and loaded again still has it. */
const MINUTE = 'trak-play-it-right-minute'
/** After this long nobody is still counting. */
const FORGOTTEN = 10 * 60_000

/** When this practice's minute started, if it is running or has just run out. */
export function minuteStarted(roundId: string): number | null {
  try {
    const { round, at } = JSON.parse(sessionStorage.getItem(MINUTE) ?? '{}') as { round?: string; at?: number }
    return round === roundId && typeof at === 'number' && at <= Date.now() && Date.now() - at < FORGOTTEN ? at : null
  } catch { return null }
}
export function startMinute(roundId: string): number {
  const at = Date.now()
  try { sessionStorage.setItem(MINUTE, JSON.stringify({ round: roundId, at })) } catch { /* It still runs on this page. */ }
  return at
}
export function endMinute() { try { sessionStorage.removeItem(MINUTE) } catch { /* Nothing was kept. */ } }
