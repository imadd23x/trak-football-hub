/* TRAK-362 (Season plan 14/18): a published match's result, said one way wherever it shows: Matches home's Previous
   matches (TRAK-320) and Home's Season plan card. */

import { i18n } from '@/lib/i18n'

export type ResultTone = 'success' | 'neutral' | 'danger'
/** TRAK-967 (Mist): a result's pill tone. */
export const RESULT_PILL = { success: 'good', neutral: 'fact', danger: 'risk' } as const

/** "Won 2–1", "Drew 0–0", "Lost 1–3", or "Published" before a score is in. */
export function matchResult(our: number | null, their: number | null): { label: string; tone: ResultTone } {
  if (our == null || their == null) return { label: i18n.t('coachHome:notePublished'), tone: 'neutral' }
  const [said, tone] = our > their ? ['coachMatches:resultWon', 'success'] as const : our === their ? ['coachMatches:resultDrew', 'neutral'] as const : ['coachMatches:resultLost', 'danger'] as const
  return { label: i18n.t(said, { our, their }), tone }
}

/** TRAK-552: the same result as matchResult, with the score and its word apart ("2–1", "Won") for the season plan
 *  card's score block. Before a score is in, no score and "Published". */
export function matchOutcome(our: number | null, their: number | null): { score: string | null; word: string; tone: ResultTone } {
  if (our == null || their == null) return { score: null, word: i18n.t('coachHome:notePublished'), tone: 'neutral' }
  const [said, tone] = our > their ? ['coachMatches:outcomeWon', 'success'] as const : our === their ? ['coachMatches:outcomeDrew', 'neutral'] as const : ['coachMatches:outcomeLost', 'danger'] as const
  return { score: `${our}–${their}`, word: i18n.t(said), tone }
}

/** TRAK-923: a season's matches as "6 won 2 drawn 2 lost". Only matches with both scores count, as matchResult says them. */
export function resultCounts(scores: { ourScore: number | null; theirScore: number | null }[]) {
  const counts = { won: 0, drawn: 0, lost: 0 }
  for (const { ourScore: our, theirScore: their } of scores) if (our != null && their != null) counts[our > their ? 'won' : our === their ? 'drawn' : 'lost']++
  return counts
}
