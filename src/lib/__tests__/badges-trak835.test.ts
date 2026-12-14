/**
 * TRAK-835 (IDP 25/27, index TRAK-810): "New badge" on Home and Next up on My card. A badge is new when it's earned and
 * the player hasn't opened it; the first time badges show, nothing is. Next up: the three with a number to reach that
 * are closest to it. Opened badges are kept on the account's seen marks, the first time kept.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { badgeCounts, freshBadges, markBadgesSeen, nextUp, seenBadges, type ServerCounts } from '@/lib/badges'

const ME = '98350000-0000-4000-8000-000000000001'
const server = (changes: Partial<ServerCounts> = {}): ServerCounts => ({
  about: 0, task1: 0, apps: 0, starts: 0, goals: 0, assists: 0, hat: 0, above: 0, homeaway: 0, tr: 0, fullmonth: 0, ever: 0, met: 0,
  hw: 0, hwweek: 0, hwall: 0, looks: 0, early: 0, picks: 0, always: 0, bday: 0, opener: 0, moved: 0, pos: 0, moct: 0, mnov: 0, mdec: 0,
  met_objectives: [], ...changes,
})
const ids = (badges: { id: string }[]) => badges.map(b => b.id)

afterEach(() => localStorage.clear())

describe('TRAK-835: New badge', () => {
  const counts = badgeCounts(server({ apps: 1, goals: 1 }), [], ME)

  it('nothing is new before anything has been seen', () => {
    expect(freshBadges({}, counts)).toEqual([])
  })

  it('earned and not opened is new; opened is not; not earned never is', () => {
    expect(ids(freshBadges({ kickoff: 1 }, counts))).toEqual(['debut', 'goal1'])
    expect(ids(freshBadges({ kickoff: 1, goal1: 2 }, counts))).toEqual(['debut'])
  })

  it('an opened badge is kept with the first time it was opened, on this player only', () => {
    markBadgesSeen(ME, ['kickoff', 'debut'], 100)
    markBadgesSeen(ME, ['debut', 'goal1'], 200)
    expect(seenBadges(ME)).toEqual({ kickoff: 100, debut: 100, goal1: 200 })
    expect(Object.keys(localStorage)).toEqual([`trak:badges-seen:${ME}`])
    expect(seenBadges('someone-else')).toEqual({})
  })
})

describe('TRAK-835: Next up', () => {
  it('the three with a number to reach closest to it; none earned, none without a number', () => {
    const counts = badgeCounts(server({ apps: 4, starts: 3, goals: 1, tr: 9, moct: 2 }), [], ME)
    expect(ids(nextUp(counts))).toEqual(['train10', 'moct', 'starts5'])
    expect(ids(nextUp(badgeCounts(server({ starts: 5 }), [], ME)))).not.toContain('starts5')
    expect(nextUp(counts).every(b => b.target > 1)).toBe(true)
  })
})
