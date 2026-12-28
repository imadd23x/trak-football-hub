import type { Band } from '@/lib/self-reflection'
import { i18n } from '@/lib/i18n'
import { maySee } from '@/lib/library/curriculum'
import PRACTICES_FILE from '@/lib/library/practices.json'
import PRACTICES_EL from '@/lib/library/practices.el.json'
import type TEXT from '@/locales/en/homework.json'

/* TRAK-825 (IDP 15/27, index TRAK-810): the homework a coach gives on report day for a band rated low (TRAK-824), from
   the v7 mockup. Three drills a player can do at home for Technical, Tactical and Physical; for Attitude, a Play It
   Right part. Like the Library's drills they live here, not in the database: player_homework.drill keeps the id, so an
   id never changes once given (lowercase, digits and dashes, as the database checks). The words are in
   src/locales/<language>/homework.json: a name and three steps.
   TRAK-1004 (Play It Right, new look 13/15, index TRAK-1011): report day offers the topics' practices instead, a band's
   own area's (PRACTICES; the id is the topic's, tec04). Those twelve are no longer offered, but homework already given
   keeps its name and steps until it ends (the last on 17 Jan 2027). */

export type HomeworkId = keyof typeof TEXT

export interface Homework {
  id: HomeworkId
  band: Band
  minutes: number
  /** Attitude's homework: the Play It Right part it opens (a Part's id). */
  part?: string
}

/** Until TRAK-1004: no longer offered. */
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

const BAND_OF = { tec: 'technical', tac: 'tactical', phy: 'physical', att: 'attitude' } as const satisfies Record<string, Band>

/** TRAK-1004: a topic's practice as homework: the topic's id and name, who may see it, its practice's minutes and first step. */
export interface Practice { id: string; band: Band; name: string; minAge: number; keepersOnly?: boolean; minutes: number; step: string }
/** Who homework is for. An age not known counts as the youngest. */
export interface HomeworkPlayer { age: number | null; position: string | null }

/** TRAK-1004: what report day offers, each topic that may go to one player (practices.json, written from the topics by
 *  scripts/practices-data.mjs). In English; `shown` puts one in the language showing (TRAK-1006). */
export const PRACTICES: readonly Practice[] = PRACTICES_FILE.map(({ area, ...p }) => ({ ...p, band: BAND_OF[area as keyof typeof BAND_OF] }))

const PRACTICE_WORDS: Partial<Record<string, Record<string, { name: string; step: string } | undefined>>> = { el: PRACTICES_EL }
const shown = (p: Practice): Practice => ({ ...p, ...PRACTICE_WORDS[i18n.language]?.[p.id] })

/** A band's practices for this player: the homework opens its topic, so only one they may see (not above their age,
 *  Goalkeeper hands and feet to a goalkeeper). */
export const homeworkFor = (band: Band, player: HomeworkPlayer) => PRACTICES.filter(p => p.band === band && maySee(p, player)).map(shown)
export const homeworkById = (id: string | undefined) => HOMEWORK.find(h => h.id === id)
export function practiceById(id: string | null | undefined) {
  const practice = PRACTICES.find(p => p.id === id)
  return practice && shown(practice)
}
/** TRAK-826: a drill's name in the language showing, a practice's topic, or its id for one the app no longer lists. */
export const drillName = (drill: string) => (homeworkById(drill) ? i18n.t(`homework:${drill as HomeworkId}.name`) : practiceById(drill)?.name ?? drill)
/** TRAK-841: a homework's name: the coach's own, or the set drill's. */
export const homeworkName = (h: { drill?: string | null; title?: string | null }) => h.title ?? drillName(h.drill ?? '')

/* TRAK-826: how much of a given homework is done, as player_report() counts it. Its week runs from the report day it
   was given on (week 0 is the first seven days), in the academy's days; it ends on the next report day. */
const DAY = 86_400_000
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)
type Given = { per_week: number; starts_on: string; ends_on: string }
/** "done 3 of 12": the weekly number times its weeks. */
export const homeworkTotal = (h: Given) => h.per_week * Math.ceil(daysBetween(h.starts_on, h.ends_on) / 7)
/** The homework's week on `today`. */
export const homeworkWeek = (h: Given, today: string) => Math.floor(daysBetween(h.starts_on, today) / 7)
/** TRAK-827: how many times it was done in `today`'s week, from the week of each Done. */
export const doneThisWeek = (h: Given & { weeks: number[] }, today: string) => h.weeks.filter(w => w === homeworkWeek(h, today)).length
/** TRAK-827: running on `today`, from the report day it was given on until the next. */
export const homeworkRuns = (h: Given, today: string) => h.starts_on <= today && today < h.ends_on
