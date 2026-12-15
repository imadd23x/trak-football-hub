import { format, parseISO } from 'date-fns'
import { Badge } from '@/components/arc/badge/badge'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import { AREA_WORD, STAGES, areasOf, isStage, stageColours, type AreaKey } from '@/lib/rating-areas'
import { evalDay } from '@/lib/evaluation'
import { homeworkName } from '@/lib/training/library/homework'
import { bandOfScore, ratingsOn, reportDate, type PlayerReport, type ReportAssessment, type ReportObjective } from '@/lib/player-report'
import { dateLocale, i18n, useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-823 (IDP 13/27, v7): the report's IDP parts, the same for the player, a parent and the coach's preview.
   ProgressChart replaces Then and now: a row per rating band (six areas on an older report) with this report's word
   under its name, a column per report day of the season, a dot in the band's or stage's colour on each day up to this
   report, the later days empty. The word sits under the name, not at the row's end, so ten report days fit a phone. ObjectiveWords: the coach's word and the player's own side by side, once the player
   has given one. NextObjectives: the objectives carried into the next period.
   TRAK-826: ReportHomework, the homework given with the report (the player's and the coach's copies; parents' have none). */

/** The chart's columns: the season's report days as the report kept them, or, on a report sent before TRAK-823, the
 *  last report day and the next one; this report's day always among them. */
export function progressDays(report: PlayerReport): string[] {
  const kept = report.report_days?.length ? report.report_days : [report.last_report_day, report.next_period?.to]
  return [...new Set([...kept.filter((d): d is string => !!d), report.report_day])].sort()
}

/** Who reads it: "You" for the player, the first name for a parent or the coach. */
export type Reader = { coach: string; who: string; choice: string }
export function readerOf(as: 'player' | 'parent' | 'coach', name: string, coachName?: string | null): Reader {
  const first = name.split(' ')[0]
  const coach = coachName?.trim() ? i18n.t('common:coachNamed', { name: coachName.trim() }) : i18n.t('nav:coach')
  return as === 'player' ? { coach, who: i18n.t('common:you'), choice: i18n.t('common:yourChoice') }
    : { coach, who: first, choice: i18n.t('common:nameChoice', { name: first }) }
}

const valueOf = (a: ReportAssessment | null, k: AreaKey) => {
  const v = a?.[k]
  return v == null || !Number.isFinite(v) ? null : v
}
const stages = (a: ReportAssessment | null) => a?.scale === 'stages'

function useWord() {
  const { t } = useTranslation()
  return (a: ReportAssessment | null, k: AreaKey) => {
    const v = valueOf(a, k)
    if (v == null) return null
    return stages(a) ? (isStage(v) ? t(STAGES[v].word) : null) : bandOfScore(v).word
  }
}

/** A row per rating band, a column per report day, this report's column marked. */
export function ProgressChart({ report }: { report: PlayerReport }) {
  const { t } = useTranslation()
  const word = useWord()
  const now = ratingsOn(report, report.report_day)
  if (!now) return <p className="m-0 text-sm text-ink-3">{t('coachSquad:noAssessmentYet')}</p>
  const days = progressDays(report)
  const on = days.map(d => (d <= report.report_day ? ratingsOn(report, d) : null))
  return <table aria-label={t('common:progressChart')} className="w-full table-fixed border-collapse">
    <thead>
      <tr>
        <td className="w-24" />
        {days.map(d => <th key={d} scope="col" title={reportDate(d)}
          className={`pb-1 text-center text-[11px] ${d === report.report_day ? 'font-semibold text-ink' : 'font-normal text-ink-3'}`}>
          {format(parseISO(d), 'LLL', { locale: dateLocale() })}
        </th>)}
      </tr>
    </thead>
    <tbody>
      {areasOf(now).map(k => <tr key={k}>
        <th scope="row" className="py-1.5 text-left font-normal">
          <span className="block text-sm font-semibold text-ink">{t(ATTRIBUTE_WORD[k])}</span>
          <span className="block text-[13px] text-ink-2">{word(now, k)}</span>
        </th>
        {days.map((d, i) => {
          const a = on[i], v = valueOf(a, k), said = word(a, k)
          const colour = v == null ? null : stages(a) ? (isStage(v) ? stageColours(v).color : null) : bandOfScore(v).color
          const mark = d === report.report_day
          return <td key={d} className="text-center">
            <span aria-hidden="true" data-on={colour ? '' : undefined} className="inline-block size-3.5 rounded-full align-middle"
              style={colour ? { background: colour, boxShadow: mark ? '0 0 0 3px rgb(var(--t-ink) / 0.18)' : undefined }
                : { boxShadow: 'inset 0 0 0 1.5px rgb(var(--t-line))' }} />
            <span className="sr-only">{`${reportDate(d)}: ${said ?? '—'}`}</span>
          </td>
        })}
      </tr>)}
    </tbody>
  </table>
}

/** "Your choice" on an objective the player chose. */
export function ChoiceTag({ o, reader }: { o: { source?: string }; reader: Reader }) {
  return o.source === 'player' ? <Badge tone="info" size="sm">{reader.choice}</Badge> : null
}

/** The coach's word and the player's own, side by side; before the player gives one, the coach's path alone. */
export function ObjectiveWords({ o, reader }: { o: ReportObjective; reader: Reader }) {
  const title = shownObjective(o.title)
  if (!o.player_word) return <ObjectivePath label={title} now={o.now} before={o.at_last_report} />
  return <div className="grid grid-cols-2 gap-2">
    {([[reader.coach, o.now], [reader.who, o.player_word]] as const).map(([name, word], i) => <div key={i}
      className="grid min-w-0 content-start gap-2 rounded-xl bg-raised p-3">
      <span className="truncate text-[13px] font-semibold text-ink-2">{name}</span>
      <ObjectivePath label={`${name}: ${title}`} now={word} />
    </div>)}
  </div>
}

/** One objective: its title and "Your choice", then the words. */
export function ObjectiveItem({ o, reader }: { o: ReportObjective; reader: Reader }) {
  return <div className="grid gap-2">
    <span className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 break-words text-[15px] font-medium text-ink">{shownObjective(o.title)}</span>
      <ChoiceTag o={o} reader={reader} />
    </span>
    <ObjectiveWords o={o} reader={reader} />
  </div>
}

/** The next period's dates, "12 Jan to 23 Feb"; null when the report has no next period or nothing carried into it. */
export function nextDates(report: PlayerReport): string | null {
  const p = report.next_period
  return p && report.next_objectives?.length ? i18n.t('common:periodDates', { from: reportDate(p.from), to: reportDate(p.to) }) : null
}

/** The objectives carried into the next period, each with "Your choice" where it is. */
export function NextObjectives({ report, reader }: { report: PlayerReport; reader: Reader }) {
  const { t } = useTranslation()
  return <ul aria-label={t('common:nextObjectives')} className="m-0 grid list-none divide-y divide-line p-0">
    {(report.next_objectives ?? []).map(o => <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
      <span className="min-w-0 break-words text-[15px] font-medium text-ink">{shownObjective(o.title)}</span>
      <ChoiceTag o={o} reader={reader} />
    </li>)}
  </ul>
}

/** TRAK-826: the homework given with this report: its band, the drill, and how often until the next report day. */
export function ReportHomework({ report }: { report: PlayerReport }) {
  const { t } = useTranslation()
  return <ul aria-label={t('common:homework')} className="m-0 grid list-none divide-y divide-line p-0">
    {(report.homework ?? []).map(h => <li key={h.id} className="grid gap-0.5 py-3 first:pt-0 last:pb-0">
      <span className="text-sm text-ink-3">{t(AREA_WORD[h.area as AreaKey])}</span>
      <span className="break-words text-[15px] font-medium text-ink">{homeworkName(h)}</span>
      <span className="text-sm text-ink-3">{t('common:homeworkOften', { times: h.per_week, date: evalDay(h.ends_on) })}</span>
    </li>)}
  </ul>
}
