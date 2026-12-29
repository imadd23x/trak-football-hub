import { differenceInCalendarDays, parseISO } from 'date-fns'
import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { i18n } from './i18n'
import { toPlayerEvent } from './player-events'
import type { Focus } from './self-reflection'
import { trainingEnd, type TrainingEvent } from './training/sessions'

/* TRAK-1054 (Player onboarding 10/11, index TRAK-1044): when My focus asks "Did you get to try it?". */

/** `over`: the day of the first training that ended after the answers were sent, once it has. `ahead`: the day of the next
 *  one still to end. Null when there's none. */
export type FocusTrainings = { over: string | null; ahead: string | null }

/** A training's end is an instant the database set on the academy's clock, so this phone's zone doesn't matter. */
export function focusTrainings(rows: TrainingEvent[], sentAt: string, now: number): FocusTrainings {
  const since = rows.flatMap(row => {
    const event = toPlayerEvent(row)
    return event?.kind === 'training' && event.status !== 'cancelled' ? [{ end: trainingEnd(row), date: event.date }] : []
  }).filter(training => training.end > Date.parse(sentAt)).sort((a, b) => a.end - b.end)
  return { over: since.length && since[0].end <= now ? since[0].date : null, ahead: since.find(training => training.end > now)?.date ?? null }
}

/** Undefined while it's read, or if it couldn't be: My focus then says nothing about training. */
export function useFocusTrainings(focus: Focus | null | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['focus-trainings', user?.id, focus?.squadPlayerId, focus?.sentAt],
    enabled: !!user && !!focus,
    // Home left open before training: coming back to it asks.
    refetchOnWindowFocus: true,
    queryFn: async () => {
      // One without a time lasts its whole day, so a day earlier.
      const from = new Date(Date.parse(focus!.sentAt) - 86_400_000).toISOString()
      const { data, error } = await supabase.rpc('child_events', { p_child: user!.id }).eq('event_type', 'training').gte('starts_at', from).order('starts_at')
      if (error) throw error
      return focusTrainings(data, focus!.sentAt, Date.now())
    },
  })
}

/** "Tuesday" (Greek with its article, "την Τρίτη"); null from a week away on, when the day's name is another week's too. */
export const nearDay = (date: string | null | undefined): string | null =>
  date && Math.abs(differenceInCalendarDays(parseISO(date), new Date())) <= 6
    ? i18n.t(`seasonPlan:onDay_${parseISO(date).getDay()}` as 'seasonPlan:onDay_0') : null
