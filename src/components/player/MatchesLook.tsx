import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Shirt } from 'lucide-react'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { CARD } from '@/components/trak/standard'
import { dayAndSide, letterOf, type Letter, type PlayerMatch } from '@/lib/player-matches'
import { useTranslation } from '@/lib/i18n'

/* TRAK-737: Home's top after a match, where the score is the news: the score with both teams, then the "you" card.
   Matches is MatchList, and what a match opens there is MatchOpened (TRAK-1094). */

const LETTER_WORD = { W: 'coachMatches:outcomeWon', D: 'coachMatches:outcomeDrew', L: 'coachMatches:outcomeLost' } as const
/** TRAK-967 (Mist): a result's pill. */
const LETTER_TONE = { W: 'good', D: 'fact', L: 'risk' } as const

/** A result's word: "Won" (TRAK-960: no coloured dot beside it; the word says it). */
function ResultWord({ letter }: { letter: Letter }) {
  const { t } = useTranslation()
  return <span className="inline-flex items-center">{t(LETTER_WORD[letter])}</span>
}

/** The score with both teams (yours first), the result, the day and home or away. */
export function ScoreTop({ match }: { match: PlayerMatch }) {
  const { t } = useTranslation()
  const ours = useFamilyAcademy('player')?.name?.trim() || t('common:yourTeam')
  const theirs = match.opponent ?? match.title
  return <section aria-label={t('common:matchScore')} className={`${CARD} grid justify-items-center gap-3 text-center`}>
    <StatusPill tone={LETTER_TONE[letterOf(match)]}><ResultWord letter={letterOf(match)} /></StatusPill>
    <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
      <span className="break-words text-body font-medium text-ink">{ours}</span>
      <span className="whitespace-nowrap font-kit kit-hero leading-[0.85] text-ink">{match.our_score}–{match.their_score}</span>
      <span className="break-words text-body font-medium text-ink">{theirs}</span>
    </div>
    <p className="m-0 text-caption text-ink-3">{dayAndSide(match)}</p>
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
