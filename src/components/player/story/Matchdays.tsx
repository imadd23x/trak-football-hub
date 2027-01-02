import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ResultMark, RowButton, SECTION_LABEL, StatusPill } from '@/components/trak/standard'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import type { ChapterProps } from '@/components/player/story/chapters'
import { ChapterHeadline, ChapterKicker, ChapterSticker, ReportCrest } from '@/components/player/story/ReportArt'
import { matchResult, reportDate, type ReportMatch } from '@/lib/player-report'
import { shownJob, type JobKey } from '@/lib/games/job-words'
import { JOB_PITCHES, drawnJob } from '@/lib/games/job-drawings'
import { MomentPitch } from '@/components/player/joining/MomentPitch'
import { i18n, useTranslation } from '@/lib/i18n'

/* TRAK-1079 (Player reports 6/12, index TRAK-1073): "What was my job and how did it go?", one match at a time, only
   what the report holds (published evaluations, in date order): no moments, paths or replays from the match (TRAK-1104
   draws a ready-made job, labelled as an illustration). "Did the job?" only where the copy holds it (TRAK-531). A tap,
   a swipe or the arrow keys on the matches never turn the chapter (data-no-swipe).
   TRAK-1113 (Report look 6/11): the report mockup's Matchdays on the sky slide. The kicker, "ON THE PITCH." and a
   button per match (date and opponent; pressed toggles, as TRAK-983 keeps tab rows to the coach's report; many scroll
   sideways). Under them the job as a heading, a set phrase from the job's result and the expectation, and both as
   pills. Beside them from 740 px, under them on a phone, the ticket: on paper the date, home or away, both crests with
   names (the academy's from family_academy, else the squad), the score and Win, Draw or Loss (never "–": a missing
   score says so), the ticket's notches; on pine the job's drawing, or its name, or that he didn't play. */

const OUTCOME = { W: 'coachMatches:outcomeWon', D: 'coachMatches:outcomeDrew', L: 'coachMatches:outcomeLost' } as const
const LABEL = 'm-0 text-caption text-ink-3'
const PRESSED = 'border-report-pine bg-report-pine text-report-paper'

/** The set phrase under the job: what the report's two marks say, the job's result and the expectation, and no more. */
function matchLine(m: ReportMatch, jobs: boolean) {
  return [jobs && m.did_job && i18n.t(`common:matchJobLine_${m.did_job}`),
    m.against_expectation && i18n.t(`common:matchExpectLine_${m.against_expectation}`)].filter(Boolean).join(' ')
}

