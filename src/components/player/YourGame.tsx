import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { LoadError } from '@/components/trak/LoadError'
import { CARD } from '@/components/trak/standard/SectionCard'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { RowButton } from '@/components/trak/standard/pressable'
import { CATEGORIES } from '@/components/player/LatestEvaluation'
import type { SectionRead } from '@/components/player/Section'
import { bandWord } from '@/lib/band-words'
import { markOpened } from '@/lib/games/news'
import { dateLocale, i18n, useTranslation } from '@/lib/i18n'
import { nextEvaluation, useMySeason } from '@/lib/my-season'
import { newerThanReport, type PlayerAssessment } from '@/lib/player-assessment'
import { bandOfScore, bandStep, movedDown, movedUp, reportSummary, type FamilyReport, type ReportRatings } from '@/lib/player-report'
import { SIX_AREAS, STAGES, STAGE_COUNT, schemeOf } from '@/lib/rating-areas'
import { BANDS, PINE_BANDS } from '@/lib/types'
import { cn } from '@/lib/utils'

/* TRAK-1088 (Imad, 29 Dec: "Your game, One card"): My card's Your game and Latest assessment (TRAK-974) in one. There's a
   report every few weeks, and an assessment sent between two is the coach's update. So one set of bars, and over it a
   line of days that says whose they are: the report, the update since, the next report. It opens on the newest. */

const kitDay = (iso: string) => format(parseISO(iso), 'd MMM', { locale: dateLocale() })

/** A rating's band, or its stage in U12 and under: its word, its step of how many, its colour. */
function levelOf(score: number, stages: boolean) {
  const band = bandOfScore(score), stage = STAGES[score]
  const [word, step, of, colour] = stages ? [i18n.t(stage.word), score + 1, STAGE_COUNT, stage.band] : [bandWord(band.word), bandStep(band), BANDS.length, band.word]
  return { word, step, of, colour: PINE_BANDS[colour as keyof typeof PINE_BANDS].color }
}
type Level = ReturnType<typeof levelOf>

/** An area's bar. One that moved is thicker, with an arrow by its name and the band it was. A screen reader hears
 *  "Tactical: Steady, up from Developing". */
function AreaRow({ area, now, was, up }: { area: string; now: Level; was?: Level | null; up?: boolean }) {
  const { t } = useTranslation()
  const Arrow = up ? ArrowUp : ArrowDown
  return <div role="img" aria-label={`${area}: ${now.word}${was ? `, ${t(up ? 'coachSquad:up' : 'coachSquad:down')} ${t('common:fromStep', { step: was.word })}` : ''}`} className="grid gap-2">
    <div aria-hidden="true" className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="flex items-center gap-2 text-heading font-medium text-ink">
        {was && <span className={cn('grid size-8 flex-none place-items-center rounded-full', up ? 'bg-success text-surface' : 'bg-raised text-ink')}><Arrow size={20} strokeWidth={3} /></span>}{area}</span>
      <span className="ml-auto flex items-center gap-2 text-body text-ink-3">{was && <>{was.word}<ArrowRight size={16} /></>}<span className="font-semibold text-ink">{now.word}</span></span>
    </div>
    <div aria-hidden="true" className={cn('grid gap-1.5', now.of === STAGE_COUNT ? 'grid-cols-3' : 'grid-cols-5')}>
      {Array.from({ length: now.of }, (_, i) => <span key={i} data-step="" className={cn('overflow-hidden rounded-full bg-raised', was ? 'h-3.5' : 'h-2.5')}>
        <span className="block size-full origin-left rounded-full transition-transform duration-300 motion-reduce:transition-none"
          style={{ transform: `scaleX(${i < now.step ? 1 : 0})`, backgroundColor: now.colour }} /></span>)}
    </div>
  </div>
}

type Day = { key: 'report' | 'update' | 'next'; word: string; on: string }

