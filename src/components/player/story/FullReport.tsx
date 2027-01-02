import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useFit } from '@/components/player/use-fit'
import { ChoiceTag, NextObjectives, nextDates, type Reader } from '@/components/player/ReportIdp'
import { bandWord } from '@/lib/band-words'
import { evalDay } from '@/lib/evaluation'
import { shownJob } from '@/lib/games/job-words'
import { drawnJob } from '@/lib/games/job-drawings'
import { shownObjective } from '@/lib/objective-words'
import { lineWord } from '@/lib/position-words'
import { matchResult, periodDates, reportDate, reportPeriod, reportSummary, skillBands, type PlayerReport, type ReportMatch } from '@/lib/player-report'
import type { ChapterKey, Count } from '@/lib/report-chapters'
import { ATTRIBUTE_WORD } from '@/lib/squad/attribute-words'
import { drillName, homeworkName } from '@/lib/training/library/homework'
import { PINE_BANDS } from '@/lib/types'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ChapterKicker, ChapterSticker, ReportCrest, ReportPoster } from './ReportArt'
import { JobDrawing } from './Matchdays'
import { Tally, Voices } from './Training'

/* TRAK-1118 (Report look 11/11, index TRAK-1107, Tarek 1 Jan): the Full report in the report mockup's look, the same
   page for the player, a parent and the coach (ReportBody lays them out). The head on pine: the period, the name in
   capitals, "Academy · U16 · Midfielder · #8" and the jersey poster. The coach's note as a quote on iris. Then the parts
   on paper cards in the mockup's order: Progress, Training, Matchdays, What you worked on, and Next up on lime across
   the page. On the player's copy a part links into its chapter of the story. */

/** What the page knows of the player beyond the report: the academy's name, the position and the roster's number. */
export type ReportAbout = { academy?: string | null; position?: string | null; shirt?: number | null }

export function FullReportHead({ report: r, about = {} }: { report: PlayerReport; about?: ReportAbout }) {
  const { t } = useTranslation()
  const name = useFit<HTMLHeadingElement>(undefined, r.player_name)
  const facts = [about.academy, r.squad, about.position && lineWord(about.position), about.shirt != null && `#${about.shirt}`].filter(Boolean).join(' · ')
  return <section aria-label={t('common:fullReport')} data-report-head=""
    className="relative isolate flex min-h-[182px] items-center overflow-clip rounded-2xl bg-report-pine bg-gradient-to-r from-report-pine from-10% to-report-pine-2 p-5 text-report-paper [container-type:inline-size] laptop:min-h-[240px] laptop:px-[5%] laptop:py-10">
    {/* The words keep to the left; the poster fills the right, behind them where a long name reaches it. */}
    <div className="relative z-[2] grid min-w-0 max-w-[62%] content-start laptop:max-w-[52%]">
      <ChapterKicker chapter="overview">
        <span aria-hidden="true">{periodDates(r.period_from, r.report_day)}</span>
        <span className="sr-only">{reportPeriod(r.period_from, r.report_day)}</span>
      </ChapterKicker>
      <h2 ref={name} className="m-0 mt-3 min-w-0 font-kit kit-headline laptop:mt-5">{r.player_name}</h2>
      {facts && <p className="m-0 mt-2 break-words text-caption laptop:text-body">{facts}</p>}
    </div>
    <ReportPoster name={r.player_name} shirt={about.shirt}
      className="absolute bottom-0 left-[61%] right-0 top-[5px] laptop:inset-y-0 laptop:left-[55%] laptop:right-[2%]" />
  </section>
}

/** The coach's note as the mockup's statement: the speech sticker, the quote, the coach's name. */
export function CoachQuote({ note, coach }: { note: string; coach: string }) {
  const { t } = useTranslation()
  return <section aria-label={t('common:chapterCoach')} className="rounded-2xl bg-report-iris p-5 text-report-ink laptop:px-[5%] laptop:py-[30px]">
    <figure className="m-0 flex items-center gap-4 laptop:gap-6">
      <ChapterSticker chapter="coach" className="w-[52px] shrink-0 laptop:w-[64px]" />
      <div className="grid min-w-0 gap-2">
        <blockquote className="m-0"><p className="m-0 whitespace-pre-line break-words text-heading font-semibold leading-[1.35] tracking-[-.022em] text-report-ink">{t('common:noteQuote', { note })}</p></blockquote>
        <figcaption className="text-caption">{coach}</figcaption>
      </div>
    </figure>
  </section>
}

/** A part on its paper card, its title and, on the player's copy, the way into its chapter; `wide`, Next up: on lime,
 *  across both columns. Each card is its own container, so its rows follow the card's width, not the page's. */
