import type { CSSProperties } from 'react'
import { CoachsEvaluation, ScoreLook, YouCard } from '@/components/player/MatchesLook'
import { whatWeAsked } from '@/lib/games/reviews'
import { useTranslation } from '@/lib/i18n'
import { matchTitle } from '@/lib/player-matches'
import { samplePlayed } from './sample'
import { SheetTop } from './SheetTop'

/** Smaller than on a real phone, so the longest club name stays whole beside the score; the cards keep a phone's padding
 *  on a laptop for the same reason. */
const SCORE = { '--size-kit-hero': '38px' } as CSSProperties

/** A played match, opened over Home (MatchDetailLook): the score, what the player did in it, and the Coach's Evaluation. */
export function EvaluationScene() {
  const { t } = useTranslation()
  const match = samplePlayed()
  return <div className="grid gap-5 px-4 pb-6 pt-6 [&>section.p-5]:p-5" style={SCORE}>
    <SheetTop title={matchTitle(match)} />
    <ScoreLook match={match} ours={t('reflection:previewAcademy')} />
    <YouCard match={match} />
    <CoachsEvaluation match={match} asked={whatWeAsked('usual', [])} />
  </div>
}
