import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { format, parseISO } from 'date-fns'
import { ArrowDown, ArrowRight, ArrowUp, FileText, IdCard, X } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { BandBars, CATEGORIES } from '@/components/player/LatestEvaluation'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { NextObjectives, ObjectiveItem, ReportHomework, nextDates, readerOf } from '@/components/player/ReportIdp'
import { ReportBands } from '@/components/coach/squad/ReportBands'
import { useFamilyFeatureState } from '@/components/trak/parked'
import {
  bandStep, fullReportPath, levelOf, movedDown, movedUp, ratingsOn, reportPeriod, reportSummary, stepAfter, storySteps, type FamilyReport, type StoryStep,
} from '@/lib/player-report'
import { BANDS } from '@/lib/types'
import { bandWord } from '@/lib/band-words'
import { useFit } from '@/components/player/use-fit'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-733 (Player look 10/15, index TRAK-723): a report in the player look, told one thing at a time on a phone.
   1 Your level: the band in kit lettering on the "you" colour, the change from the report before, the band in five
   steps, who it is from and when. 2 Your game: the six parts in five steps each, with Moved up and Moved down.
   3 What you did: the report's counts two to a row, then its objectives as paths. 4 From your coach: the name and the
   message (left out when there is none: three steps). See my card is the main button and Done closes, on the last step.
   A tap on the right half goes on, on the left half back; the arrow keys too; real Back and Next buttons for a screen
   reader. Four ticks across the top. It always opens on step 1 (the step is the component's own state, not a link).
   Reduced motion: no slide. On a laptop: one page in the dialog, in one column (TRAK-752). Same data as TRAK-700's
   pop-up (report_for_player); no goals and assists, which the report doesn't carry.
   TRAK-764 (Imad, 5 Dec): on a phone the story fills the screen, like a story on Instagram (no sheet, nothing behind
   it), with × at the top. Its last step, and the laptop page's foot, have Full report (the main button, opening the
   coach's report as sent) and See my card. No Done: × closes.
   TRAK-823 (IDP 13/27, v7): with idp the story opens on Your progress (the report period and the progress chart),
   then Your objectives (the coach's word and the player's own), From your coach and Next period's objectives with
   their dates; the laptop page shows the same, in that order. */

const tile = 'grid content-start gap-1 rounded-2xl border border-line bg-surface p-4'
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')
const dayOf = (iso: string) => format(parseISO(iso), 'EEE d MMM', { locale: dateLocale() })

function StepHeading({ children }: { children: ReactNode }) {
  return <h2 className="m-0 text-title font-medium leading-tight text-ink">{children}</h2>
}

/** 1: the band on the "you" colour. */
function Level({ one }: { one: FamilyReport }) {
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
function Game({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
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
      : <h2 id="story-game" className="m-0 text-heading font-medium text-ink">{t('common:yourGame')}</h2>}
    {now && <div className="rounded-2xl border border-line bg-surface p-5"><BandBars assessment={now} before={before} steps /></div>}
    {chips(t('common:movedUpLabel'), up, 'good')}
    {chips(t('common:movedDownLabel'), down, 'watch')}
  </section>
}

/** 3: the counts two to a row, then the objectives as paths. */
function Did({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  const s = reportSummary(one.report)
  const counts: [string, number, number][] = [
    ...(s.jobs.played ? [[t('coachSquad:reportJobs'), s.jobs.done, s.jobs.played] as [string, number, number]] : []),
    ...(s.objectives.total ? [[t('coachSquad:reportObjectives'), s.objectives.onTrack, s.objectives.total] as [string, number, number]] : []),
    ...(s.trainings.total ? [[t('coachSquad:reportTrainings'), s.trainings.attended, s.trainings.total] as [string, number, number]] : []),
  ]
  return <section aria-labelledby="story-did" data-story="did" className="grid content-start gap-4">
    {heading ? <StepHeading><span id="story-did">{t('common:whatYouDid')}</span></StepHeading>
      : <h2 id="story-did" className="m-0 text-heading font-medium text-ink">{t('common:whatYouDid')}</h2>}
    {counts.length > 0 && <dl className="m-0 grid grid-cols-2 gap-3">
      {counts.map(([label, n, total]) => <div key={label} className={`${tile} flex flex-col-reverse items-center justify-items-center text-center`}>
        <dt className="text-caption text-ink-3">{label}</dt>
        <dd className="m-0 flex items-baseline justify-center gap-1.5 text-ink">
          <span className="font-kit kit-card leading-none">{n}</span>
          <span className="text-caption text-ink-3">{t('common:ofTotal', { total })}</span>
        </dd>
      </div>)}
    </dl>}
    {one.report.objectives.length > 0 && <ul aria-label={t('common:objectivesInReport')} className="m-0 grid list-none gap-3 p-0">
      {one.report.objectives.map(o => <li key={o.id} className={`${tile} gap-2`}>
        <span className="text-body font-medium text-ink">{shownObjective(o.title)}</span>
        <ObjectivePath label={shownObjective(o.title)} now={o.now} before={o.at_last_report} />
      </li>)}
    </ul>}
  </section>
}

function Heading({ id, big, children }: { id: string; big: boolean; children: ReactNode }) {
  return big ? <StepHeading><span id={id}>{children}</span></StepHeading> : <h2 id={id} className="m-0 text-heading font-medium text-ink">{children}</h2>
}

/** TRAK-823: the report period and the progress chart; TRAK-843: the coach's report's tiles and chart, without the
 *  overall (the story's first step). */
function Progress({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-progress" data-story="progress" className="grid content-start gap-4">
    <Heading id="story-progress" big={heading}>{t('common:yourProgress')}</Heading>
    <p className="m-0 text-caption text-ink-3">{reportPeriod(one.report.period_from, one.report.report_day)}</p>
    <ReportBands report={one.report} overall={false} pine />
  </section>
}

/** TRAK-823: each objective, the coach's word beside the player's own. */
function Objectives({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  const reader = readerOf('player', one.report.player_name, one.coachName)
  return <section aria-labelledby="story-objectives" data-story="objectives" className="grid content-start gap-4">
    <Heading id="story-objectives" big={heading}>{t('common:yourObjectives')}</Heading>
    <ul className="m-0 grid list-none gap-3 p-0">
      {one.report.objectives.map(o => <li key={o.id} className={tile}><ObjectiveItem o={o} reader={reader} /></li>)}
    </ul>
  </section>
}

/** TRAK-823: the next period's objectives, with its dates. */
function Next({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-next" data-story="next" className="grid content-start gap-4">
    <Heading id="story-next" big={heading}>{t('common:nextObjectives')}</Heading>
    <p className="m-0 text-caption text-ink-3">{nextDates(one.report)}</p>
    <div className="rounded-2xl border border-line bg-surface p-4">
      <NextObjectives report={one.report} reader={readerOf('player', one.report.player_name, one.coachName)} />
    </div>
  </section>
}

/** TRAK-827: the homework given with the report. */
function Homework({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-homework" data-story="homework" className="grid content-start gap-4">
    <Heading id="story-homework" big={heading}>{t('common:homework')}</Heading>
    <div className="rounded-2xl border border-line bg-surface p-4"><ReportHomework report={one.report} /></div>
  </section>
}

function CoachSaid({ one, big }: { one: FamilyReport; big: boolean }) {
  const { t } = useTranslation()
  const name = one.coachName?.trim()
  return <div className={big ? 'grid gap-4' : 'grid gap-3 rounded-2xl border border-line bg-surface p-5'}>
    {name && <p className="m-0 flex items-center gap-3 text-body font-medium text-ink">
      <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border border-line bg-raised text-note text-ink-2">{initials(name)}</span>
      {t('common:coachNamed', { name })}
    </p>}
    <p className={`m-0 whitespace-pre-line break-words text-ink ${big ? 'text-card leading-snug' : 'text-body'}`}>{one.note.trim()}</p>
  </div>
}

/** 4: the coach's message. */
function Coach({ one, heading = true }: { one: FamilyReport; heading?: boolean }) {
  const { t } = useTranslation()
  return <section aria-labelledby="story-coach" data-story="coach" className="grid content-start gap-4">
    {heading ? <StepHeading><span id="story-coach">{t('common:fromYourCoach')}</span></StepHeading>
      : <h2 id="story-coach" className="m-0 text-heading font-medium text-ink">{t('common:fromYourCoach')}</h2>}
    <CoachSaid one={one} big={heading} />
  </section>
}

const STEPS: Record<StoryStep, (props: { one: FamilyReport; heading?: boolean }) => ReactNode> = {
  level: Level, game: Game, did: Did, coach: Coach, progress: Progress, objectives: Objectives, homework: Homework, next: Next,
}

/** Full report (the main button) and See my card: one under the other in the story, side by side on a laptop. */
function Finish({ one, side = false }: { one: FamilyReport; side?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <div className={side ? 'grid grid-cols-2 gap-3' : 'grid gap-2'}>
    <Button className="w-full" onClick={() => navigate(fullReportPath(one.evaluation_id))}><FileText size={16} aria-hidden="true" />{t('common:fullReport')}</Button>
    <Button variant="secondary" className="w-full" onClick={() => navigate('/player/card')}><IdCard size={16} aria-hidden="true" />{t('common:seeMyCard')}</Button>
  </div>
}

/** A phone's story. Taps on the step's own controls do what they say; anywhere else, right half on, left half back. */
export function ReportStory({ one, onClose }: { one: FamilyReport; onClose: () => void }) {
  const { t } = useTranslation()
  // TRAK-823: no steps until the idp switch answers, or the old story shows first (live check, 15 Dec).
  const idp = useFamilyFeatureState('idp')
  const steps = idp.known ? storySteps(one.note, idp.on ? one.report : undefined) : []
  const [at, setAt] = useState(0)
  const go = (way: 1 | -1) => setAt(now => stepAfter(now, way, steps.length))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // TRAK-843: the arrows that moved between the rating tiles don't turn the step too.
      if (e.defaultPrevented) return
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [steps.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return
    const box = e.currentTarget.getBoundingClientRect()
    go(e.clientX - box.left < box.width / 2 ? -1 : 1)
  }
  // The switch can answer after the story opened, with fewer steps: stay within them.
  const step: StoryStep | undefined = steps[Math.min(at, steps.length - 1)]
  const Step = step && STEPS[step]
  const last = step != null && step === steps.at(-1)
  return <div className="grid h-full grid-rows-[auto_1fr_auto] gap-4">
    <div className="flex items-center gap-3">
      {/* TRAK-856: no ticks until the steps are known, so it never says "Step 1 of 0". */}
      {steps.length > 0 ? <ol aria-label={t('common:storyStep', { n: at + 1, total: steps.length })} className="m-0 grid flex-1 list-none gap-1 p-0"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => <li key={s} aria-current={i === at ? 'step' : undefined} data-done={i <= at ? '' : undefined}
          className={`h-1 rounded-full ${i <= at ? 'bg-ink' : 'bg-line'}`} />)}
      </ol> : <div className="flex-1" />}
      <button type="button" onClick={onClose} aria-label={t('coachSchedule:close')}
        className="-mr-2 grid size-11 flex-none place-items-center rounded-full text-ink hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary">
        <X size={22} aria-hidden="true" />
      </button>
    </div>
    {/* A tap anywhere but a control moves; the keyboard and a screen reader use the arrows and the buttons below. */}
    <div onClick={tap} data-testid="story-body" aria-busy={!Step} className="grid cursor-pointer select-none">
      {Step && <div key={step} className="grid motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 motion-safe:duration-200">
        <Step one={one} />
      </div>}
    </div>
    <div className="grid gap-3">
      {last && <Finish one={one} />}
      <div className="flex justify-between">
        <button type="button" onClick={() => go(-1)} disabled={at === 0}
          className="sr-only rounded-md px-3 py-2 text-caption font-medium text-ink focus:not-sr-only focus-visible:ring-2 focus-visible:ring-primary">{t('common:storyBack')}</button>
        <button type="button" onClick={() => go(1)} disabled={last}
          className="sr-only rounded-md px-3 py-2 text-caption font-medium text-ink focus:not-sr-only focus-visible:ring-2 focus-visible:ring-primary">{t('common:storyNext')}</button>
      </div>
    </div>
  </div>
}

/** A laptop's page: everything at once, in one column. */
export function ReportPage({ one }: { one: FamilyReport }) {
  const idp = useFamilyFeatureState('idp')
  return <div className="grid gap-6 pb-6" aria-busy={!idp.known}>
    {idp.known && storySteps(one.note, idp.on ? one.report : undefined).map(s => { const Step = STEPS[s]; return <Step key={s} one={one} heading={false} /> })}
    <Finish one={one} side />
  </div>
}

/** TRAK-764: a phone's story over the whole screen: no sheet, and no page showing behind it. Escape, × and Back close
 *  it; focus stays inside while it's open. `children` is the story, or what shows while it reads. */
export function StoryScreen({ open, title, onClose, withClose = false, children }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode
  /** For what shows before the story (loading, a failed read): the story has its own ×. */
  withClose?: boolean
}) {
  const { t } = useTranslation()
  return <DialogPrimitive.Root open={open} onOpenChange={next => { if (!next) onClose() }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Content aria-describedby={undefined} data-story-screen=""
        className="arc fixed inset-0 z-[60] grid overflow-y-auto bg-ground px-4 text-ink outline-none"
        style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))', paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}>
        <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
        {withClose ? <div className="grid content-start gap-4">
          <button type="button" onClick={onClose} aria-label={t('coachSchedule:close')}
            className="-mr-2 grid size-11 place-items-center justify-self-end rounded-full text-ink hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary">
            <X size={22} aria-hidden="true" />
          </button>
          {children}
        </div> : children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
}