function Sheet({ id, title, link, wide = false, children }: { id: string; title: string; link?: ReactNode; wide?: boolean; children: ReactNode }) {
  return <section aria-labelledby={id} className={cn('min-w-0 rounded-2xl p-5 text-report-ink [container-type:inline-size] laptop:p-6',
    wide ? 'bg-report-lime [@container(min-width:640px)]:col-span-2' : 'border border-line bg-surface')}>
    <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-x-2.5">
      <h3 id={id} className="m-0 min-w-0 break-words text-card font-semibold tracking-[-.032em] text-report-ink">{title}</h3>
      {link}
    </div>
    {children}
  </section>
}

const ROW = 'border-t border-line'

/** "Overall" and each skill: the band before, then now with its dot. A first report has no before. */
function ProgressRows({ report }: { report: PlayerReport }) {
  const { t } = useTranslation()
  const { overall, overallBefore } = reportSummary(report)
  const rows = [
    ...(overall ? [{ key: 'overall', name: t('coachSquad:reportOverall'), was: overallBefore ? bandWord(overallBefore.word) : null, now: bandWord(overall.word),
      colour: PINE_BANDS[overall.word as keyof typeof PINE_BANDS].color }] : []),
    ...skillBands(report).map(s => ({ key: s.key, name: t(ATTRIBUTE_WORD[s.key]), was: 'was' in s.change ? s.change.was : null, now: s.change.now, colour: s.colour })),
  ]
  return <ul className="m-0 list-none p-0">
    {/* The band beside the skill, as in the mockup; it drops under the name only where the two don't fit on one line,
        so a long Greek name (Φυσική κατάσταση) keeps its words whole. */}
    {rows.map(r => <li key={r.key} className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3 ${ROW}`}>
      <span className="min-w-0 break-words text-body font-semibold">{r.name}</span>
      <span className="ml-auto flex flex-wrap items-center justify-end gap-x-2.5 text-right">
        {r.was && <span aria-hidden="true" className="text-caption text-ink-2">{r.was} →</span>}
        <span className="flex items-center gap-2 text-body font-semibold tracking-[-.025em] tablet:min-w-[118px]">
          <i aria-hidden="true" className="size-2.5 shrink-0 rounded-full shadow-[0_0_0_1.4px_rgb(var(--t-surface))]" style={{ background: r.colour }} />
          {r.now}{r.was && <span className="sr-only">, {t('common:fromStep', { step: r.was })}</span>}
        </span>
      </span>
    </li>)}
  </ul>
}

/** The period's trainings attended and (with idp, never a parent's copy) the last homework done, over their ticks; then
 *  each drill done: its name in bold, then the homework's title. */
function TrainingCounts({ trainings, practice, drills }: { trainings: Count | null; practice: Count | null; drills: NonNullable<PlayerReport['last_homework']> }) {
  const { t } = useTranslation()
  return <>
    {(trainings || practice) && <dl className="m-0 flex gap-[8%]">
      {trainings && <Tally label={t('common:trainingsAttended')} count={trainings} />}
      {practice && <Tally label={t('common:homePracticeDone')} count={practice} />}
    </dl>}
    {drills.map((h, i) => <p key={i} className="m-0 mt-3.5 break-words text-body leading-[1.45] [&+p]:mt-1.5">
      <strong className="font-semibold">{h.drill ? drillName(h.drill) : h.title}.</strong>{h.drill && h.title && ` ${h.title}`}
    </p>)}
  </>
}

/** One match: the opponent's crest, name, day and where, the score; then the player's part: that he didn't play, or his
 *  job and whether he did it where the copy holds them, and against what was expected. */
function MatchRow({ m, jobs, you, sentAt }: { m: ReportMatch; jobs: boolean; you: boolean; sentAt?: string }) {
  const { t } = useTranslation()
  const opponent = m.opponent ?? t('coachSquad:reportOpponent')
  const result = matchResult(m)
  const drawn = you && jobs && m.played ? drawnJob(m.job, sentAt) : null
  return <li className={`mt-4 grid gap-2 pt-4 ${ROW}`}>
    <div className="flex items-center gap-3">
      <ReportCrest name={opponent} className="w-[34px]" />
      <div className="grid min-w-0 flex-1">
        <h4 className="m-0 break-words text-body font-semibold">{opponent}</h4>
        <span className="text-meta text-ink-2">{reportDate(m.day)}{(m.home_away === 'home' || m.home_away === 'away') && ` · ${t(`coachSchedule:${m.home_away}`)}`}</span>
      </div>
      {result ? <span className="shrink-0 whitespace-nowrap font-kit kit-row leading-none">
        <span aria-hidden="true">{m.our_score} – {m.their_score}</span>
        <span className="sr-only">{`${m.our_score}–${m.their_score}, ${t(`common:matchResult_${result}`)}`}</span>
      </span> : <span className="max-w-[45%] text-right text-caption text-ink-2">{t('common:matchScoreUnknown')}</span>}
    </div>
    {!m.played ? <p className="m-0 text-caption text-ink-2">{t(you ? 'common:youDidntPlay' : 'coachSquad:reportDidntPlay')}</p> : <>
      {jobs && <p className="m-0 break-words text-caption">
        <span className="font-semibold">{t(you ? 'common:yourJob' : 'coachMatches:jobLabel')}</span> · {m.job ? shownJob(m.job) : t('common:noJobGiven')}
      </p>}
      {jobs && m.did_job && <p className="m-0 text-meta font-semibold text-ink-2">{t(you ? `common:didJob_${m.did_job}` : `coachMatches:didJob_${m.did_job}_sum`)}</p>}
      {drawn && <JobDrawing job={drawn} />}
    </>}
    {m.played && m.against_expectation && <p className="m-0 text-meta text-ink-2">{t('common:againstExpected')} · {t(`coachMatches:against_${m.against_expectation}`)}</p>}
  </li>
}

type Parts = {
  report: PlayerReport; reader: 'coach' | 'player' | 'parent'; words: Reader; first: string; idp: boolean; jobs: boolean; sentAt?: string
  /** The player's copy only: where a part's chapter opens in the story; null where it has none. */
  explore?: (chapter: ChapterKey) => string | null
}

/** The parts, each only when the report has something for it, in the mockup's order. */
export function FullReportParts({ report: r, reader, words, first, idp, jobs, sentAt, explore }: Parts) {
  const { t } = useTranslation()
  const you = reader === 'player'
  const id = (key: string) => `${key}-${r.squad_player_id}`
  const link = (chapter: ChapterKey, text: string, label?: string) => {
    const to = explore?.(chapter)
    return to ? <Link to={to} aria-label={label}
      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md text-caption font-medium hover:underline hover:underline-offset-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {text}<ArrowUpRight size={16} aria-hidden="true" /></Link> : undefined
  }
  const last = jobs ? r.last_homework ?? [] : []
  const drills = idp ? last.filter(h => h.total > 0) : []
  const trainings = r.trainings.total > 0 ? { done: r.trainings.attended, of: r.trainings.total } : null
  const practice = drills.length ? { done: drills.reduce((n, h) => n + h.done, 0), of: drills.reduce((n, h) => n + h.total, 0) } : null
  const played = r.matches.filter(m => m.played).length
  const dates = idp ? nextDates(r) : null
  const given = jobs ? r.homework ?? [] : []

  const sheets = [
    skillBands(r).length > 0 && <Sheet key="progress" id={id('progress')} title={t('common:chapterProgress')}
      link={link('progress', t('common:storyExplore'), t('common:storyExploreName', { chapter: t('common:chapterProgress') }))}>
      <ProgressRows report={r} />
    </Sheet>,
    (trainings || practice) && <Sheet key="training" id={id('training')} title={t('common:chapterTraining')} link={link('training', t('common:yourGoals'))}>
      <TrainingCounts trainings={trainings} practice={practice} drills={drills} />
    </Sheet>,
    r.matches.length > 0 && <Sheet key="matchdays" id={id('matchdays')} title={t('common:chapterMatchdays')} link={link('matchdays', t('common:seeMatches'))}>
      <p className="m-0 text-body">{you ? t('common:playedInMatches', { played, count: r.matches.length })
        : t('common:namePlayedInMatches', { name: first, played, count: r.matches.length })}</p>
      <ul className="m-0 list-none p-0">{r.matches.map(m => <MatchRow key={m.event_id} m={m} jobs={jobs} you={you} sentAt={sentAt} />)}</ul>
    </Sheet>,
    r.objectives.length > 0 && <Sheet key="worked" id={id('worked')} title={you ? t('common:whatYouWorkedOn') : t('common:whatNameWorkedOn', { name: first })}>
      <ul className="m-0 list-none p-0">{r.objectives.map(o => <li key={o.id} className={`py-3 first:border-t-0 first:pt-0 ${ROW}`}>
        <p className="m-0 flex flex-wrap items-center gap-2">
          <strong className="min-w-0 break-words text-body font-semibold">{shownObjective(o.title)}</strong><ChoiceTag o={o} reader={words} />
        </p>
        <Voices o={o} reader={words} own={idp} />
      </li>)}</ul>
    </Sheet>,
    (dates || given.length > 0) && <Sheet key="next" id={id('next')} title={t('common:chapterNext')} link={link('next', t('common:selectAFocus'))} wide>
      {dates && <p className="m-0 mb-3 text-body font-semibold">{t('common:nextPeriodDates', { dates })}</p>}
      {dates && <NextObjectives report={r} reader={words} />}
      {given.map(h => <p key={h.id} className="m-0 mt-3.5 break-words text-body">
        <strong className="font-semibold">{t('common:atHome')}</strong> · {homeworkName(h)}, {t('common:homeworkOften', { times: h.per_week, date: evalDay(h.ends_on) })}
      </p>)}
    </Sheet>,
  ].filter(Boolean)
  // Two columns once the report is 640 px wide: the mockup's switch at a 740 px screen, less the page's edges.
  return sheets.length ? <div className="grid gap-4 [@container(min-width:640px)]:grid-cols-2">{sheets}</div> : null
}
