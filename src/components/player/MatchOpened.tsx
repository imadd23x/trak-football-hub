import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUp, Check, Lock, Minus } from 'lucide-react'
import { Ball, Boot, NextMatch } from '@/components/player/MatchList'
import { CARD_EDGE, ResultMark } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { PITCH } from '@/lib/fixed-colours'
import type { Against, DidJob } from '@/lib/games/evaluation'
import { slotsOf } from '@/lib/games/formations'
import { shownJob } from '@/lib/games/job-words'
import { useMarkOpened } from '@/lib/games/news'
import { fetchReview, whatWeAsked } from '@/lib/games/reviews'
import { useOwnSlots, useSharedRoles } from '@/lib/games/shared-plans'
import { useTranslation } from '@/lib/i18n'
import { againstOf, dayAndSide, didJobOf, letterOf, matchWords, type PlayerMatch } from '@/lib/player-matches'
import { usePlayerShirt } from '@/lib/player-shirt'

/* TRAK-1094 (Imad, 30 Dec): a match, opened over Matches. The day and the score in one quiet line, since the player has
   just seen them in the list. Then the orange card, what they did: their shirt where they started, or the arrow of a
   player who came on, with a ball for a goal and a boot for an assist. Then the Coach's Evaluation: the note, and what was
   asked with how it went. A match they didn't play is a dashed box, then the next match. The welcome's preview shows an
   invented match in the same parts (EvaluationScene). */

/** The day and home or away, then the score. */
export function DayAndScore({ match }: { match: PlayerMatch }) {
  return <p className="m-0 flex items-center justify-between gap-3 text-body text-ink-2">
    {dayAndSide(match)}
    <span className="flex flex-none items-center gap-2">
      <span className="font-kit kit-row leading-none text-ink">{match.our_score}–{match.their_score}</span>
      <ResultMark letter={letterOf(match)} />
    </span>
  </p>
}

/** Where the player started: the line-up as dots, attacking to the right, and their own shirt. Its colours are the
 *  drawn pitch's in every look; the shirt is the player's colour. */
function Where({ formation, slot, shirt }: { formation: string; slot: number; shirt?: number | null }) {
  // A slot is in % of the pitch: x across it, y from our goal to theirs.
  const places = slotsOf(formation).map(at => ({ slot: at.slot, x: 14 + at.y * 2.72, y: 8 + at.x * 1.78 }))
  const own = places.find(at => at.slot === slot)
  if (!own) return null
  return <svg data-pitch="" viewBox="0 0 300 194" className="block w-full rounded-xl bg-pitch">
    {[0, 75, 150, 225].map(x => <rect key={x} x={x} width={37.5} height={194} fill={PITCH.area} />)}
    <g fill="none" stroke={PITCH.faint} strokeWidth={1.5}>
      <rect x={6} y={6} width={288} height={182} rx={2} /><path d="M150 6v182M6 52h42v90H6M294 52h-42v90h42" /><circle cx={150} cy={97} r={26} />
    </g>
    {places.filter(at => at !== own).map(at => <circle key={at.slot} data-mate="" cx={at.x} cy={at.y} r={6.5} fill={PITCH.faint} />)}
    <g transform={`translate(${own.x - 24} ${own.y - 24})`}>
      <path d="M17 4 6 8.5 1.5 20l8.5 3v20.5h28V23l8.5-3L42 8.5 31 4c-1.4 3-3.8 4.6-7 4.6S18.4 7 17 4Z" strokeLinejoin="round" strokeWidth={2} className="fill-you stroke-you" />
      {shirt != null && <text x={24} y={34} textAnchor="middle" className="fill-on-you font-kit kit-row">{shirt}</text>}
    </g>
  </svg>
}

/** How many, a mark for each, and the word. Nothing for none. */
function Count({ of, word, mark }: { of: number; word: string; mark: ReactNode }) {
  if (!of) return null
  return <span className="grid justify-items-start gap-1">
    <span className="flex items-center gap-2.5">
      <span className="font-kit kit-card leading-none">{of}</span>
      <span className="flex min-w-0 flex-wrap gap-1.5">{Array.from({ length: of }, (_, i) => <span key={i}>{mark}</span>)}</span>
    </span>
    <span className="text-body font-medium lowercase">{word}</span>
  </span>
}

/** The orange card, what the player did. `place`: where they started, once the line-up is shared with players. One
 *  picture to a screen reader, said in words. The pitch is beside the words where the card is wide enough. */
export function WhatYouDid({ match, place, shirt }: { match: PlayerMatch; place?: { formation: string; slot: number }; shirt?: number | null }) {
  const { t } = useTranslation()
  const { started, goals, assists } = match
  const scored = [goals > 0 && t('common:goalsCount', { count: goals }), assists > 0 && t('common:assistsCount', { count: assists })].filter(Boolean).join(', ')
  const pitch = started && place
  return <div className="[container-type:inline-size]">
    <div role="img" data-you="" aria-label={[t(started ? 'common:youStarted' : 'common:youCameOn'), scored].filter(Boolean).join('. ')}
      className={`grid items-center gap-5 rounded-2xl bg-you p-5 text-on-you laptop:p-6 ${pitch ? '[@container_(min-width:480px)]:grid-cols-[1.35fr_1fr] [@container_(min-width:480px)]:gap-7' : ''}`}>
      {pitch && <Where {...place} shirt={shirt} />}
      <div className={`flex flex-wrap items-center gap-x-8 gap-y-4 ${pitch ? '' : 'justify-between'}`}>
        <span className={`flex items-center gap-3 font-kit kit-card uppercase leading-none ${pitch ? 'w-full' : ''}`}>
          {!started && <Mark went="more" size="size-9" />}{t(started ? 'common:lineStarted' : 'common:lineCameOn')}
        </span>
        {scored && <span className="flex flex-wrap gap-x-8 gap-y-4">
          <Count of={goals} word={t('common:goalsLabel', { count: goals })} mark={<Ball />} />
          <Count of={assists} word={t('common:assistsLabel', { count: assists })} mark={<Boot />} />
        </span>}
      </div>
    </div>
  </div>
}

