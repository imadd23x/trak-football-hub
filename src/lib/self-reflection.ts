import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { supabase } from '@/integrations/supabase/client'
import type { Json, Tables } from '@/integrations/supabase/types'
import { evaluationDates, rhythmOf, squadEvaluation } from '@/lib/evaluation'
import { mySeasonKey, type MySeason } from '@/lib/my-season'
import { familyReportsKey } from '@/lib/player-report'
import { objectiveKey, shownObjective, type ObjectiveKey } from '@/lib/objective-words'
import { PLAYER_OBJECTIVE_LIBRARY } from '@/lib/player-objectives'
import type { Progress } from '@/lib/objective-progress'
import type { Position } from '@/lib/positions'
import { useAuth } from '@/contexts/AuthContext'

/* TRAK-819 (IDP 9/27, index TRAK-810; spec docs/superpowers/specs/2026-12-14-idp-v7-design.md): the player's
   self-reflection, one question a screen. In the week before a report day (and until the coach sends that day's reports)
   Home asks for it. A word for each open objective, one to three things that went best and that were hard (and why, from
   U13), then what to work on next, or for U12 and under where to play next. send_reflection() (TRAK-818) keeps it. */

export type Band = 'technical' | 'tactical' | 'physical' | 'attitude'
export type ReflectionNext = { title: string; band: Band; fromAnswers?: boolean }
export type ReflectionAnswers = {
  objectives: { objective_id: string; word: Progress }[]
  best: string[]; hard: string[]; why?: string
  next?: { title: string; band: Band }; where?: Position
}

/** How many days before a report day Home starts asking. */
export const ASK_DAYS = 7

/** The things a player does, as chips; U12 and under get their own shorter list. Keys of reflection.json. */
export const ANSWERS = ['a_headers', 'a_tackling', 'a_oneVOne', 'a_weakerFoot', 'a_underPressure', 'a_backToGoal', 'a_playingForward',
  'a_longPassing', 'a_dribbling', 'a_shooting', 'a_crossing', 'a_talking', 'a_asking', 'a_inBehind', 'a_pressing', 'a_trackingBack',
  'a_reading', 'a_setPieces', 'a_crosses', 'a_playingOut'] as const
export const YOUNG_ANSWERS = ['y_dribbling', 'y_scoring', 'y_passing', 'y_saving', 'y_tackling', 'y_heading', 'y_weakerFoot', 'y_talking',
  'y_winningBack', 'y_shootingFar', 'y_inGoal', 'y_corners', 'y_throwIns', 'y_friends'] as const
export type AnswerKey = typeof ANSWERS[number] | typeof YOUNG_ANSWERS[number]

/** Each of the 24 ready-made player objectives (objectives.json) in its rating band. Our call (IDP v7). */
const LIBRARY_BAND: Partial<Record<ObjectiveKey, Band>> = {
  libGoalkeeper0: 'tactical', libGoalkeeper1: 'technical', libGoalkeeper2: 'technical', libGoalkeeper3: 'technical', libGoalkeeper4: 'tactical', libGoalkeeper5: 'physical',
  libDefender0: 'tactical', libDefender1: 'technical', libDefender2: 'tactical', libDefender3: 'tactical', libDefender4: 'physical', libDefender5: 'technical',
  libMidfielder0: 'tactical', libMidfielder1: 'technical', libMidfielder2: 'tactical', libMidfielder3: 'tactical', libMidfielder4: 'tactical', libMidfielder5: 'tactical',
  libAttacker0: 'tactical', libAttacker1: 'tactical', libAttacker2: 'technical', libAttacker3: 'tactical', libAttacker4: 'tactical', libAttacker5: 'tactical',
}

/** A hard thing a player names, as the ready-made objective that works on it (none for the rest). */
const ANSWER_OBJECTIVE: Partial<Record<AnswerKey, ObjectiveKey>> = {
  a_headers: 'libDefender4', a_tackling: 'libDefender0', a_oneVOne: 'libDefender5', a_underPressure: 'libMidfielder1',
  a_backToGoal: 'libAttacker1', a_playingForward: 'libDefender1', a_longPassing: 'libMidfielder2', a_dribbling: 'libAttacker2',
  a_talking: 'libDefender3', a_inBehind: 'libAttacker5', a_pressing: 'libAttacker0', a_trackingBack: 'libMidfielder0',
  a_reading: 'libMidfielder3', a_crosses: 'libGoalkeeper3', a_playingOut: 'libGoalkeeper1',
}

const POSITION_KEYS = (position: Position) => PLAYER_OBJECTIVE_LIBRARY[position].map(o => objectiveKey(o.title)!)

/** What a player can choose to work on next: one from their own hard answers first, then their position's (a
 *  midfielder's with none set), never one they have open now; four at most. Titles in the language showing. */