export function Matchdays({ one, chapter, actions }: ChapterProps<'matchdays'> & { actions?: ReactNode }) {
  const { t } = useTranslation()
  const id = useId()
  const academy = useFamilyAcademy('player')
  const { matches } = one.report
  const [picked, pick] = useState<string>()
  const m = matches.find(x => x.event_id === picked) ?? matches[0]
  if (!m) return null
  const jobs = chapter.jobs !== null
  const opponent = (x: ReportMatch) => x.opponent ?? t('coachSquad:reportOpponent')
  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = matches.indexOf(m)
    const next = ({ ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: matches.length - 1 } as Record<string, number>)[e.key]
    if (next === undefined) return
    e.preventDefault()
    const to = matches[(next + matches.length) % matches.length]!
    pick(to.event_id)
    e.currentTarget.querySelector<HTMLElement>(`[data-match="${to.event_id}"]`)?.focus()
  }
  const heading = !m.played ? t('common:youDidntPlay') : jobs ? (m.job ? shownJob(m.job) : t('common:noJobGiven')) : null
  const line = m.played ? matchLine(m, jobs) : ''
  const pill = m.played && jobs ? m.did_job : null

  return <section aria-labelledby={`${id}-kicker`} data-story="matchdays"
    className="grid min-w-0 gap-3.5 [@container(min-width:740px)]:grid-cols-[48%_48%] [@container(min-width:740px)]:grid-rows-[1fr_auto_auto_1fr] [@container(min-width:740px)]:justify-between [@container(min-width:740px)]:gap-0">
    <div className="grid min-w-0 content-start [@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-2">
      <ChapterKicker chapter="matchdays" id={`${id}-kicker`}>{chapter.label}</ChapterKicker>
      <ChapterHeadline text={t('common:onThePitch')} className="[@container(min-width:740px)]:whitespace-nowrap" />
      {matches.length > 1 && <div role="group" aria-label={t('common:selectMatch')} onKeyDown={onKeys} data-no-swipe=""
        className="-mx-1 my-2 flex gap-1.5 overflow-x-auto p-1 [@container(min-width:740px)]:my-5">
        {matches.map(x => {
          const on = x === m
          return <RowButton key={x.event_id} data-match={x.event_id} aria-pressed={on} aria-controls={`${id}-ticket`}
            onClick={() => pick(x.event_id)}
            label={`${reportDate(x.day)}, ${t(x.home_away === 'away' ? 'coachSquad:reportAt' : 'coachSquad:reportVs', { opponent: opponent(x) })}`}
            className={`grid min-h-11 min-w-[6.25rem] flex-1 content-start gap-0.5 rounded-xl border px-[9px] py-2 text-left [@container(min-width:740px)]:px-3 [@container(min-width:740px)]:py-3 ${on
              ? PRESSED : 'border-report-ink/20 bg-report-paper/40 text-report-ink hover:border-report-pine'}`}>
            <span className="text-note font-medium [@container(min-width:740px)]:text-meta">{reportDate(x.day)}</span>
            <span className="line-clamp-2 break-words text-caption font-semibold">{opponent(x)}</span>
          </RowButton>
        })}
      </div>}
      <div aria-live="polite" className={matches.length > 1 ? '' : 'mt-3 [@container(min-width:740px)]:mt-5'}>
        <div key={m.event_id} className="grid min-w-0 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300">
          {heading && <h3 className="m-0 whitespace-pre-line break-words text-heading font-semibold leading-[1.12] tracking-[-.035em] text-report-ink [@container(min-width:740px)]:text-card [@container(min-width:740px)]:text-report-ink">{heading}</h3>}
          {line && <p className="m-0 mt-1.5 max-w-[44ch] text-body leading-[1.4] [text-wrap:pretty] [@container(min-width:740px)]:mt-2.5">{line}</p>}
          {(pill || (m.played && m.against_expectation)) && <p className="m-0 mt-2.5 flex flex-wrap items-center gap-2 text-meta [@container(min-width:740px)]:mt-3.5 [@container(min-width:740px)]:gap-3 [@container(min-width:740px)]:text-body">
            {pill && <strong className="rounded-full bg-report-paper/60 px-3 py-1 text-meta font-semibold text-report-pine [@container(min-width:740px)]:text-caption">{t(`common:jobPill_${pill}`)}</strong>}
            {m.against_expectation && <span>{t(`common:expectations_${m.against_expectation}`)}</span>}
          </p>}
        </div>
      </div>
    </div>
    <Ticket id={`${id}-ticket`} m={m} jobs={jobs} sentAt={one.sent_at} home={academy?.name ?? one.report.squad} logo={academy?.logo_url} opponent={opponent(m)} />
    {actions && <div className="[@container(min-width:740px)]:col-start-1 [@container(min-width:740px)]:row-start-3 [@container(min-width:740px)]:mt-[clamp(26px,3cqw,46px)]">{actions}</div>}
  </section>
}

/** A club on the ticket: its crest over its name. */
function Club({ name, crest }: { name: string; crest: ReactNode }) {
  return <div className="grid w-[32%] min-w-0 justify-items-center gap-[3px] text-caption font-semibold tracking-[-.025em] [@container(min-width:740px)]:gap-[5px] [@container(min-width:740px)]:text-heading">
    {crest}<span className="max-w-full [overflow-wrap:anywhere]">{name}</span>
  </div>
}

const CREST = 'w-[38px] [@container(min-width:740px)]:w-[clamp(44px,4.4cqw,65px)]'

