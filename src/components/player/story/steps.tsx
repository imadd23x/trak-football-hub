import { StatusPill } from '@/components/trak/standard/StatusPill'
import type { ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowDown, ArrowRight, ArrowUp } from 'lucide-react'
import { BandBars, CATEGORIES } from '@/components/player/LatestEvaluation'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { NextObjectives, ObjectiveItem, ReportHomework, nextDates, readerOf } from '@/components/player/ReportIdp'
import { ReportBands } from '@/components/coach/squad/ReportBands'
import { bandStep, levelOf, movedDown, movedUp, ratingsOn, reportPeriod, reportSummary, type FamilyReport, type StoryStep } from '@/lib/player-report'
import { BANDS } from '@/lib/types'
import { bandWord } from '@/lib/band-words'
import { useFit } from '@/components/player/use-fit'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'
import { CARD, Tile } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-733's steps, moved out of ReportStory.tsx by TRAK-1076 (Player reports 3/12) unchanged, so each chapter module
   in story/ can show them until its own chapter lands. See ReportStory.tsx for their history. */

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
const dayOf = (iso: string) => format(parseISO(iso), 'EEE d MMM', { locale: dateLocale() })

export function StepHeading({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-title font-medium leading-tight text-ink">{children}</h2>
}

/** 1: the band on the "you" colour. */
export function Level({ one }: { one: FamilyReport }) {
  const { t } = useTranslation()
  const level = levelOf([one])
  const shown = level ? bandWord(level.band.word) : '—'
  const wordRef = useFit<HTMLParagraphElement>(undefined, shown)
  const Arrow = level?.way === 'up' ? ArrowUp : level?.way === 'down' ? ArrowDown : ArrowRight
  const step = level ? bandStep(level.band) : 0
  const from = one.coachName ? t('common:fromCoachOn', { coach: t('common:coachNamed', { name: one.coachName }), day: dayOf(one.sent_at) }) : dayOf(one.sent_at)
  return <section aria-labelledby="story-level" data-story="level" className="grid min-h-full content-between gap-6 rounded-2xl bg-you p-5 text-on-you laptop:p-6">
    <div className="grid min-w-0 gap-3">
      <h2 id="story-level" className="m-0 text-body font-medium">{t('common:yourLevel')}</h2>
      <p ref={wordRef} className="m-0 min-w-0 whitespace-nowrap font-kit kit-hero leading-[0.85] [&:lang(el)]:leading-[1.1]">{shown}</p>
      {level?.line && <p className="m-0 flex items-center gap-1.5 text-heading font-medium"><Arrow size={18} aria-hidden="true" />{level.line}</p>}
      <div aria-hidden="true" className="grid grid-cols-5 gap-1.5">
        {BANDS.map((b, i) => <div key={b.word} data-filled={i < step ? '' : undefined} className={`h-2 rounded-full ${i < step ? 'bg-on-you' : 'bg-on-you/25'}`} />)}
      </div>
    </div>
    <p className="m-0 text-caption">{from}</p>
  </section>
}

/** 2: the six parts, and which moved. */
export function Game({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  const now = ratingsOn(one.report, one.report.report_day)
  const before = one.report.last_report_day ? ratingsOn(one.report, one.report.last_report_day) : null
  const up = now ? movedUp(now, before) : [], down = now ? movedDown(now, before) : []
  // TRAK-967 (Mist): a part that moved up is a good pill, one that moved down a watch pill.
  const chips = (label: string, keys: typeof up, tone: 'good' | 'watch') => keys.length > 0 && <div className="flex flex-wrap items-center gap-2 text-caption text-ink-2">
    <span>{label}</span>
    {CATEGORIES.filter(([, key]) => keys.includes(key)).map(([word, key]) => <StatusPill key={key} tone={tone} size="sm">{t(word)}</StatusPill>)}
  </div>
  return <section aria-labelledby="story-game" data-story="game" className="grid content-start gap-4">
    {heading ? <StepHeading><span id="story-game">{t('common:yourGame')}</span></StepHeading>
      : <h2 id="story-game" className={`m-0 ${SECTION_LABEL}`}>{t('common:yourGame')}</h2>}
    {now && <div className={CARD}><BandBars assessment={now} before={before} steps /></div>}
    {chips(t('common:movedUpLabel'), up, 'good')}
    {chips(t('common:movedDownLabel'), down, 'watch')}
  </section>
}

/** 3: the counts two to a row, then the objectives as paths. */
export function Did({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  const s = reportSummary(one.report)
  const counts: [string, number, number][] = [
    ...(s.jobs.played ? [[t('coachSquad:reportJobs'), s.jobs.done, s.jobs.played] as [string, number, number]] : []),
    ...(s.objectives.total ? [[t('coachSquad:reportObjectives'), s.objectives.onTrack, s.objectives.total] as [string, number, number]] : []),
    ...(s.trainings.total ? [[t('coachSquad:reportTrainings'), s.trainings.attended, s.trainings.total] as [string, number, number]] : []),
  ]
  return <section aria-labelledby="story-did" data-story="did" className="grid content-start gap-4">
    {heading ? <StepHeading><span id="story-did">{t('common:whatYouDid')}</span></StepHeading>
      : <h2 id="story-did" className={`m-0 ${SECTION_LABEL}`}>{t('common:whatYouDid')}</h2>}
    {counts.length > 0 && <dl className="m-0 grid grid-cols-2 gap-3">
      {counts.map(([label, n, total]) => <Tile key={label} label={label}>{n}<span className="ml-1.5 font-sans text-caption font-normal tracking-normal text-ink-3">{t('common:ofTotal', { total })}</span></Tile>)}
    </dl>}
    {one.report.objectives.length > 0 && <ul aria-label={t('common:objectivesInReport')} className="m-0 grid list-none gap-3 p-0">
      {one.report.objectives.map(o => <li key={o.id} className={`grid content-start gap-2 ${CARD}`}>
        <span className="text-body font-medium text-ink">{shownObjective(o.title)}</span>
        <ObjectivePath label={shownObjective(o.title)} now={o.now} before={o.at_last_report} />
      </li>)}
    </ul>}
  </section>
}

function Heading({ id, big, children }: { id: string; big: boolean; children: ReactNode }) {
  return big ? <StepHeading><span id={id}>{children}</span></StepHeading> : <h2 id={id} className={`m-0 ${SECTION_LABEL}`}>{children}</h2>
}

/** TRAK-823: the report period and the progress chart; TRAK-843: the coach's report's tiles and chart, without the
 *  overall (the story's first step). */
export function Progress({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-progress" data-story="progress" className="grid content-start gap-4">
    <Heading id="story-progress" big={heading}>{t('common:yourProgress')}</Heading>
    <p className="m-0 text-caption text-ink-3">{reportPeriod(one.report.period_from, one.report.report_day)}</p>
    <ReportBands report={one.report} overall={false} pine />
  </section>
}

/** TRAK-823: each objective, the coach's word beside the player's own. */
export function Objectives({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  const reader = readerOf('player', one.report.player_name, one.coachName)
  return <section aria-labelledby="story-objectives" data-story="objectives" className="grid content-start gap-4">
    <Heading id="story-objectives" big={heading}>{t('common:yourObjectives')}</Heading>
    <ul className="m-0 grid list-none gap-3 p-0">
      {one.report.objectives.map(o => <li key={o.id} className={`grid content-start gap-1 ${CARD}`}><ObjectiveItem o={o} reader={reader} /></li>)}
    </ul>
  </section>
}

/** TRAK-823: the next period's objectives, with its dates. */
export function Next({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-next" data-story="next" className="grid content-start gap-4">
    <Heading id="story-next" big={heading}>{t('common:nextObjectives')}</Heading>
    <p className="m-0 text-caption text-ink-3">{nextDates(one.report)}</p>
    <div className={CARD}>
      <NextObjectives report={one.report} reader={readerOf('player', one.report.player_name, one.coachName)} />
    </div>
  </section>
}

/** TRAK-827: the homework given with the report. */
export function Homework({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-homework" data-story="homework" className="grid content-start gap-4">
    <Heading id="story-homework" big={heading}>{t('common:homework')}</Heading>
    <div className={CARD}><ReportHomework report={one.report} /></div>
  </section>
}

function CoachSaid({ one, big }: { one: FamilyReport; big: boolean }) {
  const { t } = useTranslation()
  const name = one.coachName?.trim()
  return <div className={big ? 'grid gap-4' : `grid gap-3 ${CARD}`}>
    {name && <p className="m-0 flex items-center gap-3 text-body font-medium text-ink">
      <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border border-line bg-raised text-note text-ink-2">{initials(name)}</span>
      {t('common:coachNamed', { name })}
    </p>}
    <p className={`m-0 whitespace-pre-line break-words text-ink ${big ? 'text-card leading-snug' : 'text-body'}`}>{one.note.trim()}</p>
  </div>
}

/** 4: the coach's message. */
export function Coach({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-coach" data-story="coach" className="grid content-start gap-4">
    {heading ? <StepHeading><span id="story-coach">{t('common:fromYourCoach')}</span></StepHeading>
      : <h2 id="story-coach" className={`m-0 ${SECTION_LABEL}`}>{t('common:fromYourCoach')}</h2>}
    <CoachSaid one={one} big={heading} />
  </section>
}

export const STEPS: Record<StoryStep, (props: { one: FamilyReport; heading?: boolean }) => ReactNode> = {
  level: Level, game: Game, did: Did, coach: Coach, progress: Progress, objectives: Objectives, homework: Homework, next: Next,
}
