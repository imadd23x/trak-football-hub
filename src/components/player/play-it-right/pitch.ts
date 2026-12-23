import type { RoundOf, Spot } from '@/lib/library/curriculum'

/* TRAK-1000: where things go on Find the spot's pitch, which is 100 wide and 80 high. */

export type Pitch = RoundOf<'pitch'>['pitch']
export const WIDE = 100
export const HIGH = 80
/** A place's ring. */
export const RING = 6.4
/** A place's number, and the room it keeps from a player and from the ball. */
export const NUMBER = 2.9
const CLEAR = 5.4, CLEAR_BALL = 4.3, CLEAR_NUMBER = 6, EDGE = 3

const apart = (a: Spot, b: Spot) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Each place's number: in the middle of its ring, or on the ring's edge where the middle would cover someone. */
export function numberPlaces(pitch: Pitch): Spot[] {
  const people = [...pitch.opponents, ...pitch.mates, pitch.me]
  const placed: Spot[] = []
  for (const [x, y] of pitch.spots) {
    const round = [-45, 45, -135, 135, 0, 180, -90, 90].map((degrees): Spot => {
      const angle = degrees * Math.PI / 180
      return [x + Math.cos(angle) * RING, y + Math.sin(angle) * RING]
    })
    /** How much room is left over in the tightest direction; below 0 it covers something. */
    const room = (at: Spot) => Math.min(...people.map(p => apart(at, p) - CLEAR), apart(at, pitch.ball) - CLEAR_BALL,
      ...placed.map(n => apart(at, n) - CLEAR_NUMBER), at[0] - EDGE, WIDE - EDGE - at[0], at[1] - EDGE, HIGH - EDGE - at[1])
    const all: Spot[] = [[x, y], ...round]
    placed.push(all.find(at => room(at) >= 0) ?? all.reduce((a, b) => room(b) > room(a) ? b : a))
  }
  return placed
}

/** The run or the pass to a place: it stops outside the ring, so its arrow never covers the number. None when they stay. */
export function runTo(from: Spot, spot: Spot): [Spot, Spot] | undefined {
  const far = apart(from, spot), stop = RING + 1.2
  if (far <= stop) return undefined
  const part = (far - stop) / far
  return [from, [+(from[0] + (spot[0] - from[0]) * part).toFixed(2), +(from[1] + (spot[1] - from[1]) * part).toFixed(2)]]
}
