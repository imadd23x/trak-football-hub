import { useId, useState, type KeyboardEvent } from 'react'
import { CARD_EDGE, ResultMark, RowButton, SECTION_LABEL, StatusPill } from '@/components/trak/standard'
import { StepHeading } from '@/components/player/story/StepHeading'
import type { ChapterProps } from '@/components/player/story/chapters'
import { matchResult, reportDate, type ReportMatch } from '@/lib/player-report'
import { shownJob, type JobKey } from '@/lib/games/job-words'
import { JOB_PITCHES, drawnJob } from '@/lib/games/job-drawings'
import { MomentPitch } from '@/components/player/joining/MomentPitch'
import { useTranslation } from '@/lib/i18n'

/* TRAK-1079 (Player reports 6/12, index TRAK-1073): "What was my job and how did it go?", one match at a time. The
   period's matches as the report holds them (published evaluations, in date order) are tabs; the one selected shows
   its ticket: the team's result (date, home or away when known, opponent, the score and its result, or that the score
   wasn't recorded, never a 0–0). Under it, apart, the player's own part: his job, whether he did it and against what was
   expected; or that he didn't play, with no evaluation. Only what the report holds: no moments, paths or replays from the
   match (TRAK-1104 draws a ready-made job, labelled as an illustration).
   "Did the job?" only where the copy holds it (TRAK-531). The tabs' arrow keys only move between matches, and a tap or
   a swipe on them never turns the chapter (data-no-swipe). */

const OUTCOME = { W: 'coachMatches:outcomeWon', D: 'coachMatches:outcomeDrew', L: 'coachMatches:outcomeLost' } as const
const LABEL = 'm-0 text-caption text-ink-3'

export function Matchdays({ one, chapter, headed }: ChapterProps<'matchdays'>) {
  const { t } = useTranslation()
  const { matches } = one.report
  const [picked, pick] = useState<string>()
  const m = matches.find(x => x.event_id === picked) ?? matches[0]
  if (!m) return null
  const many = matches.length > 1
  const jobs = chapter.jobs !== null
  const id = `match-${one.evaluation_id}`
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

  return <section aria-labelledby={headed ? 'story-lead' : 'story-matchdays'} data-story="matchdays" className="grid min-w-0 content-start gap-4">
    {!headed && <StepHeading><span id="story-matchdays">{chapter.label}</span></StepHeading>}
    {/* As many as fit, in a row that scrolls sideways; a long name takes two lines, then "…". */}
    {many && <div role="tablist" aria-label={t('common:selectMatch')} onKeyDown={onKeys} data-no-swipe=""
      className="-m-1 flex gap-2 overflow-x-auto p-1">
      {matches.map(x => {
        const on = x === m
        return <RowButton key={x.event_id} role="tab" id={`${id}-${x.event_id}`} data-match={x.event_id} aria-selected={on}
          aria-controls={`${id}-ticket`} tabIndex={on ? 0 : -1} onClick={() => pick(x.event_id)}
          label={`${reportDate(x.day)}, ${t(x.home_away === 'away' ? 'coachSquad:reportAt' : 'coachSquad:reportVs', { opponent: opponent(x) })}`}
          className={`grid min-w-36 flex-1 content-start gap-0.5 rounded-xl border px-3.5 py-2.5 text-left ${on
            ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink hover:border-line-strong'}`}>
          <span className={`text-note ${on ? '' : 'text-ink-3'}`}>{reportDate(x.day)}</span>
          <span className="line-clamp-2 break-words text-caption font-medium">{opponent(x)}</span>
        </RowButton>
      })}
    </div>}
    <div id={`${id}-ticket`} role={many ? 'tabpanel' : undefined} aria-labelledby={many ? `${id}-${m.event_id}` : undefined}
      className={`grid ${CARD_EDGE}`}>
      <MatchTicket m={m} jobs={jobs} reader="player" sentAt={one.sent_at} />
    </div>
  </section>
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
function JobDrawing({ job }: { job: JobKey }) {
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
