import type { Band } from '@/lib/self-reflection'
import type TEXT from '@/locales/en/homework.json'

/* TRAK-825 (IDP 15/27, index TRAK-810): the homework a coach gives on report day for a band rated low (TRAK-824), from
   the v7 mockup. Three drills a player can do at home for Technical, Tactical and Physical; for Attitude, a Play It
   Right part. Like the Library's drills they live here, not in the database: player_homework.drill keeps the id, so an
   id never changes once given (lowercase, digits and dashes, as the database checks). The words are in
   src/locales/<language>/homework.json: a name and three steps. */

export type HomeworkId = keyof typeof TEXT

export interface Homework {
  id: HomeworkId
  band: Band
  minutes: number
  /** Attitude's homework: the Play It Right part it opens (a Part's id). */
  part?: string
}

export const HOMEWORK: readonly Homework[] = [
  { id: 'wall-passes', band: 'technical', minutes: 10 },
  { id: 'sole-roll-turns', band: 'technical', minutes: 8 },
  { id: 'keepy-ups', band: 'technical', minutes: 10 },
  { id: 'spot-the-six', band: 'tactical', minutes: 15 },
  { id: 'spot-runs-in-behind', band: 'tactical', minutes: 15 },
  { id: 'look-before', band: 'tactical', minutes: 10 },
  { id: 'hop-and-stick', band: 'physical', minutes: 8 },
  { id: 'quick-feet', band: 'physical', minutes: 10 },
  { id: 'skipping', band: 'physical', minutes: 6 },
  { id: 'pir-match', band: 'attitude', minutes: 10, part: 'match' },
  { id: 'pir-train', band: 'attitude', minutes: 10, part: 'train' },
  { id: 'pir-sport', band: 'attitude', minutes: 10, part: 'sport' },
]

export const homeworkFor = (band: Band) => HOMEWORK.filter(h => h.band === band)
export const homeworkById = (id: string | undefined) => HOMEWORK.find(h => h.id === id)
