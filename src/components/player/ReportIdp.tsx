import { Check } from 'lucide-react'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { RowButton } from '@/components/trak/standard/pressable'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { AREA_WORD, type AreaKey } from '@/lib/rating-areas'
import { evalDay } from '@/lib/evaluation'
import { homeworkName } from '@/lib/training/library/homework'
import { reportDate, type PlayerReport, type ReportObjective } from '@/lib/player-report'
import { i18n, useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-823 (IDP 13/27, v7): the report's IDP parts, the same for the player, a parent and the coach's preview.
   ObjectiveWords: the coach's word and the player's own side by side, once the player has given one. (TRAK-843: the
   progress chart gave way to the coach's report's tiles and chart, ReportBands.) NextObjectives: the objectives carried into the next period.
   TRAK-826: ReportHomework, the homework given with the report (the player's and the coach's copies; parents' have none). */

/** Who reads it: "You" for the player, the first name for a parent or the coach. */
export type Reader = { coach: string; who: string; choice: string }
export function readerOf(as: 'player' | 'parent' | 'coach', name: string, coachName?: string | null): Reader {
  const first = name.split(' ')[0]
  const coach = coachName?.trim() ? i18n.t('common:coachNamed', { name: coachName.trim() }) : i18n.t('nav:coach')
  return as === 'player' ? { coach, who: i18n.t('common:you'), choice: i18n.t('common:yourChoice') }
    : { coach, who: first, choice: i18n.t('common:nameChoice', { name: first }) }
}

/** "Your choice" on an objective the player chose. A quiet chip: it names, it does not report a change (TRAK-852). */
export function ChoiceTag({ o, reader }: { o: { source?: string }; reader: Reader }) {
  return o.source === 'player' ? <StatusPill tone="fact" size="sm">{reader.choice}</StatusPill> : null
}

/** The coach's word and the player's own, side by side; before the player gives one, the coach's path alone. */
export function ObjectiveWords({ o, reader }: { o: ReportObjective; reader: Reader }) {
  const title = shownObjective(o.title)
  if (!o.player_word) return <ObjectivePath label={title} now={o.now} before={o.at_last_report} />
  return <div className="grid grid-cols-2 gap-2">
    {([[reader.coach, o.now], [reader.who, o.player_word]] as const).map(([name, word], i) => <div key={i}
      className="grid min-w-0 content-start gap-2 rounded-xl border border-line p-3">
      <span className="break-words text-meta font-semibold text-ink-2">{name}</span>
      <ObjectivePath label={`${name}: ${title}`} now={word} />
    </div>)}
  </div>
}

/** One objective: its title and "Your choice", then the words. */
export function ObjectiveItem({ o, reader }: { o: ReportObjective; reader: Reader }) {
  return <div className="grid gap-2">
    <span className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 break-words text-body font-medium text-ink">{shownObjective(o.title)}</span>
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

/** The objectives going into the next period, each with "Your choice" where it is. TRAK-1081: one this period didn't
 *  have is marked New; the rest are carried on. TRAK-1083: with `focus`, the player's story, each is a button that
 *  selects it to work on first, the one selected ticked; selecting another replaces it. */
export function NextObjectives({ report, reader, focus }: { report: PlayerReport; reader: Reader
  focus?: { id?: string; select: (id: string) => void } }) {
  const { t } = useTranslation()
  const carried = new Set(report.objectives.map(o => o.id))
  const row = 'flex flex-wrap items-center justify-between gap-2'
  return <ul aria-label={t('common:nextObjectives')} className="m-0 grid list-none divide-y divide-line p-0">
    {(report.next_objectives ?? []).map(o => {
      const words = <>
        <span className="min-w-0 break-words text-body font-medium text-ink">{shownObjective(o.title)}</span>
        <span className="flex flex-wrap gap-2">
          {!carried.has(o.id) && <StatusPill tone="fact" size="sm">{t('common:new')}</StatusPill>}
          <ChoiceTag o={o} reader={reader} />
        </span>
      </>
      if (!focus) return <li key={o.id} className={`${row} py-3 first:pt-0 last:pb-0`}>{words}</li>
      const on = focus.id === o.id
      return <li key={o.id} className="py-1 first:pt-0 last:pb-0">
        <RowButton aria-pressed={on} onClick={() => focus.select(o.id)} className="flex min-h-11 w-full items-center gap-3 rounded-xl py-2 text-left">
          <span aria-hidden="true" className={`grid size-6 flex-none place-items-center rounded-full border ${on ? 'border-brand bg-brand text-on-brand' : 'border-line-strong'}`}>
            {on && <Check size={14} strokeWidth={3} />}
          </span>
          <span className={`${row} min-w-0 flex-1`}>{words}</span>
        </RowButton>
      </li>
    })}
  </ul>
}

/** TRAK-826: the homework given with this report: its band, the drill, and how often until the next report day.
 *  TRAK-1081: a coach's own homework shows its steps, as the coach wrote them. */
export function ReportHomework({ report }: { report: PlayerReport }) {
  const { t } = useTranslation()
  return <ul aria-label={t('common:homework')} className="m-0 grid list-none divide-y divide-line p-0">
    {(report.homework ?? []).map(h => <li key={h.id} className="grid gap-0.5 py-3 first:pt-0 last:pb-0">
      <span className="text-caption text-ink-3">{t(AREA_WORD[h.area as AreaKey])}</span>
      <span className="break-words text-body font-medium text-ink">{homeworkName(h)}</span>
      {h.steps?.trim() && <span className="whitespace-pre-line break-words text-caption text-ink-2">{h.steps.trim()}</span>}
      <span className="text-caption text-ink-3">{t('common:homeworkOften', { times: h.per_week, date: evalDay(h.ends_on) })}</span>
    </li>)}
  </ul>
}
