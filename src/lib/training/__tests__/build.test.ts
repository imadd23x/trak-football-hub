import { describe, expect, it } from 'vitest'
import { SLOTS, clubChoice, fill, fitsFour, inSession, libraryChoice, nextEmpty, plannedMinutes, slotOf, toSlots, withMinutes, type Slots } from '../build'
import { libraryDrill } from '../library'
import type { ClubDrill } from '../club'
import type { Part } from '../parts'
import type { PartType } from '../shelf'

/* TRAK-929 (Coach reimagined Drills 1/3): the Drills tab's builder holds four parts, Get ready → Technical → Skill →
   Game related. A plan made in the planner that doesn't fit them is never squeezed in: it opens in the planner. */

const part = (type: PartType, minutes = 15): Part => ({ key: `k-${type}-${minutes}`, type, name: type, minutes,
  drill: { ...libraryChoice(libraryDrill('lib-keep-the-ball')!, 15).drill } })

describe('fitsFour', () => {
  it('fits no plan, and one to four parts with at most one of each kind, in order', () => {
    expect(fitsFour([])).toBe(true)
    expect(fitsFour([part('rondo')])).toBe(true)
    expect(fitsFour([part('warmup'), part('passing'), part('rondo'), part('functional')])).toBe(true)
    expect(fitsFour([part('warmup'), part('passing'), part('rondo'), part('game')])).toBe(true)
    expect(fitsFour([part('passing'), part('game')])).toBe(true)
  })
  it('sends six parts, two of one kind, or a part outside the four to the planner', () => {
    expect(fitsFour(['warmup', 'passing', 'rondo', 'functional', 'game', 'cooldown'].map(t => part(t as PartType)))).toBe(false)
    // Trak's standard five has two Game related parts.
    expect(fitsFour(['warmup', 'passing', 'rondo', 'functional', 'game'].map(t => part(t as PartType)))).toBe(false)
    expect(fitsFour([part('rondo'), part('rondo')])).toBe(false)
    expect(fitsFour([part('functional'), part('game')])).toBe(false)
    expect(fitsFour([part('warmup'), part('own')])).toBe(false)
    expect(fitsFour([part('setpieces')])).toBe(false)
    expect(fitsFour([part('cooldown')])).toBe(false)
    expect(fitsFour([part('finishing')])).toBe(false)
    // Out of the builder's order: saving it here would move the planner's parts.
    expect(fitsFour([part('rondo'), part('passing')])).toBe(false)
  })
})

describe('the four parts', () => {
  const empty: Slots = SLOTS.map(() => null)
  const rondo = libraryDrill('lib-keep-the-ball')!

  it('places a plan that fits in its kinds; a part with no drill is empty', () => {
    const slots = toSlots([part('passing', 25), { ...part('game'), drill: null }])
    expect(slots.map(s => s?.minutes ?? null)).toEqual([null, 25, null, null])
    expect(slotOf('functional')).toBe(3)
    expect(slotOf('own')).toBe(-1)
  })

  it('adds a Library drill at the part\'s starting minutes, then moves on to the next empty part', () => {
    const slots = fill(empty, 2, libraryChoice(rondo, 15))
    expect(slots[2]).toMatchObject({ type: 'rondo', name: 'Rondo', minutes: 20, drill: { trak_drill: 'lib-keep-the-ball' } })
    expect(nextEmpty(slots, 2)).toBe(3)
    expect(nextEmpty(fill(slots, 3, libraryChoice(libraryDrill('lib-just-play')!, 15)), 3)).toBe(0)
    expect(plannedMinutes(slots)).toBe(20)
    expect(inSession(slots, libraryChoice(rondo, 15).drill)).toBe(true)
  })

  it('swaps a drill in keeping the part\'s minutes and a name the coach gave it; a club drill brings its own minutes', () => {
    const named = fill(empty, 2, libraryChoice(rondo, 15)).map((p, i) => i === 2 && p ? { ...p, name: 'Our rondo', minutes: 30 } : p)
    const other = libraryDrill('lib-four-corners')!
    const swapped = fill(named, 2, libraryChoice(other, 15))
    expect(swapped[2]).toMatchObject({ key: named[2]!.key, name: 'Our rondo', minutes: 30, drill: { trak_drill: other.id } })
    const club = { id: 'c-1', name: 'Our press', kind: 'skill', minutes: 18, how: [], watch: [], area: '', players: '', timeLabel: '3×6′' } as unknown as ClubDrill
    expect(fill(named, 2, clubChoice(club))[2]).toMatchObject({ minutes: 18, drill: { source: 'club', club_drill: 'c-1' } })
  })

  it('changes minutes by five, from 5 to 60', () => {
    const slots = fill(empty, 0, libraryChoice(libraryDrill('lib-moving-warm-up')!, 15))
    expect(withMinutes(slots, 0, 5)[0]!.minutes).toBe(20)
    expect(withMinutes(withMinutes(withMinutes(slots, 0, -5), 0, -5), 0, -5)[0]!.minutes).toBe(5)
    expect(withMinutes(slots.map(p => p && { ...p, minutes: 60 }), 0, 5)[0]!.minutes).toBe(60)
  })
})

