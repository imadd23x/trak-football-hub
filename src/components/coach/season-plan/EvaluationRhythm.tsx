import { format, parseISO } from 'date-fns'
import { Check } from 'lucide-react'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Select } from '@/components/arc/select/select'
import { EVAL_WEEKS, evaluationDates, isEvalEvery, type EvalEvery } from '@/lib/evaluation'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { localTodayISO } from '@/lib/event-time'
import { ReportDaysLine } from './ReportDaysLine'
import { CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-364 (Season plan 16/18): "Evaluate each player", the season's rhythm. The line under it says the first or next
   date, or why there's none. The set-up's step 1 and View plan's Edit both use it. TRAK-816 (IDP 6/27): every 4, 6, 8
   or 12 weeks, counted back from the season's last day; the report days show on a line under the choices.
   TRAK-881 (Coach mockup 10/13, Imad 17 Dec): a Select of 4, 6, 8, 10 or 12 weeks, each in full words. Edit schedule
   lists the report days under its form instead (`bare`, then ReportDaysList). */

export function EvaluationRhythm({ every, onChange, line, startsOn, endsOn, current, bare = false }: {
  every: EvalEvery
  onChange: (every: EvalEvery) => void
  /** The first or next date, as the screen works it out. */
  line: string
  startsOn: string | null
  endsOn: string | null
  /** The day the coach works towards now, where the screen knows it (a shared plan); else the first from today. */
  current?: string | null
  /** The Select alone: the screen lists the report days itself. */
  bare?: boolean
}) {
  const { t } = useTranslation()
  const today = localTodayISO()
  const days = evaluationDates({ startsOn, endsOn, every })
  return (
    <div className="grid gap-3">
      {/* One column of the dates' grid above it, so it lines up under Starts. */}
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]">
        <Select label={t('seasonPlan:sendReport')} value={every} onValueChange={value => { if (isEvalEvery(value)) onChange(value) }}
          options={EVAL_WEEKS.map(weeks => ({ value: `${weeks}w`, label: t('seasonPlan:everyWeeks', { count: weeks }) }))} />
      </div>
      {!bare && startsOn && endsOn && <ReportDaysLine startsOn={startsOn} endsOn={endsOn} days={days} today={today}
        current={current !== undefined ? current : days.find(d => d >= today) ?? null} />}
      {!bare && <p className="text-caption text-ink-3">{line}</p>}
    </div>
  )
}

/** TRAK-881 (the mockup's Season schedule): every report day, numbered, under Edit schedule's form. A day gone by is
 *  ticked; the one due is "Due now", in yellow, or the next one "Next". */
export function ReportDaysList({ days, current, dueNow }: {
  days: string[]
  /** The day the coach works towards now; null when none is left. */
  current: string | null
  dueNow: boolean
}) {
  const { t } = useTranslation()
  const today = localTodayISO()
  if (!days.length) return null
  const stateOf = (d: string) => d === current ? 'next' : (current ? d < current : d <= today) ? 'past' : 'later'
  return <section aria-labelledby="report-days" className={`overflow-hidden ${CARD_EDGE}`}>
    <h2 id="report-days" className="px-5 pb-2 pt-5 text-body font-medium text-ink laptop:px-6">{t('seasonPlan:reportDays')}</h2>
    <ol>{days.map((d, index) => {
      const state = stateOf(d)
      return <li key={d} data-day={d} data-state={state} className="flex min-h-12 items-center gap-3 border-t border-line/60 px-5 py-2.5 laptop:px-6">
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full border border-line text-meta text-ink-2">{index + 1}</span>
        <span className="min-w-0 flex-1 text-ink">{format(parseISO(d), 'EEEE d MMMM', { locale: dateLocale() })}</span>
        {state === 'past' && <><Check size={18} strokeWidth={2.4} aria-hidden="true" className="shrink-0 text-success" /><span className="sr-only">{t('seasonPlan:rdPassed')}</span></>}
        {state === 'next' && <StatusPill tone={dueNow ? 'needs' : 'fact'} size="sm">{t(dueNow ? 'seasonPlan:rdDueNowChip' : 'seasonPlan:rdNextChip')}</StatusPill>}
      </li>
    })}</ol>
  </section>
}
