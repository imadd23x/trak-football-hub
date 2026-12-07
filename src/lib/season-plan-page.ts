import { slotsOf, type Slot } from '@/lib/games/formations'
import type { XI } from '@/lib/squad/formation-board'
import { i18n } from '@/lib/i18n'
import { dateTag } from '@/lib/season-plan'

/* The season plan's pitch-ready page (Tarek, 24 Nov): the rules behind its Positions pitch, its next-report pill and
   its Player objectives preview. The pitch is the squad's default formation from Squad › Formations (TRAK-357/360). */

/** The squad's default formation: the biggest format's when it has defaults for more than one. Null when none. */
export function defaultFormation<F extends { isDefault: boolean; format: number }>(formations: F[]): F | null {
  return formations.filter(f => f.isDefault).sort((a, b) => b.format - a.format)[0] ?? null
}

/** Every place of the shape, with who stands there (null for an empty place, or a starter who left the squad), and
 *  everyone else on the bench. Empty places still show, so the shape reads as itself (Rehearsal FC, 25 Nov). */
export function pitchOf<P extends { id: string }>(formation: { shape: string; starters: XI }, players: P[]) {
  const byId = new Map(players.map(p => [p.id, p]))
  const spots: (Slot & { player: P | null })[] = slotsOf(formation.shape).map(slot => ({ ...slot, player: byId.get(formation.starters[slot.slot]) ?? null }))
  const onPitch = new Set(spots.flatMap(s => (s.player ? [s.player.id] : [])))
  return { spots, bench: players.filter(p => !onPitch.has(p.id)) }
}

const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000

/** The amber pill: "Next report: Sun 29 Nov (in 5 days)", "Report due now", or none left. */
export function nextReportText(due: { dueOn: string | null; next: string | null }, today: string): string {
  if (due.dueOn) return i18n.t('seasonPlan:reportDueNow')
  if (!due.next) return i18n.t('seasonPlan:noReportLeftShort')
  const days = dayNumber(due.next) - dayNumber(today)
  const when = days <= 0 ? i18n.t('seasonPlan:whenToday') : days === 1 ? i18n.t('seasonPlan:whenTomorrow') : i18n.t('seasonPlan:whenInDays', { count: days })
  const date = new Date(`${due.next}T00:00:00`).toLocaleDateString(dateTag(), { weekday: 'short', day: 'numeric', month: 'short' })
  return i18n.t('seasonPlan:nextReportOn', { date, when })
}

/** Players without an objective first, otherwise in the order given (sort is stable). */
export const missingFirst = <P>(players: P[], count: (p: P) => number) => [...players].sort((a, b) => Math.min(count(a), 1) - Math.min(count(b), 1))
