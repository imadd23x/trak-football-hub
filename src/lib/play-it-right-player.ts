import { useMemo, useSyncExternalStore } from 'react'
import type { User } from '@supabase/supabase-js'
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { differenceInCalendarWeeks, startOfWeek } from 'date-fns'
import { MOMENTS, PARTS, type Moment, type Part } from '@/lib/library/play-it-right'
import { curriculumQuery, maySee, topicById, topicsOf, weekOf, type Curriculum, type Topic } from '@/lib/library/curriculum'
import { ageFromDateOfBirth } from '@/lib/consent'
import { useLanguage } from '@/lib/i18n'
import { taskGroup, tasksToShow, useMyTasks, type MyTask } from '@/lib/tasks'

/* Play It Right for players, in Development. The plan has 18 weeks; a player's week 1 is the week their account started,
   and after week 18 it goes round again (TRAK-776). Nothing here is shown to a coach (Kostas, 5 Dec).
   TRAK-1002 (new look 7/15, index TRAK-1011): a week is four topics, one of each area, and Goalkeeping too for a
   goalkeeper in the weeks that have it. The old moments are only in homework a coach sent (TRAK-894), until TRAK-1007. */

/** The weeks of the plan. */
export const PLAN_WEEKS = 18

/** The old "make the call" moments, in the content's order. */
export const CALLS: Moment[] = MOMENTS.filter(m => m.type === 'mcq')

/** The plan's week (1–18) for a player whose account started on `started`, on `today`. Weeks start on Monday. */
export function planWeek(started: Date | null, today: Date = new Date()): number {
  const weeks = started ? differenceInCalendarWeeks(today, started, { weekStartsOn: 1 }) : 0
  return (((weeks % PLAN_WEEKS) + PLAN_WEEKS) % PLAN_WEEKS) + 1
}

/** Where Development's Play It Right lives. */
export const PLAY_IT_RIGHT = '/player/development/play-it-right'

/** TRAK-894 (B1): a coach's Play It Right homework, by its task, and a moment in it. */
export const homeworkPath = (taskId: string, moment?: Moment) =>
  `${PLAY_IT_RIGHT}/homework/${encodeURIComponent(taskId)}${moment ? `/${encodeURIComponent(moment.id)}` : ''}`

/** TRAK-998: a topic's own page. Its content comes with the app, so it opens offline too once it has loaded. */
export const topicPath = (topicId: string) => `${PLAY_IT_RIGHT}/topic/${encodeURIComponent(topicId)}`
/** TRAK-1016: its lesson, over the whole screen, so Back leaves the lesson and not the app. */
export const LESSON = `${PLAY_IT_RIGHT}/topic/:topicId/play`
export const lessonPath = (topicId: string) => `${topicPath(topicId)}/play`
/** TRAK-1019: the lesson with only the topic's practice in it, to beat their best. */
export const PRACTICE = 'practice'
export const practicePath = (topicId: string) => `${lessonPath(topicId)}?${PRACTICE}`
/** The topics, in the language showing (TRAK-1006). */
export function useCurriculum(enabled = true) {
  const { language } = useLanguage()
  return useQuery({ ...curriculumQuery(language), enabled })
}

/** TRAK-1017: what decides which topics they see (maySee): their age, and whether a squad has them as a goalkeeper. */
export interface TopicPlayer { born: string | null; position: string | null }
export const ageOf = ({ born, position }: TopicPlayer, today?: Date) => ({ age: born ? ageFromDateOfBirth(born, today) : null, position })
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
    return { born: details.data?.date_of_birth ?? null, position: squads.data.some(s => s.position === 'Goalkeeper') ? 'Goalkeeper' : null }
  },
})

/** The topics of a player's week on `today`, in order: the plan's, and Goalkeeping first for a goalkeeper. In place of one
 *  above their age, the next of its area they may see and hadn't played when the week started; with all of them played,
 *  the first. Age and plays are as they were on Monday, so a topic stays in its week once it is played. */
export function weekTopics(c: Curriculum, started: Date | null, player: TopicPlayer, playedAt: ReadonlyMap<string, string>, today = new Date()): Topic[] {
  const monday = startOfWeek(today, { weekStartsOn: 1 })
  const { topics, keepers } = weekOf(c, planWeek(started, today))!
  const mine = ageOf(player, monday)
  const before = (topic: Topic) => topic.rounds.every(r => r.type === 'do' || new Date(playedAt.get(r.id) ?? monday) < monday)
  const four = topics.map(topic => {
    if (maySee(topic, mine)) return topic
    const others = topicsOf(c, topic.area).filter(t => maySee(t, mine) && !t.alwaysOpen && !t.keepersOnly)
    return others.find(t => !before(t)) ?? others[0]
  })
  return keepers && maySee(keepers, mine) ? [keepers, ...four] : four
}

/** A coach's homework as their send stored it (TRAK-892's my_play_it_right_homework: only the player it was sent to reads
 *  it): one of the old parts and its five moments, or since TRAK-1003 a topic's id, its rounds and the coach's line. Null
 *  when there's none. It never changes once sent. */
