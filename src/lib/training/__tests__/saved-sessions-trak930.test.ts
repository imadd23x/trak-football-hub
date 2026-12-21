import { describe, expect, it } from 'vitest'
import { SLOTS, clubChoice, fill, filled, kindOfPart, libraryChoice, sessionParts, toSlots, withoutGone, type Slots } from '../build'
import { libraryDrill } from '../library'
import { toSave, type SavedPart } from '../parts'
import type { ClubDrill } from '../club'

/* TRAK-930 (Coach reimagined Drills 2/3): a saved session keeps what save_training_plan takes. Using one for a training
   leaves empty any part whose drill is gone (a club drill or the coach's own, deleted since), so the save never names a
   drill the database no longer has. */

const club = { id: 'c-1', name: 'Our press', kind: 'skill', minutes: 18, how: [], watch: [], area: '', players: '', timeLabel: '3×6′' } as unknown as ClubDrill
const built = (): Slots => {
  let slots: Slots = SLOTS.map(() => null)
  slots = fill(slots, 0, libraryChoice(libraryDrill('lib-moving-warm-up')!, 14))
  slots = fill(slots, 2, clubChoice(club))
  return fill(slots, 3, libraryChoice(libraryDrill('lib-pass-then-score')!, 14))
}
const stored = () => toSave(filled(built())) as unknown as Omit<SavedPart, 'position'>[]

describe('a saved session', () => {
  it('reads back as the parts it was saved from, in their slots', () => {
    const parts = sessionParts(stored())
    expect(parts.map(p => [p.type, p.minutes, p.drill?.trak_drill ?? p.drill?.club_drill])).toEqual([
      ['warmup', 15, 'lib-moving-warm-up'], ['rondo', 18, 'c-1'], ['game', 20, 'lib-pass-then-score']])
    expect(toSlots(parts).map(p => p?.drill?.name ?? null)).toEqual(['Moving warm-up', null, 'Our press', 'Pass then score'])
    expect(toSave(parts)).toEqual(stored())
  })

  it('colours each part by its slot', () => {
    expect(sessionParts(stored()).map(kindOfPart)).toEqual(['warmup', 'skill', 'game'])
    expect(kindOfPart({ type: 'setpieces' })).toBeNull()
  })
})

describe('withoutGone', () => {
  it('keeps every drill still there, and Library drills always', () => {
    const parts = sessionParts(stored())
    expect(withoutGone(parts, new Set(['club:c-1']))).toEqual(parts)
  })

  it('leaves a deleted club drill or coach drill empty, so the save skips it', () => {
    const own = { ...sessionParts(stored())[0], drill: { ...sessionParts(stored())[0].drill!, source: 'drill' as const, trak_drill: null, drill_id: 'd-9' } }
    const parts = [...sessionParts(stored()), own]
    const kept = withoutGone(parts, new Set())
    expect(kept.map(p => p.drill?.name ?? null)).toEqual(['Moving warm-up', null, 'Pass then score', null])
    const sent = toSave(kept) as unknown as { trak_drill: string | null; club_drill: string | null; drill_id: string | null }[]
    expect(sent.map(p => p.trak_drill)).toEqual(['lib-moving-warm-up', 'lib-pass-then-score'])
    expect(sent.every(p => p.club_drill === null && p.drill_id === null)).toBe(true)
    expect(withoutGone(parts, new Set(['drill:d-9'])).map(p => !!p.drill)).toEqual([true, false, true, true])
  })
})
