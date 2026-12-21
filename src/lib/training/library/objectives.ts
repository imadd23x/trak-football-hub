import type { ObjectiveKey } from '@/lib/objective-words'
import type { LibraryDrill } from './drills'

/* TRAK-931 (Coach reimagined Drills 3/3): which of Trak's six ready-made season objectives each Library drill trains,
   written from each drill's why and topics (./drills.ts, locales/en/drills.json). Steve checks it after the pilot, as
   with the Library's wording. A drill missing here trains none of them. No drill trains "Own the set pieces" yet, and
   club drills and a coach's own objectives never match. */

type SeasonKey = Extract<ObjectiveKey, `preset${number}Title`>
const WIN_BACK = 'preset0Title', MIDDLE = 'preset1Title', WIDE = 'preset2Title', COMPACT = 'preset3Title', REACT = 'preset5Title'

export const DRILL_OBJECTIVES: Readonly<Record<string, readonly SeasonKey[]>> = {
  'lib-move-away-come-back': [MIDDLE],
  'lib-y-shape-passing': [MIDDLE],
  'lib-first-touch-and-turn': [MIDDLE],
  'lib-look-and-call': [MIDDLE],
  'lib-pass-between-defenders': [MIDDLE],
  'lib-build-through-midfield': [MIDDLE],
  'lib-long-pass-and-control': [WIDE],
  'lib-four-corners': [WIDE],
  'lib-overlap-and-finish': [WIDE],
  'lib-switch-the-play': [WIDE],
  'lib-go-wide-first': [WIDE],
  'lib-attack-down-the-side': [WIDE],
  'lib-shift-with-the-ball': [COMPACT],
  'lib-step-up-together': [COMPACT],
  'lib-sweep-behind-the-line': [COMPACT],
  'lib-block-the-gates': [COMPACT],
  'lib-protect-the-middle': [COMPACT],
  'lib-push-them-wide': [COMPACT],
  'lib-hold-the-line': [COMPACT],
  'lib-press-as-a-group': [WIN_BACK, COMPACT],
  'lib-win-it-pass-it-out': [WIN_BACK, REACT],
  'lib-throw-and-roll-out': [REACT],
  'lib-defend-each-attack': [REACT],
  'lib-intercept-and-counter': [REACT],
  'lib-win-it-and-go': [REACT],
}

/** Whether the drill trains one of these objectives. */
export const forObjectives = (keys: ReadonlySet<ObjectiveKey>) => (d: Pick<LibraryDrill, 'id'>) =>
  (DRILL_OBJECTIVES[d.id] ?? []).some(k => keys.has(k))
