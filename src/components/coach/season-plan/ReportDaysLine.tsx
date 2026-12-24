import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { evalDay } from '@/lib/evaluation'
import { dateLocale, useTranslation } from '@/lib/i18n'

/* TRAK-816 (IDP 6/27): every report day of the season on one line, as the v7 mockup's timeline. The days before the
   current one are filled, the current one (due, or next) is ringed, today is a tick. Only the current and the last
   day carry a date under them, so the dates never run into each other on a phone; the current one's gives way when
   it sits close to the last, since the line under the timeline names it too. */
export function ReportDaysLine({ startsOn, endsOn, days, current, today }: {
  startsOn: string
  endsOn: string
  days: string[]
  /** The day the coach works towards now; null when none is left. */
  current: string | null
  today: string
}) {
  const { t } = useTranslation()
  const span = differenceInCalendarDays(parseISO(endsOn), parseISO(startsOn))
  const at = (iso: string) => Math.max(0, Math.min(100, differenceInCalendarDays(parseISO(iso), parseISO(startsOn)) / span * 100))
  const short = (iso: string) => format(parseISO(iso), 'd MMM', { locale: dateLocale() })
  const last = days.at(-1)
  if (!last || span <= 0) return null
  const stateOf = (d: string) => d === current ? 'next' : (current ? d < current : d <= today) ? 'past' : 'later'
  const spoken = days.map(d => d === last ? t('seasonPlan:rdLastMark', { day: evalDay(d) })
    : d === current ? t('seasonPlan:rdNextMark', { day: evalDay(d) }) : evalDay(d))
  const showToday = today >= startsOn && today <= endsOn
  const labelled = current && current !== last && at(last) - at(current) >= 18 ? current : null
  return (
    <div className="px-2 pt-5">
      <div role="img" aria-label={t('seasonPlan:rdDaysAria', { days: spoken.join(', ') })} className="relative h-7">
        <span aria-hidden="true" className="absolute inset-x-0 top-3 h-1 rounded-full bg-raised" />
        {showToday && <span aria-hidden="true" className="absolute left-0 top-3 h-1 rounded-full bg-brand" style={{ width: `${at(today)}%` }} />}
        {days.map(d => {
          const state = stateOf(d)
          return <span key={d} data-day={d} data-state={state} aria-hidden="true" style={{ left: `${at(d)}%` }}
            className={`absolute top-1.5 h-4 w-4 -translate-x-1/2 rounded-full ${state === 'past' ? 'bg-brand'
              : state === 'next' ? 'bg-attention ring-4 ring-attention/25' : 'border-2 border-line-strong bg-surface'}`} />
        })}
        {showToday && <span aria-hidden="true" className="absolute top-0 h-7 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${at(today)}%` }}>
          <span className="absolute -top-[18px] left-1/2 -translate-x-1/2 whitespace-nowrap text-note font-semibold text-ink">{t('seasonPlan:rdToday')}</span>
        </span>}
      </div>
      <div aria-hidden="true" className="relative mt-1.5 h-4 text-note text-ink-3">
        {labelled && <span className={`absolute whitespace-nowrap font-semibold text-ink ${at(labelled) < 8 ? '' : '-translate-x-1/2'}`} style={{ left: `${at(labelled)}%` }}>{short(labelled)}</span>}
        <span className={`absolute right-0 whitespace-nowrap ${current === last ? 'font-semibold text-ink' : ''}`}>{short(last)}</span>
      </div>
    </div>
  )
}