/** The days on one line, the one showing in orange. The next report is still to come, so there's nothing to open. */
function Days({ days, shown, show }: { days: Day[]; shown: Day['key']; show: (key: 'report' | 'update') => void }) {
  return <ol className="isolate m-0 grid list-none auto-cols-fr grid-flow-col p-0">
    {days.map(({ key, word, on }, i) => {
      const here = key === shown
      const look = cn('relative grid w-full justify-items-center gap-1.5 rounded-xl py-1 text-center', here ? 'text-ink' : 'text-ink-2')
      const inside = <>
        <span aria-hidden="true" className={cn('relative z-10 size-6 rounded-full', here ? 'bg-you ring-4 ring-you/25' : key === 'next' ? 'border-2 border-dashed border-ink-3 bg-surface' : 'bg-brand')} />
        <span className={cn('whitespace-nowrap text-meta [@media(max-width:359px)]:text-note tablet:text-body', here && 'font-semibold')}>{word}</span>
        <span className="font-kit kit-row leading-none">{on}</span></>
      return <li key={key} className="relative">
        {i > 0 && <span aria-hidden="true" className={cn('absolute right-1/2 top-[15px] w-full border-t-2', key === 'next' ? 'border-dashed border-ink-3' : 'border-brand')} />}
        {key === 'next' ? <div className={look}>{inside}</div> : <RowButton aria-pressed={here} onClick={() => show(key)} className={look}>{inside}</RowButton>}
      </li>
    })}
  </ol>
}

/** The latest report and the coach's update since it. The update has its own read: one that fails says so here and leaves
 *  the report's bars alone. Shown here is opened, so Home's row for it goes; that row opens My card at #assessment. */
export function YourGame({ latest, updates, readerId }: { latest?: FamilyReport; updates: SectionRead<PlayerAssessment | null>; readerId: string }) {
  const { t } = useTranslation()
  const { hash, key } = useLocation()
  const plan = useMySeason().data
  const [chosen, choose] = useState<'report' | 'update'>()
  const report = latest && reportSummary(latest.report)
  const update = newerThanReport(updates.data, latest?.sent_at)
  const failed = updates.data === undefined && updates.isError, ready = updates.data !== undefined || failed
  useEffect(() => { if (update) markOpened(readerId, readerId, 'evaluation', update.id) }, [update, readerId])
  useEffect(() => {
    if (hash !== '#assessment' || !ready) return
    const frame = requestAnimationFrame(() => document.getElementById('assessment')?.scrollIntoView?.({ block: 'start' }))
    return () => cancelAnimationFrame(frame)
  }, [hash, key, ready])

  const shown = update && (chosen !== 'report' || !report?.now) ? 'update' : 'report'
  const now = (shown === 'update' ? update : report?.now) as ReportRatings | null | undefined
  if (!now && !failed) return null
  const was = (shown === 'update' ? report?.now : report?.before) ?? null
  const next = plan && nextEvaluation(plan)
  const days: Day[] = [
    ...(latest && report?.now ? [{ key: 'report' as const, word: t('coachSquad:report'), on: kitDay(latest.report.report_day) }] : []),
    ...(update ? [{ key: 'update' as const, word: t('common:coachsUpdate'), on: kitDay(update.published_at) }] : []),
    ...(next ? [{ key: 'next' as const, word: t('common:reportNext'), on: kitDay(next) }] : []),
  ]
  return <section id="assessment" aria-labelledby="your-game" className="grid gap-3">
    <SectionLabel id="your-game">{t('common:yourGame')}</SectionLabel>
    {now && <div className={`${CARD} grid gap-6`}>
      <Days days={days} shown={shown} show={choose} />
      <div className="grid gap-5 border-t border-line pt-5"><Areas now={now} was={was} /></div>
      {shown === 'update' ? update?.message && <p className="m-0 whitespace-pre-wrap break-words rounded-xl bg-brand p-4 text-body text-on-brand">{update.message}</p>
        : latest && <Link to={`/player/development/reports/${encodeURIComponent(latest.evaluation_id)}`}
          className="inline-flex min-h-11 items-center justify-self-start rounded-md text-body font-medium text-ink underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t('common:openTheReport')}</Link>}
    </div>}
    {failed && <LoadError what={t('common:yourLatestAssessment')} onRetry={() => { updates.refetch() }} retrying={updates.isFetching} />}
  </section>
}

/** The areas it was rated on, as BandBars has them: six or four. Only the same scale is compared (movedUp). */
function Areas({ now, was }: { now: ReportRatings; was: ReportRatings | null }) {
  const { t } = useTranslation()
  const scheme = schemeOf(now), stages = scheme.scale === 'stages'
  const up = movedUp(now, was), moved = [...up, ...movedDown(now, was)]
  const order = scheme === SIX_AREAS ? CATEGORIES.map(([, key]) => key) : scheme.keys
  return <>{order.map(key => {
    const score = now[key], before = was?.[key]
    return score == null ? null : <AreaRow key={key} area={t(CATEGORIES.find(([, k]) => k === key)![0])} now={levelOf(score, stages)}
      was={before != null && moved.includes(key) ? levelOf(before, stages) : null} up={up.includes(key)} />
  })}</>
}
