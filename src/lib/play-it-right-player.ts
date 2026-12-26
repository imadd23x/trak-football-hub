import { useMemo, useSyncExternalStore } from 'react'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { differenceInCalendarWeeks } from 'date-fns'
import { MOMENTS, PARTS, type Moment, type Part } from '@/lib/library/play-it-right'
import { loadCurriculum, maySee } from '@/lib/library/curriculum'
import { ageFromDateOfBirth } from '@/lib/consent'

/* TRAK-776 (Stats and Development 3/6, index TRAK-773): Play It Right for players, in Development. The old weekly plan
   has 18 weeks, each on one part of the code (week 1 Commitment, 2 Behaviour and attitude, 3 Sportsmanship…, week 7
   Commitment again). A player's week 1 is the week their account started; after week 18 the plan goes round again.
   Only "make the call" moments for now (Kostas, 6 Dec); the rank moments and the 17–20 stories can come later. Nothing
   here is shown to a coach (Kostas, 5 Dec). */

/** The weeks of the old plan. */
export const PLAN_WEEKS = 18

/** "Make the call" moments, in the content's order. */
export const CALLS: Moment[] = MOMENTS.filter(m => m.type === 'mcq')

/** The plan's week (1–18) for a player whose account started on `started`, on `today`. Weeks start on Monday. */
export function planWeek(started: Date | null, today: Date = new Date()): number {
  const weeks = started ? differenceInCalendarWeeks(today, started, { weekStartsOn: 1 }) : 0
  return (((weeks % PLAN_WEEKS) + PLAN_WEEKS) % PLAN_WEEKS) + 1
}

/** A plan week's moments to play, in order. */
export const weekCalls = (week: number) => CALLS.filter(m => m.wk === week)

/** The part a plan week is on. */
export function partOfWeek(week: number): Part {
  const sec = weekCalls(week)[0]?.sec
  return PARTS.find(p => p.id === sec) ?? PARTS[0]
}

/** A part's moments to play, in the order the weeks bring them. */
export const partCalls = (part: Part) => CALLS.filter(m => m.sec === part.id).sort((a, b) => a.wk - b.wk)

/** Where Development's Play It Right lives, and a moment in it. */
export const PLAY_IT_RIGHT = '/player/development/play-it-right'
export const playMomentPath = (moment: Moment) => `${PLAY_IT_RIGHT}/${encodeURIComponent(moment.id)}`

/** TRAK-894 (B1): a coach's Play It Right homework, by its task, and a moment in it. */
export const homeworkPath = (taskId: string, moment?: Moment) =>
  `${PLAY_IT_RIGHT}/homework/${encodeURIComponent(taskId)}${moment ? `/${encodeURIComponent(moment.id)}` : ''}`

/** TRAK-998: a topic's own page. Its content comes with the app, so it opens offline too once it has loaded. */
export const topicPath = (topicId: string) => `${PLAY_IT_RIGHT}/topic/${encodeURIComponent(topicId)}`
/** TRAK-1016: its lesson, over the whole screen, so Back leaves the lesson and not the app. */
export const LESSON = `${PLAY_IT_RIGHT}/topic/:topicId/play`
export const lessonPath = (topicId: string) => `${topicPath(topicId)}/play`
export const useCurriculum = () =>
  useQuery({ queryKey: ['play-it-right-curriculum'], queryFn: loadCurriculum, staleTime: Infinity, networkMode: 'always' })

/** TRAK-1017: what decides which topics they see (maySee): their age, and whether a squad has them as a goalkeeper. */
export const useTopicPlayer = (userId: string | undefined) => useQuery({
  queryKey: ['play-it-right-player', userId],
  enabled: !!userId,
  staleTime: 60_000,
  queryFn: async ({ signal }): Promise<Parameters<typeof maySee>[1]> => {
    const [details, squads] = await Promise.all([
      supabase.from('player_details').select('date_of_birth').eq('user_id', userId!).abortSignal(signal).maybeSingle(),
      supabase.from('squad_players').select('position').eq('linked_player_id', userId!).eq('status', 'active').abortSignal(signal),
    ])
    if (details.error) throw details.error
    if (squads.error) throw squads.error
    const born = details.data?.date_of_birth
    return { age: born ? ageFromDateOfBirth(born) : null, position: squads.data.some(s => s.position === 'Goalkeeper') ? 'Goalkeeper' : null }
  },
})

/** The homework's part and its five moments, in the order the coach's send stored them (TRAK-892's
 *  my_play_it_right_homework: only the player it was sent to reads it). Null when there's none. */
export function useHomeworkMoments(userId: string | undefined, taskId: string | undefined) {
  return useQuery({
    queryKey: ['play-it-right-homework', userId, taskId],
    enabled: !!userId && !!taskId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_play_it_right_homework', { p_task_id: taskId! })
      // Not this player's (or gone), or not a real id (22P02, TRAK-911): nothing to show, and no point asking again.
      if (error?.code === '42501' || error?.code === '22P02') return null
      if (error) throw error
      const row = data?.[0]
      if (!row) return null
      const part = PARTS.find(p => p.id === row.part)
      return part ? { part, run: row.moment_ids.map(id => CALLS.find(m => m.id === id)).filter((m): m is Moment => !!m) } : null
    },
  })
}

/** TRAK-777: the moments a moment's Next leads through: this week's when it is one of this week's, else its part's. */
export function runOf(moment: Moment, week: number): Moment[] {
  if (moment.wk === week) return weekCalls(week)
  return partCalls(PARTS.find(p => p.id === moment.sec) ?? PARTS[0])
}

/** The first moment of a run not played yet; all played, the first again. */
export const toPlay = (run: Moment[], played: ReadonlySet<string>) => run.find(m => !played.has(m.id)) ?? run[0]

/** The moment after this one in its run not played yet, or null for Done. */
export function nextAfter(run: Moment[], moment: Moment, played: ReadonlySet<string>): Moment | null {
  const at = run.findIndex(m => m.id === moment.id)
  return run.slice(at + 1).find(m => !played.has(m.id)) ?? null
}

/** TRAK-777: the moments played on this visit, by account, shown at once while TRAK-778 saves them. */
const playedBy = new Map<string, ReadonlySet<string>>()
const listeners = new Set<() => void>()
const NONE: ReadonlySet<string> = new Set()
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

/** TRAK-778: the moments the player has played, from their account (only they can read it), with this visit's. A
 *  moment played is saved once, quietly; if saving fails it still counts on this visit. No call and no score is sent. */
export function usePlayed(userId: string | undefined) {
  const saved = useQuery({
    queryKey: ['play-it-right-played', userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('play_it_right_played').select('moment_id').abortSignal(signal)
      if (error) throw error
      return data.map(r => r.moment_id)
    },
  })
  const visit = useSyncExternalStore(subscribe, () => (userId && playedBy.get(userId)) || NONE)
  const played = useMemo<ReadonlySet<string>>(() => new Set([...(saved.data ?? []), ...visit]), [saved.data, visit])
  const markPlayed = (momentId: string) => {
    if (!userId || played.has(momentId)) return
    playedBy.set(userId, new Set([...visit, momentId]))
    listeners.forEach(l => l())
    void supabase.from('play_it_right_played').upsert({ moment_id: momentId }, { onConflict: 'user_id,moment_id', ignoreDuplicates: true })
      .then(({ error }) => { if (error) console.warn('Play It Right: a moment played was not saved', error.message) })
  }
  // Known, or not to be had for now (it failed, or there's no signal): what this visit played still counts.
  const ready = !saved.isPending || saved.fetchStatus === 'paused'
  return { played, markPlayed, ready }
}
