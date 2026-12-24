import { useState } from 'react'
import type { RoundOf, Topic } from '@/lib/library/curriculum'

/* What every kind of round shares, beside its parts (parts.tsx). */

export const ROUND_TITLE = 'm-0 font-kit text-[44px] leading-none text-balance text-ink focus:outline-none'
export const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
export const BODY = 'm-0 text-[15px] leading-snug text-ink-2'

/** An answer's box; in Answer back it is a chat message. */
export const answerShape = (chat = false) => `grid min-h-12 gap-1 border bg-surface px-4 py-3 text-left text-[15px] leading-snug text-ink
  ${chat ? 'max-w-[90%] rounded-2xl rounded-br' : 'w-full rounded-2xl'}`

export interface RoundProps<R> { round: R; topic: Topic; tacticalNote: string; onFinish: () => void; onNext: () => void }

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
