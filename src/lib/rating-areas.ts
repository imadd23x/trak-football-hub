import { ageGroupCeiling } from '@/lib/age-group'
import { BANDS, type BandConfig } from '@/lib/types'
import { i18n } from '@/lib/i18n'
import type { Band } from '@/lib/self-reflection'

/* TRAK-813 (IDP 3/27, index TRAK-810): the one list of what a coach rates. With the academy's `idp` switch off, the
   six areas, 0 to 10. With it on, the four rating bands (Technical, Tactical, Physical, Attitude), 0 to 10, and in a
   squad whose age group is U12 or younger the same four in three stages, 0 Exploring, 1 Emerging, 2 Consistent.
   A saved assessment keeps its own shape: six areas leave work_rate and coachability filled, four leave them empty
   (TRAK-812), and `scale` says bands or stages. Stages have no overall band. */

export type AreaKey = 'work_rate' | 'tactical' | 'attitude' | 'technical' | 'physical' | 'coachability'
export type Scale = 'bands' | 'stages'
export type Scheme = { keys: readonly AreaKey[]; scale: Scale }

export const SIX_AREAS: Scheme = { keys: ['work_rate', 'tactical', 'attitude', 'technical', 'physical', 'coachability'], scale: 'bands' }
export const FOUR_BANDS: Scheme = { keys: ['technical', 'tactical', 'physical', 'attitude'], scale: 'bands' }
export const FOUR_STAGES: Scheme = { keys: FOUR_BANDS.keys, scale: 'stages' }

/** Each area's word, in the language showing (TRAK-407 keys). */
export const AREA_WORD = {
  work_rate: 'coachAssess:sliderWorkRate', tactical: 'coachHome:attributeTactical', attitude: 'coachHome:attributeAttitude',
  technical: 'coachHome:attributeTechnical', physical: 'coachHome:attributePhysical', coachability: 'coachAssess:sliderCoachability',
} as const

/** U12 and under: a squad whose age group is U12 or younger. */
export const youngSquad = (ageGroup: string | null | undefined) => { const top = ageGroupCeiling(ageGroup ?? ''); return top != null && top <= 12 }

/** What a coach rates now, in this squad. */
export const schemeFor = (idp: boolean, ageGroup: string | null | undefined): Scheme =>
  !idp ? SIX_AREAS : youngSquad(ageGroup) ? FOUR_STAGES : FOUR_BANDS

/** The shape a saved assessment has: six areas, or the four rating bands in bands or stages. */
export function schemeOf(row: { work_rate?: number | null; scale?: string | null }): Scheme {
  if (row.scale === 'stages') return FOUR_STAGES
  return typeof row.work_rate === 'number' ? SIX_AREAS : FOUR_BANDS
}

/** TRAK-814: the areas a saved row holds, in the order screens show them: six in the cards' order (work rate first, as
 *  ATTRIBUTES), or the four rating bands as the coach rates them. */
export const SIX_SHOWN = ['work_rate', 'technical', 'physical', 'coachability', 'attitude', 'tactical'] as const satisfies readonly AreaKey[]
export const areasOf = (row: { work_rate?: number | null; scale?: string | null }): readonly AreaKey[] =>
  schemeOf(row) === SIX_AREAS ? SIX_SHOWN : FOUR_BANDS.keys
/** The areas a squad shows before its first assessment: six, or with idp the four. */
export const areasFor = (scheme: Scheme): readonly AreaKey[] => (scheme === SIX_AREAS ? SIX_SHOWN : scheme.keys)
/** The overall of a saved row's areas, rounded as coach_rating is; none in stages. */
export function overallOfRow(row: Partial<Record<AreaKey, number | null>> & { scale?: string | null }): number | null {
  if (row.scale === 'stages') return null
  const values = areasOf(row as { work_rate?: number | null }).map(key => row[key]).filter((v): v is number => typeof v === 'number')
  return values.length ? Math.round(values.reduce((sum, v) => sum + v, 0) / values.length * 10) / 10 : null
}

/** Where a new rating starts: 5 on a band slider; a stage starts unset (the coach picks one). */
export const startValue = (scheme: Scheme) => (scheme.scale === 'stages' ? -1 : 5)
export const STAGE_COUNT = 3
export const isStage = (value: number) => Number.isInteger(value) && value >= 0 && value < STAGE_COUNT

/** Stage 0 to 2: its word, its line under the word, and the live band whose colour it takes. */
export const STAGES = [
  { word: 'coachAssess:stage_exploring', hint: 'coachAssess:stage_exploring_hint', band: 'Developing' },
  { word: 'coachAssess:stage_emerging', hint: 'coachAssess:stage_emerging_hint', band: 'Steady' },
  { word: 'coachAssess:stage_consistent', hint: 'coachAssess:stage_consistent_hint', band: 'Good' },
] as const
export const stageColours = (value: number): BandConfig => BANDS.find(b => b.word === STAGES[value]?.band) ?? BANDS[BANDS.length - 1]

/** The columns a save sends: the areas the scheme rates, the others empty, and the scale. The card columns
 *  (consistency, impact, workrate, technique, spirit) come from six areas only; four leave them empty. */
export function ratingColumns(scheme: Scheme, values: Record<AreaKey, number>) {
  if (scheme === SIX_AREAS) return Object.fromEntries(SIX_AREAS.keys.map(k => [k, values[k]])) as Record<AreaKey, number>
  return {
    ...Object.fromEntries(scheme.keys.map(k => [k, values[k]])), work_rate: null, coachability: null, scale: scheme.scale,
    consistency: null, impact: null, workrate: null, technique: null, spirit: null,
  }
}

/** TRAK-826: the rating bands low enough for homework: Developing or Difficult (4 or under), or Exploring in stages.
 *  None with six areas (idp off). */
export const lowBands = (values: Record<AreaKey, number>, scheme: Scheme) => scheme === SIX_AREAS ? []
  : scheme.keys.filter(key => scheme.scale === 'stages' ? values[key] === 0 : values[key] <= 4) as Band[]

/** TRAK-957: each area's word and its score, or its stage word (blank while a stage isn't picked yet), in the
 *  scheme's order. The Review step shows one row each: the word on the left, the score on the right. */
export function areaRows(values: Record<AreaKey, number>, scheme: Scheme): { key: AreaKey; word: string; shown: string }[] {
  return scheme.keys.map(key => ({
    key, word: i18n.t(AREA_WORD[key]),
    shown: scheme.scale === 'stages' ? (isStage(values[key]) ? i18n.t(STAGES[values[key]].word) : '') : String(values[key]),
  }))
}

/** The same areas on one line, "Technical Emerging, Tactical Consistent, …" (the parent alert). */
export const areasLine = (values: Record<AreaKey, number>, scheme: Scheme) =>
  areaRows(values, scheme).map(row => `${row.word} ${row.shown}`.trim()).join(', ')
