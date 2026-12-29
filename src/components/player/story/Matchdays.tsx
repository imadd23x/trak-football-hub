import { Matches } from '@/components/coach/squad/PlayerReport'
import { CARD } from '@/components/trak/standard'
import { StepHeading } from '@/components/player/story/steps'
import type { ChapterProps } from '@/components/player/story/chapters'

/* TRAK-1076: the Matchdays chapter, hosting the report's match list until TRAK-1079 replaces it. "Did the job?" only
   where the copy holds it. */
export function Matchdays({ one, chapter, headed }: ChapterProps<'matchdays'>) {
  return <section aria-labelledby={headed ? 'story-lead' : 'story-matchdays'} data-story="matchdays" className="grid content-start gap-4">
    {!headed && <StepHeading><span id="story-matchdays">{chapter.label}</span></StepHeading>}
    <div className={CARD}><Matches report={one.report} jobs={chapter.jobs !== null} /></div>
  </section>
}
