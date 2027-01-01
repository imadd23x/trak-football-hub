import { CoachsEvaluation, DayAndScore, WhatYouDid } from '@/components/player/MatchOpened'
import { whatWeAsked } from '@/lib/games/reviews'
import { matchTitle } from '@/lib/player-matches'
import { OWN, samplePlayed, SHIRT } from './sample'
import { SheetTop } from './SheetTop'

/** A played match, opened over Home (MatchDetailLook): the score, what the player did in it, and the Coach's Evaluation.
 *  The cards keep a phone's padding on a laptop. */
export function EvaluationScene() {
  const match = samplePlayed()
  return <div className="grid gap-5 px-4 pb-6 pt-6 [&_.p-5]:p-5">
    <SheetTop title={matchTitle(match)} />
    <div className="grid gap-4">
      <DayAndScore match={match} />
      <WhatYouDid match={match} place={OWN} shirt={SHIRT} />
    </div>
    <CoachsEvaluation match={match} asked={whatWeAsked('usual', [])} />
  </div>
}
