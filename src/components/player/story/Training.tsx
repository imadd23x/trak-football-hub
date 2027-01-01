import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { ChoiceTag, readerOf, type Reader } from '@/components/player/ReportIdp'
import { StepHeading } from '@/components/player/story/StepHeading'
import type { ChapterProps } from '@/components/player/story/chapters'
import { CARD, CARD_EDGE, RowButton, SECTION_LABEL } from '@/components/trak/standard'
import type { ReportObjective } from '@/lib/player-report'
import type { Count } from '@/lib/report-chapters'
import { homeworkName } from '@/lib/training/library/homework'
import { shownObjective } from '@/lib/objective-words'
import { useTranslation } from '@/lib/i18n'

/* TRAK-1080 (Player reports 7/12, index TRAK-1073): what the player worked on between reports. The period's trainings
   attended of those scheduled, and (with idp) the last report day's homework done of what was set, each a count with a
   mark per session and words, then each drill by its name. The homework given with this report is the next period's,
   never counted here. No trainings, no homework set and a report without homework each say so; none done is "0 / 6".
   Then every objective, each opening to the coach's word with its change since the last report and the player's own
   (with idp), each named. A button opens one; a tap on it never turns the chapter. Only what the report holds. */

/** One mark per session, filled for each done; past 16, one bar. */
function Marks({ done, of }: Count) {
  return <span aria-hidden="true" className="flex h-1.5 gap-0.5">{of <= 16
    ? Array.from({ length: of }, (_, i) => <span key={i} className={`flex-1 rounded-full ${i < done ? 'bg-brand' : 'bg-line'}`} />)
    : <span className="relative flex-1 overflow-hidden rounded-full bg-line">
      <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${Math.min(100, done / of * 100)}%` }} />
    </span>}</span>
}

/** "9 / 12" over its marks, read as "9 of 12"; without a count, why not. */
function Figure({ label, count, none }: { label: string; count: Count | null; none: string }) {
  const { t } = useTranslation()
  return <div className={`flex ${count ? 'flex-col-reverse justify-end' : 'flex-col'} gap-2 ${CARD}`}>
    <dt className="text-caption text-ink-3">{label}</dt>
    {count ? <dd className="m-0 grid gap-2">
      <span aria-hidden="true" className="font-kit kit-card leading-none text-ink">{count.done}<span className="kit-row text-ink-2"> / {count.of}</span></span>
      <span className="sr-only">{t('coachSquad:reportOutOf', { n: count.done, total: count.of })}</span>
      <Marks {...count} />
    </dd> : <dd className="m-0 text-body text-ink-2">{none}</dd>}
  </div>
}

/** The coach's word with its change since the last report, then the player's own where idp shows it; each named. */
function Words({ o, reader, own }: { o: ReportObjective; reader: Reader; own: boolean }) {
  const title = shownObjective(o.title)
  const words = [{ name: reader.coach, now: o.now, before: o.at_last_report },
    ...(own && o.player_word ? [{ name: reader.who, now: o.player_word, before: null }] : [])]
  return <div className={`grid gap-2 ${words.length > 1 ? 'grid-cols-2' : ''}`}>
    {words.map(w => <div key={w.name} className="grid min-w-0 content-start gap-2 rounded-xl border border-line p-3">
      <span className="break-words text-meta font-semibold text-ink-2">{w.name}</span>
      <ObjectivePath label={`${w.name}: ${title}`} now={w.now} before={w.before} />
    </div>)}
  </div>
}

export function Training({ one, chapter, idp, headed }: ChapterProps<'training'>) {
  const { t } = useTranslation()
  const r = one.report
  const reader = readerOf('player', r.player_name, one.coachName)
  const drills = idp ? (r.last_homework ?? []).filter(h => h.total > 0) : []
  const [open, setOpen] = useState(() => new Set(r.objectives.slice(0, 1).map(o => o.id)))
  const toggle = (id: string) => setOpen(now => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next })
  const id = `training-${one.evaluation_id}`

  return <section aria-labelledby={headed ? 'story-lead' : 'story-training'} data-story="training" className="grid min-w-0 content-start gap-4">
    {!headed && <StepHeading><span id="story-training">{chapter.label}</span></StepHeading>}
    <dl className="m-0 grid grid-cols-2 gap-3 [&>*:only-child]:col-span-2">
      <Figure label={t('common:trainingsAttended')} count={chapter.trainings} none={t('common:trainingsNone')} />
      {idp && <Figure label={t('common:homePracticeDone')} count={chapter.practice}
        none={t(r.last_homework ? 'common:practiceNotSet' : 'common:practiceUnavailable')} />}
    </dl>
    {drills.length > 0 && <ul aria-label={t('common:homePracticeDone')} className={`m-0 grid list-none divide-y divide-line ${CARD}`}>
      {drills.map((h, i) => <li key={i} className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
        <span className="min-w-0 break-words text-body text-ink">{homeworkName(h)}</span>
        <span className="flex-none text-caption text-ink-2">{t('coachSquad:reportOutOf', { n: h.done, total: h.total })}</span>
      </li>)}
    </ul>}
    {r.objectives.length > 0 && <div className={`grid gap-1 pt-5 laptop:pt-6 ${CARD_EDGE}`}>
      <h3 id={`${id}-objectives`} className={`m-0 px-5 laptop:px-6 ${SECTION_LABEL}`}>{t('common:yourObjectives')}</h3>
      <ul aria-labelledby={`${id}-objectives`} className="m-0 grid list-none divide-y divide-line px-5 pb-1 laptop:px-6">
        {r.objectives.map(o => {
          const on = open.has(o.id), panel = `${id}-${o.id}`
          return <li key={o.id} className="grid">
            <RowButton aria-expanded={on} aria-controls={panel} onClick={() => toggle(o.id)}
              className="flex min-h-11 w-full items-center gap-3 rounded-xl py-4 text-left">
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <span className="min-w-0 break-words text-body font-medium text-ink">{shownObjective(o.title)}</span>
                <ChoiceTag o={o} reader={reader} />
              </span>
              <ChevronDown size={18} aria-hidden="true" className={`flex-none text-ink-3 motion-safe:transition-transform ${on ? 'rotate-180' : ''}`} />
            </RowButton>
            <div id={panel} hidden={!on} className="pb-4"><Words o={o} reader={reader} own={idp} /></div>
          </li>
        })}
      </ul>
    </div>}
  </section>
}