export function nextChoices(hard: readonly string[], position: Position | null, current: readonly string[]): ReflectionNext[] {
  const have = new Set(current.map(title => objectiveKey(title) ?? title))
  const mine = hard.map(key => ANSWER_OBJECTIVE[key as AnswerKey]).find(key => key && !have.has(key))
  const keys = [...(mine ? [mine] : []), ...POSITION_KEYS(position ?? 'Midfielder').filter(key => !have.has(key) && key !== mine)]
  return keys.slice(0, 4).map((key, i) => ({ title: shownObjective(libraryTitle(key)), band: LIBRARY_BAND[key] ?? 'technical', fromAnswers: !!mine && i === 0 }))
}

const libraryTitle = (key: ObjectiveKey) =>
  Object.values(PLAYER_OBJECTIVE_LIBRARY).flat().find(o => objectiveKey(o.title) === key)!.title

/** The report day a self-reflection is asked for now: the day due (until the coach sends it) or the next, once it's
 *  at most ASK_DAYS away on the academy's clock. Null without a shared, dated plan, or further off. */
export function reflectionDay(plan: MySeason | null | undefined, now = new Date()): string | null {
  if (!plan?.shared_at || !plan.starts_on || !plan.ends_on) return null
  const { due, today } = squadEvaluation({
    plan: { starts_on: plan.starts_on, ends_on: plan.ends_on, shared_at: plan.shared_at, eval_every: plan.eval_every },
    lastDueOn: plan.last_evaluation_on, zone: plan.time_zone, now,
  })
  const day = due.dueOn ?? due.next
  return day && differenceInCalendarDays(parseISO(day), parseISO(today)) <= ASK_DAYS ? day : null
}

/** The period after a report day, to the next one; null after the season's last. */
export function nextPeriod(plan: MySeason, reportDay: string): { from: string; to: string } | null {
  const dates = evaluationDates({ startsOn: plan.starts_on, endsOn: plan.ends_on, every: rhythmOf(plan).every })
  const to = dates.find(day => day > reportDay)
  return to ? { from: format(addDays(parseISO(reportDay), 1), 'yyyy-MM-dd'), to } : null
}

const reflectionsKey = (userId: string | undefined, squadPlayerId: string | undefined) => ['my-reflections', userId, squadPlayerId] as const

/** The report days this squad row has sent a self-reflection for (null: on joining). */
export function useMyReflections(squadPlayerId: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: reflectionsKey(user?.id, squadPlayerId),
    enabled: !!user && !!squadPlayerId,
    queryFn: async () => {
      const { data, error } = await supabase.from('player_reflections').select('report_day, sent_at').eq('squad_player_id', squadPlayerId!)
      if (error) throw error
      return data
    },
  })
}

/** Sends it; Home then reads "sent", and the coach's Remind task closes (the database closes it). */
export function useSendReflection() {
  const { user } = useAuth()
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ squadPlayerId, reportDay, answers }: { squadPlayerId: string; reportDay: string; answers: ReflectionAnswers }) => {
      const { error } = await supabase.rpc('send_reflection', { p_squad_player_id: squadPlayerId, p_report_day: reportDay, p_answers: answers as unknown as Json })
      if (error) throw error
    },
    onSuccess: (_, { squadPlayerId }) => Promise.all([
      client.invalidateQueries({ queryKey: reflectionsKey(user?.id, squadPlayerId) }),
      client.invalidateQueries({ queryKey: ['my-tasks', user?.id] }),
      client.invalidateQueries({ queryKey: mySeasonKey(user?.id) }),
      // TRAK-820: the report waiting for it opens, before the flow moves on to it.
      client.invalidateQueries({ queryKey: familyReportsKey(user?.id ?? '', true), refetchType: 'all' }),
    ]),
  })
}

/* TRAK-821 (IDP 11/27): the coach reads the self-reflections of a report day, and reminds who hasn't sent. */
export type Reflection = Pick<Tables<'player_reflections'>, 'squad_player_id' | 'best' | 'hard' | 'hard_why' | 'next_title' | 'next_position' | 'sent_at'>
  & { objectives: { objective_id: string; word: Progress }[]; next_band: Band | null }

const dayReflectionsKey = (coachId: string | undefined, reportDay: string | null | undefined) => ['coach', coachId, 'reflections', reportDay] as const

/** Every self-reflection the coach's players sent for `reportDay`, by squad row (the coach reads only their players'). */
export function useReflectionsOn(coachId: string | undefined, reportDay: string | null | undefined) {
  return useQuery({
    queryKey: dayReflectionsKey(coachId, reportDay),
    enabled: !!coachId && !!reportDay,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('player_reflections')
        .select('squad_player_id, objectives, best, hard, hard_why, next_title, next_band, next_position, sent_at')
        .eq('report_day', reportDay!).abortSignal(signal)
      if (error) throw error
      return new Map((data as unknown as Reflection[]).map(r => [r.squad_player_id, r]))
    },
  })
}

/** Remind: a task for each player of the squad who hasn't sent theirs for the day (once each). */
export function useRemindReflections() {
  return useMutation({
    mutationFn: async ({ squad, reportDay }: { squad: string; reportDay: string }) => {
      const { data, error } = await supabase.rpc('remind_reflections', { p_squad: squad, p_report_day: reportDay })
      if (error) throw error
      return data
    },
  })
}
