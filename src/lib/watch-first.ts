/* TRAK-355 (Season plan 7/18, spec TRAK-348): watch first. Instead of setting a player up now, the coach watches them,
   and Trak brings them back to Needs you by the squad's rule: after 1, 2 or 4 weeks, or after 2 or 4 trainings the
   player attended (from the register); whatever the rule, after 28 days at the latest. Days are the academy's own,
   in its time zone. A cancelled training has no register, so it never counts. Nothing goes out while watching. */

import { i18n } from '@/lib/i18n'
import { isPosition } from '@/lib/positions'

export type WatchRule = 'w1' | 'w2' | 'w4' | 't2' | 't4'
// TRAK-407: each label is read in the language showing when it's shown.
const rule = (value: WatchRule) => ({ value, get label() { return i18n.t(`seasonPlan:rule_${value}`) } })
export const WATCH_RULES: { value: WatchRule; readonly label: string }[] = [rule('w1'), rule('w2'), rule('w4'), rule('t2'), rule('t4')]
export const DEFAULT_WATCH_RULE: WatchRule = 't2'
export const SAFETY_NET_DAYS = 28

export const isWatchRule = (value: string | null | undefined): value is WatchRule => WATCH_RULES.some(r => r.value === value)
/** "after 2 trainings" */
export const ruleText = (rule: WatchRule) => i18n.t('seasonPlan:afterRule', { rule: WATCH_RULES.find(r => r.value === rule)!.label })

/** A session from the register: its day, whether it was a training, and whether this player was there. */
export type RegisterSession = { date: string; type: string; present: boolean }

/** The academy's calendar day for an instant, as YYYY-MM-DD. */
export function dayIn(timeZone: string, instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
}
const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000

export function watchState({ since, rule, timeZone, sessions, now }: {
  since: string
  rule: WatchRule
  timeZone: string
  sessions: RegisterSession[]
  now: Date
}): { ready: boolean; why: string | null; progress: string } {
  const start = dayIn(timeZone, new Date(since))
  const days = dayNumber(dayIn(timeZone, now)) - dayNumber(start)
  const n = Number(rule.slice(1))
  const byTrainings = rule.startsWith('t')
  // Trainings after the day the watch began, that the player was at.
  const went = sessions.filter(s => s.type === 'training' && s.present && s.date > start).length
  const hit = byTrainings ? went >= n : days >= n * 7
  const net = days >= SAFETY_NET_DAYS
  return {
    ready: hit || net,
    why: hit ? i18n.t(byTrainings ? 'seasonPlan:watchedTrainings' : 'seasonPlan:watchedWeeks', { count: n }) : net ? i18n.t('seasonPlan:fourWeeksLatest') : null,
    progress: byTrainings ? i18n.t('seasonPlan:trainingsSoFar', { went: Math.min(went, n), count: n })
      : i18n.t('seasonPlan:weeksSoFar', { went: Math.min(Math.floor(days / 7), n), count: n }),
  }
}

/** TRAK-795: a watched player has no position, so the step that sets them up is always Positions. */
export type WatchedPlayer = { playerId: string; name: string; since: string; ready: boolean; why: string | null; progress: string; step: 'positions' }

/** Every watched player without a position or objectives, with whether they're due. Oldest watch first. TRAK-795
 *  (Kostas, 11 Dec): watching means "no position yet", so a placed player isn't watched, even by a watch left from
 *  before the database ended them on placing. */
export function watchedPlayers({ players, watches, objectives, sessions, rule, timeZone, now }: {
  players: { id: string; player_name: string; position: string | null }[]
  watches: { squad_player_id: string; since: string }[]
  /** Players with an open objective. */
  objectives: Set<string>
  /** Each player's register, by player. */
  sessions: Record<string, RegisterSession[]>
  rule: WatchRule
  timeZone: string
  now: Date
}): WatchedPlayer[] {
  const byId = new Map(players.map(p => [p.id, p]))
  return watches
    .filter(w => byId.has(w.squad_player_id) && !objectives.has(w.squad_player_id) && !isPosition(byId.get(w.squad_player_id)!.position))
    .sort((a, b) => a.since.localeCompare(b.since))
    .map(w => {
      const player = byId.get(w.squad_player_id)!
      const state = watchState({ since: w.since, rule, timeZone, sessions: sessions[player.id] ?? [], now })
      return { playerId: player.id, name: player.player_name, since: w.since, ...state, step: 'positions' as const }
    })
}

/** The rule a squad's watches follow. A squad without trainings in Trak would never see a reminder by trainings, so
 *  it follows weeks: "after 2 weeks" in place of a trainings rule (Tarek, 6 Nov). */
export const effectiveRule = (rule: WatchRule, hasTrainings: boolean): WatchRule => (hasTrainings || rule.startsWith('w') ? rule : 'w2')
/** The rules a squad is offered: all five, or the weeks alone without trainings. */
export const rulesFor = (hasTrainings: boolean) => WATCH_RULES.filter(r => hasTrainings || r.value.startsWith('w'))
