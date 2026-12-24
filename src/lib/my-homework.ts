import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import type { Band } from '@/lib/self-reflection'
import { useShowFirst } from '@/lib/show-first'

/* TRAK-827 (IDP 17/27, index TRAK-810): the player's homework (row security shows the player their own, never a parent),
   with the week of each Done, and Done itself. mark_homework_done() counts no more than the weekly number in a week and
   nothing once it has ended (TRAK-824). */

/** TRAK-841: a set drill, or the coach's own (title and steps, no drill). */
export type MyHomework = { id: string; area: Band; drill: string | null; title: string | null; steps: string | null; per_week: number
  starts_on: string; ends_on: string; weeks: number[] }

export const myHomeworkKey = (userId: string | undefined) => ['player', userId, 'homework'] as const

export function useMyHomework(enabled = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: myHomeworkKey(user?.id), enabled: !!user && enabled,
    queryFn: async (): Promise<MyHomework[]> => {
      const { data, error } = await supabase.from('player_homework')
        .select('id, area, drill, title, steps, per_week, starts_on, ends_on, homework_done(week)').order('starts_on', { ascending: false }).order('area')
      if (error) throw error
      return (data ?? []).map(row => ({ id: row.id, area: row.area as Band, drill: row.drill, title: row.title, steps: row.steps, per_week: row.per_week,
        starts_on: row.starts_on, ends_on: row.ends_on, weeks: (row.homework_done ?? []).map(done => done.week) }))
    },
  })
}

/** Done, once. TRAK-991: the week's count changes at once, and goes back when the save fails. The list is read again
 *  either way, so a refusal ("Done for this week") shows what is true. */
export function useMarkHomeworkDone() {
  const { user } = useAuth()
  const reads = myHomeworkKey(user?.id)
  return useShowFirst<{ id: string; week: number }>({
    reads, thing: change => change.id,
    save: async ({ id }) => {
      const { error } = await supabase.rpc('mark_homework_done', { p_homework_id: id })
      if (error) throw error
    },
    show: ({ id, week }, client) => {
      const weeks = (change: (weeks: number[]) => number[]) => client.setQueryData<MyHomework[]>(reads,
        now => now?.map(homework => homework.id === id ? { ...homework, weeks: change(homework.weeks) } : homework))
      weeks(now => [...now, week])
      return () => weeks(now => now.filter((_, i) => i !== now.lastIndexOf(week)))
    },
  })
}
