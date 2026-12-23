import { StatusPill } from '@/components/trak/standard/StatusPill'
import { format, parseISO } from 'date-fns'
import { ArrowDown, ArrowRight, ArrowUp, ChevronRight, FileText } from 'lucide-react'
import { DetailLink } from '@/components/player/DetailOverList'
import { bandStep, levelOf, reportMonth, seasonColumns, type FamilyReport } from '@/lib/player-report'
import { BANDS, PINE_BANDS } from '@/lib/types'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'
import { useFit } from '@/components/player/use-fit'
import { useSeenMarks } from '@/lib/seen-marks'

/* TRAK-732 (Player look 9/15, index TRAK-723): Development › Reports in the player look, the level first. Your level:
   the latest report's band as one word in kit lettering, the change from the report before ("Up from Steady in
   October"), and the band in five steps. This season: one column per report, oldest on the left, its height the band's
   step out of five and its colour the band's (PINE_BANDS), its word and month under it; the next report a dashed
   outline; the band key as one line under them. Reports: newest first, name and date, New until opened and Updated when
   sent again (TRAK-700's tags). One column at every size (TRAK-752). Reads: useFamilyReports and the season plan's next
   evaluation, both read already. The report itself is slice 10. */

const card = 'rounded-2xl border border-line bg-surface'
const colour = (word: string) => PINE_BANDS[word as keyof typeof PINE_BANDS].color

/** Your level: the band in kit lettering, the line against the report before, the five steps. Greek falls back to Inter,
 *  wider and with tails under the line: it shrinks to fit and has more line height (TRAK-895). */
export function YourLevel({ reports }: { reports: FamilyReport[] }) {
  const { t } = useTranslation()
  const level = levelOf(reports)
  const shown = level ? bandWord(level.band.word) : ''
  const wordRef = useFit<HTMLParagraphElement>(undefined, shown)
  if (!level) return null
  const Arrow = level.way === 'up' ? ArrowUp : level.way === 'down' ? ArrowDown : ArrowRight
  const step = bandStep(level.band)
  return <section aria-labelledby="your-level" className={`${card} grid gap-3 p-5 laptop:p-6`}>
    <h2 id="your-level" className="m-0 text-sm font-normal text-ink-3">{t('common:yourLevel')}</h2>
    <p ref={wordRef} className="m-0 min-w-0 whitespace-nowrap font-kit text-[88px] leading-[0.85] [&:lang(el)]:leading-[1.1] text-ink laptop:text-[112px]">{shown}</p>
    {level.line && <p className="m-0 flex items-center gap-1.5 text-[15px] text-ink">
      <Arrow size={16} aria-hidden="true" className="flex-none text-ink-2" />{level.line}
    </p>}
    <div aria-hidden="true" className="grid grid-cols-5 gap-1.5">
      {BANDS.map((b, i) => <div key={b.word} data-filled={i < step ? '' : undefined} className="h-1.5 rounded-full"
        style={{ background: i < step ? colour(level.band.word) : 'rgb(var(--t-line))' }} />)}
    </div>
  </section>
}

/** This season: a column per report, the next as a dashed outline, the band key under them. Every column is the same
 *  width. The words under them show only on a wide laptop: a season of monthly reports leaves a column about 20 px on a
 *  phone, so there the key says them, the next report's too (TRAK-895). */
export function SeasonColumns({ reports, next }: { reports: FamilyReport[]; next: string | null }) {
  const { t } = useTranslation()
  const columns = seasonColumns(reports)
  const nextMonth = next ? format(parseISO(next), 'LLL', { locale: dateLocale() }) : null
  return <div className={`${card} grid gap-4 p-5 laptop:p-6`}>
    <ol aria-label={t('common:thisSeason')} className="m-0 grid list-none auto-cols-fr grid-flow-col items-end gap-1.5 p-0 laptop:gap-3">
      {columns.map(c => <li key={c.id} aria-label={`${c.month}: ${bandWord(c.band.word)}`} className="grid grid-cols-[minmax(0,1fr)] gap-2 text-center">
        <span aria-hidden="true" className="flex h-24 items-end laptop:h-32">
          <span data-step={c.step} className="w-full rounded-sm laptop:rounded-xl" style={{ height: `${c.step * 20}%`, background: colour(c.band.word) }} />
        </span>
        <span aria-hidden="true" className="grid">
          <span className="hidden text-[13px] font-medium text-ink xl:block">{bandWord(c.band.word)}</span>
          <span className="whitespace-nowrap text-xs text-ink-3 laptop:text-[13px]">{c.month}</span>
        </span>
      </li>)}
      {nextMonth && <li aria-label={`${t('common:nextReport')}: ${nextMonth}`} className="grid grid-cols-[minmax(0,1fr)] gap-2 text-center">
        <span aria-hidden="true" className="h-24 rounded-sm border-2 border-dashed border-line-strong laptop:h-32 laptop:rounded-xl" />
        <span aria-hidden="true" className="grid">
          <span className="hidden text-[13px] font-medium text-ink-2 xl:block">{t('common:nextReport')}</span>
          <span className="whitespace-nowrap text-xs text-ink-3 laptop:text-[13px]">{nextMonth}</span>
        </span>
      </li>}
    </ol>
    <ul aria-label={t('common:bands')} className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 border-t border-line p-0 pt-3">
      {BANDS.map(b => <li key={b.word} className="flex items-center gap-1.5 text-[13px] text-ink-3">
        <span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: colour(b.word) }} />{bandWord(b.word)}
      </li>)}
      {nextMonth && <li aria-hidden="true" className="flex items-center gap-1.5 text-[13px] text-ink-3 xl:hidden">
        <span className="size-2.5 flex-none rounded-[3px] border border-dashed border-line-strong" />{t('common:nextReport')}
      </li>}
    </ul>
  </div>
}

/** Reports, newest first: the name and the date, New or Updated. */
export function ReportRowsLook({ reports, list, tagOf }: { reports: FamilyReport[]; list: string; tagOf: (r: FamilyReport) => 'new' | 'updated' | null }) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  return <ul aria-label={t('common:reports')} className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${card}`}>
    {reports.map(r => {
      const tag = tagOf(r)
      const name = t('coachSquad:sentReportName', { month: reportMonth(r.report.report_day) })
      return <li key={r.evaluation_id}>
        <DetailLink to={`${list}/${encodeURIComponent(r.evaluation_id)}`} aria-label={name}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-raised focus-visible:bg-raised laptop:px-5">
          <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-xl bg-raised text-ink-2"><FileText size={18} /></span>
          <span className="grid min-w-0 flex-1">
            <span className="text-[15px] font-medium text-ink">{name}</span>
            <span className="text-sm text-ink-3">{format(parseISO(r.report.report_day), 'EEE d MMM', { locale: dateLocale() })}</span>
          </span>
          {tag && <StatusPill tone={tag === 'new' ? 'needs' : 'watch'} size="sm">{t(`common:${tag}`)}</StatusPill>}
          <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
        </DetailLink>
      </li>
    })}
  </ul>
}
