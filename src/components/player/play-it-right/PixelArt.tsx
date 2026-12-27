import { useEffect, useRef, useState } from 'react'
import type { Art } from './pixel-art'

/* TRAK-1013 (Play It Right, new look 2/15): Tarek's pixel players and the ball bar. The drawing code (pixel-art.ts)
   loads with the first one a page shows; until then the canvas holds its space, so nothing moves when it arrives. */

/** Draws `art` on the canvas for as long as it is on the page. */
function useArt(art: Art) {
  const ref = useRef<HTMLCanvasElement>(null)
  const key = JSON.stringify(art)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let stop: (() => void) | undefined, gone = false
    void import('./pixel-art').then(({ animate }) => { if (!gone) stop = animate(canvas, JSON.parse(key) as Art) })
    return () => { gone = true; stop?.() }
  }, [key])
  return ref
}

const PIXELS = 'block w-full [image-rendering:pixelated]'

/** A topic's move (by the topic's id), "cheer", or "mini" for the small mascot. It fills the width; give it a height. */
export function PixelArt({ move, label, className }: { move: string; label: string; className: string }) {
  const ref = useArt({ move })
  return <canvas ref={ref} role="img" aria-label={label} className={`${PIXELS} ${className}`} />
}

/** How far they are, as the ball rolling along a strip of pitch to mark `at` of `of`, and into the goal at `of`. `from`:
 *  the mark it rolls from when it first shows. */
export function BallBar({ at, of, from = at, label, text }: { at: number; of: number; from?: number; label: string; text: string }) {
  // Where the ball was, so it rolls from there; kept until `at` changes, so another render doesn't restart the roll.
  const [roll, setRoll] = useState({ at, from })
  if (roll.at !== at) setRoll({ at, from: roll.at })
  const ref = useArt({ bar: { at, of, from: roll.from } })
  return <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={at}
    aria-valuetext={text} className="overflow-hidden rounded-xl">
    <canvas ref={ref} aria-hidden="true" className={`${PIXELS} h-14`} />
  </div>
}
