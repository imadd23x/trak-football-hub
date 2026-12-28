import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import type { RoundOf, Topic } from '@/lib/library/curriculum'

/* What every kind of round shares, beside its parts (parts.tsx). */

/** TRAK-1006: a word wider than the phone (Greek has longer ones) goes on to a new line instead of off the screen. */
export const ROUND_TITLE = 'm-0 font-kit kit-card leading-none text-balance text-ink [overflow-wrap:anywhere] focus:outline-none'
/** The pixel player's box: the art draws its own sky to the edges. */
export const ART = 'h-[190px] rounded-2xl tablet:h-[260px]'
/** Ask for help: nothing of it is ever saved. */
export const NEVER_SAVED = 'att17'
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
export const BODY = 'm-0 text-body leading-snug text-ink-2'

/** An answer's box; in Answer back it is a chat message. */
export const answerShape = (chat = false) => `grid min-h-12 gap-1 border bg-surface px-4 py-3 text-left text-body leading-snug text-ink
  ${chat ? 'max-w-[90%] rounded-2xl rounded-br' : 'w-full rounded-2xl'}`

export interface RoundProps<R> { round: R; topic: Topic; tacticalNote: string; onFinish: () => void; onNext: () => void }

/** A new screen of the lesson: from its top, with the focus on its name. */
export function toTitle() {
  const title = document.getElementById('round-title')
  title?.focus({ preventScroll: true })
  title?.closest('[data-lesson-body]')?.scrollTo?.({ top: 0 })
}

/** What takes the place of the button that was pressed: once `when` (and each time it changes), it has the focus, just
 *  before the round's next button. The lesson scrolls to its end when all of it fits from there; if not, to the player's
 *  own answer in it (`data-mine`). */
export function useShown<T extends HTMLElement>(when: unknown, { focus = true } = {}) {
  const ref = useRef<T>(null)
  const reduced = useReducedMotion()
  useEffect(() => {
    const shown = ref.current, body = shown?.closest('[data-lesson-body]')
    if (!when || !shown || !body) return
    if (focus) shown.focus({ preventScroll: true })
    const behavior = reduced ? 'auto' : 'smooth'
    const above = shown.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop
    if (body.scrollHeight - above <= body.clientHeight) body.scrollTo?.({ top: body.scrollHeight, behavior })
    else (shown.querySelector('[data-mine]') ?? shown).scrollIntoView?.({ block: 'nearest', behavior })
  }, [when, focus, reduced])
  return ref
}

/** The order the answers show in: new on each visit, the same for as long as the round is open. */
export function useShuffled(length: number) {
  const [order] = useState(() => {
    const places = Array.from({ length }, (_, i) => i)
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [places[i], places[j]] = [places[j], places[i]]
    }
    return places
  })
  return order
}

/** The kinds that play: all of them. */
const PLAYABLE = ['call', 'reply', 'clock', 'fill', 'swipe', 'order', 'pitch', 'guess', 'know', 'do'] as const
export type PlayableRound = RoundOf<(typeof PLAYABLE)[number]>
export const playableRounds = (topic: Topic) =>
  topic.rounds.filter((r): r is PlayableRound => (PLAYABLE as readonly string[]).includes(r.type))
