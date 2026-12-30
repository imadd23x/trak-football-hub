import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import type { Database } from '@/integrations/supabase/types'
import { currentLanguage, i18n } from '@/lib/i18n'

/* TRAK-579 (coach–player P02): the player's own tasks from TRAK-578's my_tasks(), and their answers. The database
   decides what a player may see and answer; this only reads it, answers, and orders it for the screen. */

export type MyTask = Database['public']['Functions']['my_tasks']['Returns'][number]

/** The button: the one answer the coach asked for, in the language showing (TRAK-677). "seen" is recorded on its own
 *  and never has one. */
export function answerWord(kind: string): string {
  if (kind === 'got_it') return i18n.t('common:taskGotIt')
  if (kind === 'done') return i18n.t('common:taskDone')
  if (kind === 'ready_for_review') return i18n.t('common:taskReadyForReview')
  return ''
}

/** TRAK-684 (fix 9): who sent it, by name: "From Coach Alex Ferguson"; "From Coach" with no name on file. */
export function fromCoach(name: string | null | undefined): string {
  const named = name?.trim()
  return named && named !== 'Coach' ? i18n.t('common:fromCoach', { name: named }) : i18n.t('common:taskFromCoach')
}

/** TRAK-677 (Makis's rules: who it's from, plus what it's about): "Training plan" or "Announcement"; nothing for a task
 *  the coach sent from "+", which is about itself. */
export function aboutWord(sourceType: string | null): string {
  if (sourceType === 'training_plan') return i18n.t('common:trainingPlan')
  if (sourceType === 'announcement') return i18n.t('common:taskAnnouncement')
  if (sourceType === 'play_it_right') return i18n.t('common:homework')
  return ''
}

const key = (userId?: string) => ['my-tasks', userId] as const

/* TRAK-669 (coach–player rename 2/6): the contract's three calls, by Makis's names. childId is the player; left out,
   the database reads the signed-in player (parents don't read or answer tasks yet, Kostas 25 Nov). */
const child = (childId?: string | null) => (childId ? { p_child: childId } : {})

/** The player's open tasks, through my_tasks. */
export async function fetchMyTasks(childId?: string | null): Promise<MyTask[]> {
  const { data, error } = await supabase.rpc('my_tasks', child(childId))
  if (error) throw error
  return data ?? []
}

/** The player answers their own copy of a task with the answer it asks for, through respond_to_task. */
export async function answerTask(taskId: string, childId?: string | null): Promise<void> {
  const { error } = await supabase.rpc('respond_to_task', { p_task_id: taskId, ...child(childId) })
  if (error) throw error
}

/** The player takes their answer back before the due time, through undo_task_response. */
export async function undoTask(taskId: string, childId?: string | null): Promise<void> {
  const { error } = await supabase.rpc('undo_task_response', { p_task_id: taskId, ...child(childId) })
  if (error) throw error
}

export function useMyTasks() {
  const { user } = useAuth()
  return useQuery({
    queryKey: key(user?.id),
    enabled: !!user,
    queryFn: () => fetchMyTasks(),
  })
}

/** Answer (or, with undo, take it back). The card changes at once; a refusal puts the list back as it was. */
export function useAnswerTask() {
  const { user } = useAuth()
  const client = useQueryClient()
  const tasks = key(user?.id)
  return useMutation({
    mutationFn: ({ taskId, undo }: { taskId: string; undo: boolean }) => (undo ? undoTask(taskId) : answerTask(taskId)),
    onMutate: async ({ taskId, undo }) => {
      await client.cancelQueries({ queryKey: tasks })
      const before = client.getQueryData<MyTask[]>(tasks)
      client.setQueryData<MyTask[]>(tasks, rows => rows?.map(t => t.task_id === taskId ? { ...t, answered: !undo, outdated: false, updated: false } : t))
      return { before }
    },
    onError: (_error, _vars, context) => client.setQueryData(tasks, context?.before),
    onSettled: () => client.invalidateQueries({ queryKey: tasks }),
  })
}

/** TRAK-580: the events the coach changed since the player last opened them (an event's "seen" ask, not yet answered
 *  or outdated), as event id → task id. */
