import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { useFamilyFeatureState } from '@/components/trak/parked'
import { stepAfter, type FamilyReport } from '@/lib/player-report'
import { reportChapters } from '@/lib/report-chapters'

/** TRAK-1077: the story's chapters and where the reader is, for the phone's story and the wide one alike. The place is
 *  the report page's (`at`), so turning a tablet or leaving focus mode keeps the chapter. The arrow keys turn it. */
export function useChapters(one: FamilyReport, at: number, setAt: Dispatch<SetStateAction<number>>) {
  // TRAK-823: no chapters until the idp switch answers, or the old story shows first (live check, 15 Dec).
  const idp = useFamilyFeatureState('idp')
  const chapters = reportChapters(one, idp)
  const go = (way: 1 | -1) => setAt(now => stepAfter(now, way, chapters.length))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // TRAK-843: the arrows that moved between the rating tiles don't turn the chapter too.
      if (e.defaultPrevented) return
      // TRAK-1110: not under a sheet the reader opened (My reports, the chapter list, the player card).
      if ((e.target as Element | null)?.closest?.('[role="dialog"]:not([data-story-screen])')) return
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [chapters.length]) // eslint-disable-line react-hooks/exhaustive-deps
  // The switch can answer after the story opened, with fewer chapters: stay within them.
  const i = Math.min(at, chapters.length - 1)
  const chapter = chapters[i]
  // TRAK-1081: Replay story's button goes with the last chapter, so focus moves to the story rather than the page.
  const replay = () => {
    setAt(0)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-story-focus]')?.focus({ preventScroll: true }))
  }
  return { idp, chapters, i, chapter, go, replay, last: !!chapter && i === chapters.length - 1 }
}
