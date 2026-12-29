/* One loop of the welcome's preview, moment by moment (TRAK-1050; the whole of it since TRAK-1051): before a match, after
   it, the homework, the report, then what the player works on and their season. The order and the times are the mockup's.
   A scene is its own file beside HomeScene; what opens over Home is in Preview's SHEETS. */

export type Sheet = 'plan' | 'evaluation' | 'report'
/** A button on Home that a thumb presses. */
export type Press = Sheet | 'homework'
export type Beat = {
  ms: number
  /** The part of Home on the screen; its top without one. */
  at?: 'coach' | 'working' | 'season'
  /** Home scrolls on until this shows; `tap` presses its button. */
  see?: Press | 'objectives' | 'season'; tap?: boolean
  /** The homework is marked done; the first objective is a step up. */
  did?: boolean; up?: boolean
  /** What is open over Home. It opens at its top; then the part named comes up. */
  sheet?: Sheet; read?: 'you' | 'job' | 'score' | 'evaluation' | 'asked' | 'note' | 'bands' | 'chart'
}

/** Where what a moment reads is in its sheet: brought to the top, or just until it shows. */
export const READ: Record<NonNullable<Beat['read']>, { first?: string; shows?: string }> = {
  you: { first: '[data-you]' }, job: { first: '[aria-labelledby="your-job"]' },
  score: { shows: 'section' }, evaluation: { first: '[aria-labelledby="coach-evaluation"]' }, asked: { shows: '[aria-labelledby="coach-evaluation"] .divide-y > :nth-child(2)' }, note: { first: 'blockquote' },
  bands: { first: '[role="tablist"]' }, chart: { first: '[role="tabpanel"]' },
}

const coach = { at: 'coach' } as const, did = { at: 'coach', did: true } as const, after = { did: true, up: true }

export const BEATS: Beat[] = [
  // Before a match: the Game plan, their own place in it, their job.
  { ms: 1400 }, { ms: 500, see: 'plan' }, { ms: 450, see: 'plan', tap: true },
  { ms: 1200, sheet: 'plan' }, { ms: 2000, sheet: 'plan', read: 'you' }, { ms: 1900, sheet: 'plan', read: 'job' },
  // After one: the Coach's Evaluation.
  { ms: 1100, ...coach }, { ms: 450, ...coach, see: 'evaluation', tap: true },
  { ms: 500, ...coach, sheet: 'evaluation' }, { ms: 700, ...coach, sheet: 'evaluation', read: 'score' },
  { ms: 800, ...coach, sheet: 'evaluation', read: 'evaluation' }, { ms: 600, ...coach, sheet: 'evaluation', read: 'asked' }, { ms: 1500, ...coach, sheet: 'evaluation', read: 'note' },
  // Homework, done.
  { ms: 500, ...coach, see: 'homework', tap: true }, { ms: 1500, ...did, see: 'homework' },
  // The report: the rating bands, then the season so far.
  { ms: 600, ...did, see: 'report', tap: true }, { ms: 1300, ...did, sheet: 'report' }, { ms: 700, ...did, sheet: 'report', read: 'bands' }, { ms: 900, ...did, sheet: 'report', read: 'chart' },
  // An objective goes a step up while it is in view; then the season's numbers.
  { ms: 900, at: 'working', did: true }, { ms: 1700, at: 'working', ...after, see: 'objectives' }, { ms: 1800, at: 'season', ...after, see: 'season' },
]
