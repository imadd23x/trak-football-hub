import { START_LEVEL, partFor, type Kind, type LibraryDrill } from './library'
import { partInfo, type PartType } from './shelf'
import { clubPartType, fromClub, fromLibrary, isSameDrill, newKey, partsFromSaved, type Part, type PlanDrill, type SavedPart } from './parts'
import type { ClubDrill } from './club'

/* TRAK-929 (Coach reimagined Drills 1/3, 19 Dec mockup): the Drills tab builds the next training's session in four
   parts, Get ready → Technical → Skill → Game related, starting at 15 / 20 / 20 / 20 min. Each part is a plan part
   as the planner saves it (its own part type and name), so the training's page and the planner read it as their own. A
   plan that doesn't fit the four is never squeezed into them: it opens in the planner. Kept apart from the screens. */

export const SLOTS = [
  { kind: 'warmup', minutes: 15 }, { kind: 'technical', minutes: 20 }, { kind: 'skill', minutes: 20 }, { kind: 'game', minutes: 20 },
] as const satisfies readonly { kind: Kind; minutes: number }[]

/** The four parts; an empty one is null. */
export type Slots = (Part | null)[]

const SLOT_OF: Partial<Record<PartType, number>> = { warmup: 0, passing: 1, rondo: 2, functional: 3, game: 3 }

/** Which of the four parts a plan part is, or -1: set pieces, finishing, cool-down and the coach's own part aren't. */
export const slotOf = (type: PartType) => SLOT_OF[type] ?? -1

/** Whether a plan fits the four parts: up to four, each one of them, at most one of each, in the builder's order. */
export function fitsFour(parts: readonly Pick<Part, 'type'>[]): boolean {
  if (parts.length > SLOTS.length) return false
  const at = parts.map(p => slotOf(p.type))
  return at.every((slot, i) => slot >= 0 && (i === 0 || slot > at[i - 1]))
}

/** A plan that fits, as the four parts. A part with no drill yet (a planner draft) is empty. */
export function toSlots(parts: readonly Part[]): Slots {
  const slots: Slots = SLOTS.map(() => null)
  for (const p of parts) if (p.drill) slots[slotOf(p.type)] = p
  return slots
}

export const filled = (slots: Slots) => slots.filter((p): p is Part => !!p)
export const plannedMinutes = (slots: Slots) => filled(slots).reduce((sum, p) => sum + p.minutes, 0)

/** A drill as the part it makes: its own part type (as Add to training's, TRAK-391) and the plan's copy of it. */
export type Choice = { type: PartType; drill: PlanDrill }
export const libraryChoice = (drill: LibraryDrill, players: number): Choice => ({ type: partFor(drill), drill: fromLibrary(drill, players, START_LEVEL) })
export const clubChoice = (drill: ClubDrill): Choice => ({ type: clubPartType(drill), drill: fromClub(drill) })

/** Part `i` with a drill in it. Added, it starts at the part's minutes; swapped in, it keeps the part's minutes, and a
 *  name the coach gave the part. A club drill brings its own minutes, as in the planner (TRAK-641). */
export function fill(slots: Slots, i: number, { type, drill }: Choice): Slots {
  const was = slots[i]
  const name = !was || was.name === partInfo(was.type).name ? partInfo(type).name : was.name
  const minutes = drill.source === 'club' && drill.minutes ? drill.minutes : was?.minutes ?? SLOTS[i].minutes
  return slots.map((p, j) => j === i ? { key: was?.key ?? newKey(), type, name, minutes, drill } : p)
}

/** Where the builder goes after filling part `i`: the next empty part after it, else the first empty one, else stays. */
export function nextEmpty(slots: Slots, i: number): number {
  const after = slots.findIndex((p, j) => j > i && !p)
  if (after >= 0) return after
  const first = slots.findIndex(p => !p)
  return first >= 0 ? first : i
}

/** Whether the drill is already in one of the parts. */
export const inSession = (slots: Slots, drill: PlanDrill) => slots.some(p => !!p && isSameDrill(p.drill, drill))

/** Part `i` five minutes longer or shorter, between 5 and 60 (what a plan part takes). */
export const withMinutes = (slots: Slots, i: number, by: number): Slots =>
  slots.map((p, j) => j === i && p ? { ...p, minutes: Math.min(60, Math.max(5, p.minutes + by)) } : p)

/* TRAK-930 (Coach reimagined Drills 2/3): saved sessions. A saved session keeps what save_training_plan takes (toSave),
   in order, so using one for a training passes it there unchanged. */

/** A saved session's practices as the builder's parts. */
export const sessionParts = (practices: readonly Omit<SavedPart, 'position'>[]): Part[] =>
  partsFromSaved(practices.map((p, i) => ({ ...p, position: i + 1 })))

/** The kind a part's colour comes from (its slot), or null for a part outside the four. */
export const kindOfPart = (part: Pick<Part, 'type'>): Kind | null => SLOTS[slotOf(part.type)]?.kind ?? null

/** The parts with their drill gone left empty: a club drill or one of the coach's own, deleted since the session was
 *  saved (`alive` holds the drill keys still there, lib/training/parts drillKey). An empty part isn't saved, so using the
 *  session never names a drill the database no longer has. Library drills live in the app and are never gone. */
export const withoutGone = (parts: readonly Part[], alive: ReadonlySet<string>): Part[] => parts.map(p => {
  const d = p.drill
  const gone = !!d && ((d.source === 'club' && !!d.club_drill && !alive.has(`club:${d.club_drill}`)) || (!!d.drill_id && !alive.has(`drill:${d.drill_id}`)))
  return gone ? { ...p, drill: null } : p
})
