import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import type { FROM_LIST } from '@/components/player/DetailOverList'

/** What scrolls a player's page: the frame's own box on an upright tablet (TRAK-1068), the document anywhere else. */
const scroller = () => document.querySelector<HTMLElement>('[data-page-scroll]') ?? document.documentElement

/** Puts the page at `top`, trying again each frame for half a second: a page returned to is drawn a frame or two after
 *  its address, and until then it is too short to go that far. Returns how to stop. */
function goTo(top: number) {
  let left = 30, frame = 0
  const go = () => {
    scroller().scrollTop = top
    if (scroller().scrollTop < top - 1 && left--) frame = requestAnimationFrame(go)
  }
  go()
  return () => cancelAnimationFrame(frame)
}

/**
 * TRAK-1069 (Imad, 29 Dec): a page a player opens starts at its top, not as far down as the page before it was scrolled.
 * - A detail that opens over its list leaves the list where it is, and so does closing it.
 * - Back and Forward return to where the page was. The browser can't: it moves before the page is drawn again, so it stops
 *   at the height of the page being left, and it knows nothing of the box.
 * - A tablet turned while a page is open keeps its place, though the page then scrolls somewhere else.
 * A link to a part of a page (#awards) still lands on it: the page moves there itself, after this.
 */
export function usePageTop(upright: boolean) {
  const { pathname, key, state } = useLocation()
  const navigation = useNavigationType()
  const at = useRef(new Map<string, number>())
  const last = useRef({ pathname, key, upright })
  useLayoutEffect(() => {
    const opened = last.current.pathname !== pathname, turned = last.current.upright !== upright, kept = at.current.get(key)
    const before = last.current.key
    last.current = { pathname, key, upright }
    if (turned || (opened && navigation === 'POP')) return kept === undefined ? undefined : goTo(kept)
    // Over its list, the list's place is this one's too.
    if ((state as typeof FROM_LIST | null)?.overList) at.current.set(before, scroller().scrollTop)
    else if (opened) scroller().scrollTop = 0
    at.current.set(key, scroller().scrollTop)
  }, [pathname, key, upright, navigation, state])
  useEffect(() => {
    const keep = () => at.current.set(last.current.key, scroller().scrollTop)
    // The box's scroll doesn't bubble, so it is caught on its way down.
    document.addEventListener('scroll', keep, { passive: true, capture: true })
    return () => document.removeEventListener('scroll', keep, { capture: true })
  }, [])
}
