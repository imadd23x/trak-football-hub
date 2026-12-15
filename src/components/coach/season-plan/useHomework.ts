import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import type { Band } from '@/lib/self-reflection'

/* TRAK-826 (IDP 16/27, index TRAK-810): the homework the coach's players were given (row security keeps it to theirs),
   with the weeks each Done fell in. Report day shows last time's under each band; Tasks lists them. */

export type GivenHomework = {
  id: string; playerId: string; player: string; squad: string | null
  /** TRAK-841: a set drill, or the coach's own (title, no drill). */
  area: Band; drill: string | null; title: string | null; per_week: number; starts_on: string; ends_on: string
  /** The week of each Done, 0 for the first seven days. */
  weeks: number[]
}

export const coachHomeworkKey = (coachId: string) => ['coach', coachId, 'homework'] as const

export function useCoachHomework(coachId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: coachHomeworkKey(coachId ?? ''), enabled: !!coachId && enabled,
    queryFn: async (): Promise<GivenHomework[]> => {
      const { data, error } = await supabase.from('player_homework')
        .select('id, squad_player_id, area, drill, title, per_week, starts_on, ends_on, homework_done(week), squad_players(player_name, age_group)')
        .order('starts_on', { ascending: false }).order('area')
      if (error) throw error
      return (data ?? []).map(row => ({
        id: row.id, playerId: row.squad_player_id, player: row.squad_players?.player_name ?? '', squad: row.squad_players?.age_group?.trim() ?? null,
        area: row.area as Band, drill: row.drill, title: row.title, per_week: row.per_week, starts_on: row.starts_on, ends_on: row.ends_on,
        weeks: (row.homework_done ?? []).map(done => done.week),
      }))
    },
  })
}