const homeworkQuery = (userId: string | undefined, taskId: string | undefined) => ({
  queryKey: ['play-it-right-homework', userId, taskId],
  enabled: !!userId && !!taskId,
  staleTime: Infinity,
  queryFn: async () => {
    const { data, error } = await supabase.rpc('my_play_it_right_homework', { p_task_id: taskId! })
    // Not this player's (or gone), or not a real id (22P02, TRAK-911): nothing to show, and no point asking again.
    if (error?.code === '42501' || error?.code === '22P02') return null
    if (error) throw error
    return data?.[0] ?? null
  },
})
type Homework = NonNullable<Awaited<ReturnType<ReturnType<typeof homeworkQuery>['queryFn']>>>
const oldPart = (row: Homework) => PARTS.find(p => p.id === row.part)

/** The homework's part and its five moments, in the order the coach's send stored them. Null when there's none, and for a
 *  topic (TRAK-1003). */
export function useHomeworkMoments(userId: string | undefined, taskId: string | undefined) {
  return useQuery({
    ...homeworkQuery(userId, taskId),
    select: row => {
      const part = row && oldPart(row)
      return part ? { part, run: row.moment_ids.map(id => CALLS.find(m => m.id === id)).filter((m): m is Moment => !!m) } : null
    },
  })
}

/** TRAK-1003: a homework task's topic and the coach's line, once known; `pending` while that's still being read. No topic:
 *  one of the old parts, or not homework at all (no `taskId`). */
export function useHomeworkTopic(userId: string | undefined, taskId: string | undefined) {
  const homework = useQuery(homeworkQuery(userId, taskId))
  const row = homework.data
  const isTopic = !!row && !oldPart(row)
  const curriculum = useCurriculum(isTopic)
  return {
    pending: (homework.isPending && homework.fetchStatus !== 'idle') || (isTopic && curriculum.isPending),
    topic: isTopic && curriculum.data ? topicById(curriculum.data, row.part) : undefined,
    why: row?.why_line ?? null,
  }
}

/** TRAK-1003: a topic a coach sent the player, not played to its end yet: the task, the topic's id and the coach's line. */
export interface TopicHomework { task: MyTask; topic: string; why: string | null }

/** TRAK-1003: the topics a coach sent the player that wait for them, soonest due first (tasksToShow). */
export function useTopicHomework(userId: string | undefined): TopicHomework[] {
  const tasks = useMyTasks()
  const now = Date.now()
  const open = userId ? tasksToShow(tasks.data ?? [], now).filter(task => task.source_type === 'play_it_right' && taskGroup(task, now) !== 'answered') : []
  const rows = useQueries({ queries: open.map(task => homeworkQuery(userId, task.task_id)) })
  return open.flatMap((task, i) => {
    const row = rows[i].data
    return row && !oldPart(row) ? [{ task, topic: row.part, why: row.why_line }] : []
  })
}

/** TRAK-777: the moments played on this visit and when, by account, shown at once while TRAK-778 saves them. */
const playedBy = new Map<string, ReadonlyMap<string, string>>()
const listeners = new Set<() => void>()
const NONE: ReadonlyMap<string, string> = new Map()
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

/** TRAK-778: the moments the player has played, from their account (only they can read it), with this visit's. A
 *  moment played is saved once, quietly; if saving fails it still counts on this visit. No call and no score is sent.
 *  TRAK-1002: `playedAt` has when each was played first, and `known` says that the account's are in it. */
export function usePlayed(userId: string | undefined) {
  const saved = useQuery({
    queryKey: ['play-it-right-played', userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('play_it_right_played').select('moment_id, played_at').abortSignal(signal)
      if (error) throw error
      return data.map((r): [string, string] => [r.moment_id, r.played_at])
    },
  })
  const visit = useSyncExternalStore(subscribe, () => (userId && playedBy.get(userId)) || NONE)
  const playedAt = useMemo<ReadonlyMap<string, string>>(() => new Map([...visit, ...(saved.data ?? [])]), [saved.data, visit])
  const played = useMemo<ReadonlySet<string>>(() => new Set(playedAt.keys()), [playedAt])
  const markPlayed = (momentId: string) => {
    if (!userId || played.has(momentId)) return
    playedBy.set(userId, new Map([...visit, [momentId, new Date().toISOString()]]))
    listeners.forEach(l => l())
    void supabase.from('play_it_right_played').upsert({ moment_id: momentId }, { onConflict: 'user_id,moment_id', ignoreDuplicates: true })
      .then(({ error }) => { if (error) console.warn('Play It Right: a moment played was not saved', error.message) })
  }
  // Known, or not to be had for now (it failed, or there's no signal): what this visit played still counts.
  const ready = !saved.isPending || saved.fetchStatus === 'paused'
  return { played, playedAt, markPlayed, ready, known: !!saved.data, saved }
}

/** TRAK-1002: all that Play It Right needs to know: the topics, who the player is, what they played, and with those the
 *  topics of their week. */
export function usePlayItRight(user: Pick<User, 'id' | 'created_at'> | null) {
  const curriculum = useCurriculum()
  const player = useTopicPlayer(user?.id)
  const { playedAt, known, ...plays } = usePlayed(user?.id)
  const started = user?.created_at
  const week = useMemo(() => curriculum.data && player.data && known
    ? weekTopics(curriculum.data, started ? new Date(started) : null, player.data, playedAt) : undefined,
  [curriculum.data, player.data, known, playedAt, started])
  return { curriculum, player, week, ...plays }
}

/** The first of these reads that failed, or that waits for a signal, to say so and try again. */
export const unreadOf = (...reads: Pick<UseQueryResult, 'data' | 'isError' | 'fetchStatus' | 'isFetching' | 'refetch'>[]) =>
  reads.find(read => !read.data && (read.isError || read.fetchStatus === 'paused'))
