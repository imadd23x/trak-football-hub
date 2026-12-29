import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ChevronRight, Lock, Shirt } from 'lucide-react'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { CARD, CARD_EDGE } from '@/components/trak/standard'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { useMarkOpened } from '@/lib/games/news'
import { againstWords, didJobWords, fetchReview, whatWeAsked } from '@/lib/games/reviews'
import { useSharedRoles } from '@/lib/games/shared-plans'
import { useMySeason } from '@/lib/my-season'
import { againstOf, didJobOf, letterOf, matchDay, objectivesAt, type Letter, type PlayerMatch } from '@/lib/player-matches'
import { useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'
import { shownJob } from '@/lib/games/job-words'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-730 (Player look 7/15, index TRAK-723): a match's pop-up in the player look, score first. The list it opens over
   is MatchList (TRAK-1091). A played match's pop-up: the score with both teams (yours first, as in the list), the
   result, the day and home or away; the "you" card (started or came on, goals and assists); Coach's Evaluation with a
   lock (the job and how it went, what was asked and how it went, the coach's note); Your objectives as the evaluation by
   then left them, each as its path. A match the player didn't play: the score and "Didn't play" only. One column at
   every size (TRAK-752). Left out: awards and minutes (L8). Reads: TRAK-702's match list, the shared roles and the
   season plan, all read elsewhere already; the pop-up adds the match's own review for what was asked. */

const LETTER_WORD = { W: 'coachMatches:outcomeWon', D: 'coachMatches:outcomeDrew', L: 'coachMatches:outcomeLost' } as const
/** TRAK-967 (Mist): a result's pill. */
const LETTER_TONE = { W: 'good', D: 'fact', L: 'risk' } as const

/** A result's word: "Won" (TRAK-960: no coloured dot beside it; the word says it). */
function ResultWord({ letter }: { letter: Letter }) {
  const { t } = useTranslation()
  return <span className="inline-flex items-center">{t(LETTER_WORD[letter])}</span>
}

/** One answered line of the evaluation: the question's text, then how it went (TRAK-960: no dot). */
function Verdict({ label, text, value, words }: { label: string; text: string; value: string | null; words: string | null }) {
  return <div className="grid gap-1.5 px-5 py-4">
    <p className="m-0 text-meta text-ink-3">{label}</p>
    {text && <p className="m-0 whitespace-pre-line break-words text-body text-ink">{text}</p>}
    {value && words && <p className="m-0 text-body font-medium text-ink">{words}</p>}
  </div>
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('')

/** The score with both teams (yours first), the result, the day and home or away. TRAK-737: Home's top after a match. */
export function ScoreTop({ match }: { match: PlayerMatch }) {
  const { t } = useTranslation()
  const academy = useFamilyAcademy('player')
  return <ScoreLook match={match} ours={academy?.name?.trim() || t('common:yourTeam')} />
}

/** The score as it is drawn, from what it is given: the welcome's preview shows an invented match in it (TRAK-1051). */
export function ScoreLook({ match, ours }: { match: PlayerMatch; ours: string }) {
  const { t } = useTranslation()
  const theirs = match.opponent ?? match.title
  const side = match.home_away === 'home' || match.home_away === 'away' ? t(`coachSchedule:${match.home_away}`).toLocaleLowerCase() : null
  return <section aria-label={t('common:matchScore')} className={`${CARD} grid justify-items-center gap-3 text-center`}>
    <StatusPill tone={LETTER_TONE[letterOf(match)]}><ResultWord letter={letterOf(match)} /></StatusPill>
    <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
      <span className="break-words text-body font-medium text-ink">{ours}</span>
      <span className="whitespace-nowrap font-kit kit-hero leading-[0.85] text-ink">{match.our_score}–{match.their_score}</span>
      <span className="break-words text-body font-medium text-ink">{theirs}</span>
    </div>
    <p className="m-0 text-caption text-ink-3">{[matchDay(match, 'EEE d MMM'), side].filter(Boolean).join(', ')}</p>
  </section>
}

/** The orange "you" card of a match the player played: started or came on, goals and assists. */
export function YouCard({ match }: { match: PlayerMatch }) {
  const { t } = useTranslation()
  return <section aria-label={t(match.started ? 'common:youStarted' : 'common:youCameOn')} className="grid gap-4 rounded-2xl bg-you p-5 text-on-you laptop:p-6">
    <p className="m-0 flex items-center justify-between gap-2 text-body font-medium">
      {t(match.started ? 'common:youStarted' : 'common:youCameOn')}<Shirt size={18} aria-hidden="true" />
    </p>
    <dl className="m-0 grid grid-cols-2 gap-3">
      {([['goalsLabel', match.goals], ['assistsLabel', match.assists]] as const).map(([key, count]) => <div key={key} className="flex flex-col-reverse items-center text-center">
        <dt className="text-caption">{t(`common:${key}`, { count })}</dt>
        <dd className="m-0 font-kit kit-card leading-none">{count}</dd>
      </div>)}
    </dl>
  </section>
}

/** Coach's Evaluation, with a lock: the job and how it went, what was asked and how it went, and the coach's note. Nothing
 *  when the coach wrote none of them. */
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
    <div className={`${CARD_EDGE} divide-y divide-line`}>
      {job && <Verdict label={t('common:yourJob')} text={job} value={did} words={did ? didJobWords()[did] : null} />}
      {against && <Verdict label={t('common:whatWeAsked')} text={asked} value={against} words={againstWords()[against]} />}
      {note && <div className="flex items-start gap-3 px-5 py-4">
        {coach && <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-raised text-note font-medium text-ink-2">{initials(coach)}</span>}
        <blockquote className="m-0 grid gap-1">
          <footer className="text-meta text-ink-3">{coach ? t('common:coachNamed', { name: coach }) : t('common:yourCoach')}</footer>
          <p className="m-0 whitespace-pre-line break-words text-body text-ink">{note}</p>
        </blockquote>
      </div>}
    </div>
  </section>
}

/** A match's pop-up in the look. */
export function MatchDetailLook({ match, me }: { match: PlayerMatch; me: string }) {
  const { t } = useTranslation()
  // Opened here, so no longer New in the list, For you or the bell.
  useMarkOpened(me, 'review', match.event_id, match.played)
  const roles = useSharedRoles(me)
  const season = useMySeason()
  // What was asked is the review's (expectation and context), which the match list doesn't carry.
  const review = useQuery({
    queryKey: ['game-review', me, me, match.event_id, true],
    queryFn: ({ signal }) => fetchReview(me, match.event_id, true, signal),
    enabled: match.played,
    networkMode: 'always',
  })
  const objectives = match.played ? objectivesAt(season.data?.objectives ?? [], match.event_date ?? match.starts_at.slice(0, 10)) : []
  const asked = review.data ? whatWeAsked(review.data.expectation, review.data.context, review.data.contextCustom) : ''

  return <div className="grid gap-6 pb-6">
    <ScoreTop match={match} />

    {match.played ? <YouCard match={match} /> : <p className="m-0 text-body text-ink-2">
      {t(roles.data?.get(match.event_id) === 'not_selected' ? 'common:notInSquad' : 'common:didntPlay')}
    </p>}

    {match.played && <CoachsEvaluation match={match} asked={asked} />}

    {objectives.length > 0 && <section aria-labelledby="match-objectives" className="grid gap-3">
      <h2 id="match-objectives" className={`m-0 ${SECTION_LABEL}`}>{t('common:yourObjectives')}</h2>
      <ul className={`m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`}>
        {objectives.map(o => <li key={o.id}>
          <Link to={`/player/development/objectives/${encodeURIComponent(o.id)}`}
            className="grid gap-2 px-5 py-4 hover:bg-raised focus-visible:bg-raised">
            <span className="flex items-center justify-between gap-3 text-body font-medium text-ink">
              {shownObjective(o.title)}<ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
            </span>
            <ObjectivePath label={shownObjective(o.title)} now={o.now} before={o.before} />
          </Link>
        </li>)}
      </ul>
    </section>}
  </div>
}

