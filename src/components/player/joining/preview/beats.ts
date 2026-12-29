/* TRAK-1050: one loop of the welcome's preview, moment by moment. A new scene is its own file beside HomeScene and
   PlanScene, and its moments are added here. */

export type Sheet = 'plan'
export type Beat = {
  ms: number
  /** Home scrolls until this button shows; `tap` presses it. */
  see?: Sheet; tap?: boolean
  /** What is open over Home. It opens at its top; then the part named comes up: the player's own place, their job. */
  sheet?: Sheet; read?: 'you' | 'job'
}

export const BEATS: Beat[] = [
  { ms: 1400 }, { ms: 500, see: 'plan' }, { ms: 450, see: 'plan', tap: true },
  { ms: 1200, sheet: 'plan' }, { ms: 2000, sheet: 'plan', read: 'you' }, { ms: 1900, sheet: 'plan', read: 'job' },
]