export function unseenEventChanges(tasks: MyTask[] | undefined): Map<string, string> {
  return new Map((tasks ?? []).filter(t => t.source_type === 'event' && t.answer_kind === 'seen' && t.source_id && (!t.answered || t.outdated))
    .map(t => [t.source_id!, t.task_id]))
}

/** TRAK-671: the same changed events, as event id → the academy's time zone, for "Updated 12 Nov" on its clock. */
export function changedEventZones(tasks: MyTask[] | undefined): Map<string, string> {
  const byTask = new Map((tasks ?? []).map(t => [t.task_id, t.time_zone]))
  return new Map([...unseenEventChanges(tasks)].map(([eventId, taskId]) => [eventId, byTask.get(taskId) ?? '']))
}

/** TRAK-671: the academy's time zone for an event the player was asked to see, answered or not. */
export function eventTimeZone(tasks: MyTask[] | undefined, eventId: string | undefined): string | null {
  return (tasks ?? []).find(t => t.source_type === 'event' && t.source_id === eventId)?.time_zone ?? null
}

/** TRAK-580: opening an event records that the player saw its latest change, once per change, with no button. True
 *  when it was unseen as it opened, so the page can still say so on this visit. */
export function useSeenOnOpen(eventId: string | undefined): boolean {
  const tasks = useMyTasks()
  const taskId = eventId ? unseenEventChanges(tasks.data).get(eventId) : undefined
  const { mutate } = useAnswerTask()
  const sent = useRef<string>()
  const [wasUnseen, setWasUnseen] = useState(false)
  useEffect(() => {
    if (!taskId || sent.current === taskId) return
    sent.current = taskId
    setWasUnseen(true)
    mutate({ taskId, undo: false })
  }, [taskId, mutate])
  return wasUnseen
}

/** For an event sheet's contents, which mount only while it is open. */
export function SeenOnOpen({ eventId }: { eventId: string }) {
  useSeenOnOpen(eventId)
  return null
}

export const dueMs = (t: MyTask) => (t.due_at ? Date.parse(t.due_at) : Infinity)

/** Kostas, 1 Dec: where a task stands by date: its last day on the academy's clock (today, tomorrow, later, no due day),
 *  or answered. A Got it the coach changed (Updated) asks again, so it counts as still to answer. My tasks lists what's
 *  still to answer soonest first, marks a task due today, and folds answered ones away. */
export type TaskGroup = 'today' | 'tomorrow' | 'later' | 'anytime' | 'answered'

export function taskGroup(task: MyTask, now = Date.now()): TaskGroup {
  if (task.answered && !task.outdated) return 'answered'
  if (!task.due_at) return 'anytime'
  const day = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: task.time_zone })
  const last = day(Date.parse(task.due_at) - 1)
  if (last === day(now)) return 'today'
  if (last === day(now + 86_400_000)) return 'tomorrow'
  return 'later'
}

/** What My tasks shows at `now`: no "seen" receipts and nothing past its due time; what's still to answer, soonest due
 *  first and no due day last, then what's answered (Kostas, 1 Dec: the order is the priority). */
export function tasksToShow(tasks: MyTask[], now: number): MyTask[] {
  const done = (t: MyTask) => Number(taskGroup(t, now) === 'answered')
  return tasks
    .filter(t => t.answer_kind !== 'seen' && dueMs(t) > now)
    .sort((a, b) => done(a) - done(b) || dueMs(a) - dueMs(b) || 0)
}

/** "Due today" or "Due Sun 29 Nov", on the academy's clock: the last day it can be answered. A coach's task closes at
 *  the academy's midnight after its day (P18), so the day named is the one just before the closing moment.
 *  TRAK-677: in the language showing ("Έως Κυρ 29 Νοε"). TRAK-1087: `taskBy` for Home's To do, "By Sun 29 Nov". */
export function dueLabel(dueAt: string, timeZone: string, now = Date.now(), words: 'taskDueOn' | 'taskBy' = 'taskDueOn'): string {
  const last = Date.parse(dueAt) - 1
  const day = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone })
  if (day(last) === day(now)) return i18n.t('common:taskDueToday')
  const locale = currentLanguage() === 'el' ? 'el-GR' : 'en-GB'
  return i18n.t(`common:${words}`, { day: new Date(last).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone }) })
}