/** The story's ticket, as the mockup's: the team's result on paper, the player's own part on pine. */
function Ticket({ id, m, jobs, sentAt, home, logo, opponent }: {
  id: string; m: ReportMatch; jobs: boolean; sentAt: string; home: string; logo?: string | null; opponent: string
}) {
  const { t } = useTranslation()
  const result = matchResult(m)
  const drawn = jobs && m.played ? drawnJob(m.job, sentAt) : null
  const part = !m.played ? <Plate title={t('common:ticketDidntPlay')} line={t('common:noIndividualRating')} />
    : drawn ? <JobDrawing job={drawn} />
    : <Plate label={jobs ? t('common:yourJob') : undefined} title={jobs ? (m.job ? shownJob(m.job) : t('common:noJobGiven')) : undefined} />
  return <div id={id} data-ticket="" className="min-w-0 overflow-hidden rounded-2xl bg-report-pine text-report-paper shadow-[0_6px_0_rgb(var(--t-report-ink)/0.12)] [@container(min-width:740px)]:col-start-2 [@container(min-width:740px)]:row-span-full [@container(min-width:740px)]:w-full [@container(min-width:740px)]:max-w-[510px] [@container(min-width:740px)]:rotate-1 [@container(min-width:740px)]:self-center [@container(min-width:740px)]:justify-self-center">
    <div className="relative bg-report-paper text-report-pine">
      <p className="m-0 flex justify-between gap-3 px-[18px] pt-3 text-note font-semibold uppercase tracking-[.1em] [@container(min-width:740px)]:px-[8%] [@container(min-width:740px)]:pt-[17px]">
        <span>{`${reportDate(m.day)} ${m.day.slice(0, 4)}`}</span>
        {(m.home_away === 'home' || m.home_away === 'away') && <span>{t(`common:${m.home_away}Match`)}</span>}
      </p>
      <div className="flex items-center justify-around px-[3%] pb-3 pt-1.5 text-center [@container(min-width:740px)]:pb-6 [@container(min-width:740px)]:pt-[13px]">
        <Club name={home} crest={<ReportCrest home name={home} logo={logo} className={CREST} />} />
        <div className="grid w-[34%] justify-items-center gap-1">
          {result ? <>
            <span className="whitespace-nowrap font-kit kit-card leading-none">{m.our_score}<span className="mx-1.5 [@container(min-width:740px)]:mx-2">–</span>{m.their_score}</span>
            <span className="rounded-full bg-report-pine/10 px-2 py-px text-note font-medium [@container(min-width:740px)]:px-[13px] [@container(min-width:740px)]:py-[3px] [@container(min-width:740px)]:text-caption">{t(`common:matchResult_${result}`)}</span>
          </> : <span className="text-caption font-medium">{t('common:matchScoreUnknown')}</span>}
        </div>
        <Club name={opponent} crest={<ReportCrest name={opponent} className={CREST} />} />
      </div>
      {/* The ticket's notches, in the slide's sky. */}
      <i aria-hidden="true" className="absolute -bottom-3 -left-3 size-6 rounded-full bg-report-sky" />
      <i aria-hidden="true" className="absolute -bottom-3 -right-3 size-6 rounded-full bg-report-sky" />
    </div>
    {/* On pine, the drawing's grey words (MomentPitch's legend, the caption, the steps) take the ticket's light colours;
        the pitch is as high as the mockup's, so the ticket stays in a laptop's window. */}
    <div className="[&_svg[role=img]]:max-h-[min(24vh,270px)] px-[18px] pb-4 pt-5 [--t-ink-2:var(--t-report-paper)] [--t-ink-3:var(--t-report-lime)] [@container(min-width:740px)]:px-[8%] [@container(min-width:740px)]:pb-6 [@container(min-width:740px)]:pt-7">
      {part}
    </div>
  </div>
}

/** The pine half without a drawing: the ticket sticker, then what the report says of his part. */
function Plate({ label, title, line }: { label?: string; title?: string; line?: string }) {
  return <div className="grid min-h-[150px] content-center justify-items-center gap-2 text-center [@container(min-width:740px)]:min-h-[220px]">
    <ChapterSticker chapter="matchdays" className="w-[60px] [@container(min-width:740px)]:w-[72px]" />
    {label && <p className="m-0 text-note font-semibold uppercase tracking-[.1em] text-report-lime">{label}</p>}
    {title && <p className="m-0 whitespace-pre-line break-words text-card font-semibold text-report-paper">{title}</p>}
    {line && <p className="m-0 text-body opacity-80">{line}</p>}
  </div>
}

/** TRAK-1084: one match's ticket, the story's and the full report's: the team's result, then apart the player's own
 *  part (his job and whether he did it where the copy holds them, against what was expected), or that he didn't play.
 *  Worded for its reader: "Your job" to the player; to the coach and the family, the player in the third person.
 *  `as` the opponent's heading level; `compact` a ticket inside a card. `sentAt`, when the report was sent: TRAK-1104's
 *  drawing of a ready-made job shows only in the player's own copy of a report sent after it came. */
