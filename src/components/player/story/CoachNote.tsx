import { Coach } from '@/components/player/story/steps'
import type { ChapterProps } from '@/components/player/story/chapters'

/* TRAK-1076: the Coach's note chapter, hosting the story's current step until TRAK-1081 replaces it. */
export function CoachNote({ one }: ChapterProps) {
  return <Coach one={one} />
}