const DONE = 'bg-success text-surface', PART = 'bg-attention text-on-attention'
/** How it went: its word and its mark. */
const WENT = {
  done: ['common:wentDone', Check, DONE],
  more: ['common:wentMore', ArrowUp, DONE],
  partly: ['common:wentPartly', Minus, PART],
  notQuite: ['common:wentNotQuite', Minus, PART],
  notYet: ['common:wentNotYet', null, 'border-2 border-dashed border-ink-3'],
} as const
type Went = keyof typeof WENT
const JOB: Record<DidJob, Went> = { yes: 'done', partly: 'partly', not_yet: 'notYet' }
const ASKED: Record<Against, Went> = { above: 'more', met: 'done', below: 'notQuite' }

function Mark({ went, size = 'size-7' }: { went: Went; size?: string }) {
  const [, Icon, look] = WENT[went]
  return <span aria-hidden="true" className={`grid flex-none place-items-center rounded-full ${size} ${look}`}>{Icon && <Icon className="size-3/5" strokeWidth={3.25} />}</span>
}

/** What the coach asked for, then how it went. No answer from the coach: no result. */
function Verdict({ label, asked, went }: { label: string; asked: string; went: Went | null }) {
  const { t } = useTranslation()
  return <div className="grid gap-1 p-5 laptop:p-6">
    <p className="m-0 text-caption text-ink-2">{label}</p>
    {asked && <p className="m-0 whitespace-pre-line break-words text-heading font-medium leading-snug text-ink">{asked}</p>}
    {went && <p className="m-0 mt-1.5 flex items-center gap-2.5 text-body font-semibold text-ink"><Mark went={went} />{t(WENT[went][0])}</p>}
  </div>
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')

/** Coach's Evaluation, with a lock: the coach's note, then the job and what was asked, each with how it went. Nothing when
 *  the coach wrote none of them. */
export function CoachsEvaluation({ match, asked }: { match: PlayerMatch; asked: string }) {
  const { t } = useTranslation()
  const job = shownJob(match.job?.trim() ?? '')
  const did = didJobOf(match), against = againstOf(match)
  const note = match.note?.trim() ?? ''
  const coach = match.coach_name?.trim() ?? ''
  if (!job && !against && !note) return null
  return <section aria-labelledby="coach-evaluation" className="grid gap-3">
    <h2 id="coach-evaluation" className={`m-0 flex items-center gap-2 ${SECTION_LABEL}`}>
      {t('common:coachsEvaluation')}
      <Lock size={14} role="img" aria-label={t('coachMatches:onlyYouSee')} className="text-ink-3" />
    </h2>
    <div className="grid gap-4">
      {note && <blockquote className="m-0 flex items-start gap-4 rounded-2xl bg-brand p-5 text-on-brand laptop:p-6">
        {coach && <span aria-hidden="true" className="grid size-11 flex-none place-items-center rounded-full bg-on-brand text-body font-semibold text-brand">{initials(coach)}</span>}
        <div className="grid min-w-0 gap-2">
          <p className="m-0 whitespace-pre-line break-words text-heading font-medium leading-snug">{note}</p>
          <footer className="text-caption">{coach ? t('common:coachNamed', { name: coach }) : t('common:yourCoach')}</footer>
        </div>
      </blockquote>}
      {(job || against) && <div className={`${CARD_EDGE} divide-y divide-line`}>
        {job && <Verdict label={t('common:yourJob')} asked={job} went={did && JOB[did]} />}
        {against && <Verdict label={t('common:whatWeAsked')} asked={asked.replace(/\.$/, '')} went={ASKED[against]} />}
      </div>}
    </div>
  </section>
}

/** A match's pop-up. `matches`: all of the player's, for the next match's "Last time". */
export function MatchDetailLook({ match, me, matches }: { match: PlayerMatch; me: string; matches?: PlayerMatch[] }) {
  // Opened here, so no longer New in the list, For you or the bell.
  useMarkOpened(me, 'review', match.event_id, match.played)
  const role = useSharedRoles(me).data?.get(match.event_id)
  const place = useOwnSlots(me).data?.get(match.event_id)
  const shirt = usePlayerShirt(me).data?.shirt
  // What was asked is the review's (expectation and context), which the match list doesn't carry.
  const review = useQuery({
    queryKey: ['game-review', me, me, match.event_id, true],
    queryFn: ({ signal }) => fetchReview(me, match.event_id, true, signal),
    enabled: match.played,
    networkMode: 'always',
  }).data

  return <div className="grid gap-6 pb-6">
    <div className="grid gap-4">
      <DayAndScore match={match} />
      {match.played ? <WhatYouDid match={match} place={place} shirt={shirt} />
        : <p className="m-0 rounded-2xl border-2 border-dashed border-line-strong p-5 text-center text-heading font-medium text-ink-2">{matchWords(match, role)}</p>}
    </div>
    {match.played ? <CoachsEvaluation match={match} asked={review ? whatWeAsked(review.expectation, review.context, review.contextCustom) : ''} />
      : <NextMatch me={me} matches={matches} />}
  </div>
}
