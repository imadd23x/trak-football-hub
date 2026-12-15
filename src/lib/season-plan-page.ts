import { i18n } from '@/lib/i18n'
import { dateTag } from '@/lib/season-plan'

/* The season plan's page (Tarek, 24 Nov): the rules behind its next-report pill and its Player objectives list, and
   the squad's default formation, which a match's evaluation starts from. TRAK-845: the plan shows no formation. */

/** The squad's default formation: the biggest format's when it has defaults for more than one. Null when none. */
export function defaultFormation<F extends { isDefault: boolean; format: number }>(formations: F[]): F | null {
  return formations.filter(f => f.isDefault).sort((a, b) => b.format - a.format)[0] ?? null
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