export function MatchTicket({ m, jobs, reader, sentAt, as: Heading = 'h3', compact = false }: {
  m: ReportMatch; jobs: boolean; reader: 'coach' | 'player' | 'parent'; sentAt?: string; as?: 'h3' | 'h4'; compact?: boolean
}) {
  const { t } = useTranslation()
  const you = reader === 'player'
  const drawn = you && jobs ? drawnJob(m.job, sentAt) : null
  const result = matchResult(m)
  const pad = compact ? 'p-4' : 'p-5 laptop:p-6'
  return <>
    {/* The team's result. */}
    <div className={`grid gap-3 ${pad}`}>
      <p className="m-0 flex justify-between gap-3 text-caption text-ink-3">
        <span>{reportDate(m.day)}</span>
        {(m.home_away === 'home' || m.home_away === 'away') && <span>{t(`coachSchedule:${m.home_away}`)}</span>}
      </p>
      <Heading className={`m-0 break-words ${SECTION_LABEL}`}>{m.opponent ?? t('coachSquad:reportOpponent')}</Heading>
      {result ? <p className="m-0 flex flex-wrap items-center gap-3">
        <span className="font-kit kit-card leading-none text-ink">{`${m.our_score}–${m.their_score}`}</span>
        <span className="flex items-center gap-2 text-caption font-medium text-ink">
          <span aria-hidden="true"><ResultMark letter={result} /></span>{t(OUTCOME[result])}
        </span>
      </p> : <p className="m-0 text-body text-ink-2">{t('common:matchScoreUnknown')}</p>}
    </div>
    {/* His own part, apart from the team's. */}
    {!m.played ? <div className={`grid gap-1 border-t border-dashed border-line ${pad}`}>
      <p className="m-0 text-heading font-medium text-ink">{t(you ? 'common:youDidntPlay' : 'coachSquad:reportDidntPlay')}</p>
      {you && <p className="m-0 text-body text-ink-2">{t('common:matchNoEvaluation')}</p>}
    </div> : (jobs || m.against_expectation) && <div className={`grid gap-4 border-t border-dashed border-line ${pad}`}>
      {jobs && <div className="grid gap-1">
        <p className={LABEL}>{t(you ? 'common:yourJob' : 'coachMatches:jobLabel')}</p>
        {m.job ? <p className="m-0 whitespace-pre-line break-words text-heading font-medium text-ink">{shownJob(m.job)}</p>
          : <p className="m-0 text-body text-ink-2">{t('common:noJobGiven')}</p>}
        {m.did_job && (you
          ? <StatusPill tone={m.did_job === 'yes' ? 'done' : 'fact'} className="mt-1">{t(`common:didJob_${m.did_job}`)}</StatusPill>
          : <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className={LABEL}>{t('coachMatches:didTheJob')}</p>
            <StatusPill tone={m.did_job === 'yes' ? 'done' : 'fact'}>{t(`coachMatches:didJob_${m.did_job}`)}</StatusPill>
          </div>)}
      </div>}
      {drawn && <JobDrawing job={drawn} />}
      {m.against_expectation && <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={LABEL}>{t('common:againstExpected')}</p>
        <StatusPill tone={m.against_expectation === 'above' ? 'good' : 'fact'}>{t(`coachMatches:against_${m.against_expectation}`)}</StatusPill>
      </div>}
    </div>}
  </>
}

const STEPS = [1, 2, 3] as const

/** TRAK-1104: how a ready-made job looks, as a drawing and its steps, said first to be an illustration: never his match. */
export function JobDrawing({ job }: { job: JobKey }) {
  const { t } = useTranslation()
  const caption = useId()
  return <figure aria-labelledby={caption} className="m-0 grid gap-3">
    <figcaption id={caption} className={LABEL}>{t('common:jobIllustration')}</figcaption>
    <MomentPitch pitch={JOB_PITCHES[job]} answered />
    <ol className="m-0 grid list-decimal gap-1 pl-5 text-body text-ink-2">
      {STEPS.map(n => <li key={n}>{t(`jobSteps:${job}_step${n}`)}</li>)}
    </ol>
  </figure>
}
