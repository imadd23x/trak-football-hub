import { useId } from 'react'
import { EVAL_WEEKS, evaluationDates, type EvalEvery } from '@/lib/evaluation'
import { useTranslation } from '@/lib/i18n'
import { localTodayISO } from '@/lib/event-time'
import { ReportDaysLine } from './ReportDaysLine'

/* TRAK-364 (Season plan 16/18): "Evaluate each player", the season's rhythm. The line under it says the first or next
   date, or why there's none. The set-up's step 1 and View plan's Edit both use it. TRAK-816 (IDP 6/27): every 4, 6, 8
   or 12 weeks, counted back from the season's last day; the report days show on a line under the choices. */

// TRAK-503 (Imad, 19 Nov): the options fill their row, never half of it.
const chip = (on: boolean) =>
  `min-h-10 min-w-0 rounded-full border px-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink'}`

export function EvaluationRhythm({ every, onChange, line, startsOn, endsOn, current }: {
  every: EvalEvery
  onChange: (every: EvalEvery) => void
  /** The first or next date, as the screen works it out. */
  line: string
  startsOn: string | null
  endsOn: string | null
  /** The day the coach works towards now, where the screen knows it (a shared plan); else the first from today. */
  current?: string | null
}) {
  const id = useId()
  const { t } = useTranslation()
  const today = localTodayISO()
  const days = evaluationDates({ startsOn, endsOn, every })
  return (
    <div className="grid gap-3">
      <div role="group" aria-labelledby={`${id}-every`} className="grid gap-2">
        <span id={`${id}-every`} className="text-sm font-medium text-ink">{t('seasonPlan:sendReport')}</span>
        <div className="grid grid-cols-4 gap-2">
          {EVAL_WEEKS.map(weeks => {
            const value: EvalEvery = `${weeks}w`
            return <button key={value} type="button" aria-pressed={every === value} className={chip(every === value)}
              onClick={() => onChange(value)}>{t('seasonPlan:everyWeeks', { count: weeks })}</button>
          })}
        </div>
      </div>
      {startsOn && endsOn && <ReportDaysLine startsOn={startsOn} endsOn={endsOn} days={days} today={today}
        current={current !== undefined ? current : days.find(d => d >= today) ?? null} />}
      <p className="text-sm text-ink-3">{line}</p>
    </div>
  )
}
