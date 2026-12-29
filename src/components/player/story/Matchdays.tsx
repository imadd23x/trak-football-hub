import { Matches } from '@/components/coach/squad/PlayerReport'
import { CARD } from '@/components/trak/standard'
import type { ChapterProps } from '@/components/player/story/chapters'

/* TRAK-1076: the Matchdays chapter, hosting the report's match list until TRAK-1079 replaces it. "Did the job?" only
   where the copy holds it. */
export function Matchdays({ one, chapter }: ChapterProps<'matchdays'>) {
  return <section aria-labelledby="story-matchdays" data-story="matchdays" className="grid content-start gap-4">
    <h2 id="story-matchdays" className="m-0 text-title font-medium leading-tight text-ink">{chapter.label}</h2>
    <div className={CARD}><Matches report={one.report} jobs={chapter.jobs !== null} /></div>
  </section>
}
