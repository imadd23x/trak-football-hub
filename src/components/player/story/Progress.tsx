import { Game, Level, Progress as IdpProgress } from '@/components/player/story/steps'
import type { ChapterProps } from '@/components/player/story/chapters'

/* TRAK-1076: the Progress chapter, hosting the story's current steps until TRAK-1078 replaces it: with idp the
   progress chart, without it the level and the six parts. */
export function Progress({ one, idp }: ChapterProps) {
  return idp ? <IdpProgress one={one} /> : <div className="grid content-start gap-6"><Level one={one} /><Game one={one} /></div>
}
