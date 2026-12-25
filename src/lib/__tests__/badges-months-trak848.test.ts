/**
 * TRAK-848: the monthly challenges from January to September, on the player's side. The database says which months there
 * are, how far along each is and the day it was earned (my_month_challenges()); a month with two ways to earn it shows
 * both. Without an answer the nine aren't there. Next up only takes the month that's on.
 */
import { describe, expect, it } from 'vitest'
import en from '@/locales/en/badges.json'
import el from '@/locales/el/badges.json'
import { badgeCounts, badgesIn, BADGES, earned, earnedOn, nextUp, stepsOf, type MonthChallenge, type ServerCounts } from '@/lib/badges'

const server = (changes: Partial<ServerCounts> = {}): ServerCounts => ({
  about: 0, task1: 0, apps: 0, starts: 0, goals: 0, assists: 0, hat: 0, above: 0, homeaway: 0, tr: 0, fullmonth: 0, ever: 0, met: 0,
  hw: 0, hwweek: 0, hwall: 0, looks: 0, early: 0, picks: 0, always: 0, bday: 0, opener: 0, moved: 0, pos: 0, moct: 0, mnov: 0, mdec: 0,
  met_objectives: [], ...changes,
})
const month = (changes: Partial<MonthChallenge>): MonthChallenge => ({ month: '2027-02-01', open: false, earned_on: null, routes: [], ...changes })
const months = {
  mjan: month({ month: '2027-01-01', earned_on: '2027-01-28', routes: [{ by: 'trainings', n: 5, of: 6 }] }),
  mfeb: month({ open: true, routes: [{ by: 'matches', n: 1, of: 2 }, { by: 'trainings', n: 3, of: 4 }] }),
  mmar: month({ month: '2027-03-01', routes: [{ by: 'trainings', n: 0, of: 6 }] }),
}
const badge = (id: string) => BADGES.find(b => b.id === id)!
const NINE = ['mjan', 'mfeb', 'mmar', 'mapr', 'mmay', 'mjun', 'mjul', 'maug', 'msep']

describe('TRAK-848: monthly challenges', () => {
  it('the year is whole, after December, with its words in English and Greek', () => {
    expect(BADGES.filter(b => b.set === 'month').map(b => b.id)).toEqual(['moct', 'mnov', 'mdec', ...NINE])
    for (const words of [en, el] as Record<string, string>[]) for (const id of NINE) {
      expect([words[`${id}_name`], words[`${id}_how`]].every(Boolean)).toBe(true)
    }
  })

  it('only the months the database answers for are there', () => {
    expect(badgesIn(badgeCounts(server(), [], 'me'))).toHaveLength(43)
    expect(badgesIn(badgeCounts(server(), [], 'me', months)).slice(43).map(b => b.id)).toEqual(['mjan', 'mfeb', 'mmar'])
  })

  it('earned is what the database kept, not the count now; the pin has its day', () => {
    const counts = badgeCounts(server(), [], 'me', months)
    expect([earned(badge('mjan'), counts), earned(badge('mfeb'), counts), earned(badge('mapr'), counts)]).toEqual([true, false, false])
    expect(earnedOn(badge('mjan'), counts)).toEqual([2027, 1, 28])
  })

  it('both ways to earn a month are there, the closest first; another badge has its one', () => {
    const counts = badgeCounts(server({ starts: 7 }), [], 'me', months)
    expect(stepsOf(badge('mfeb'), counts)).toEqual([{ by: 'trainings', n: 3, of: 4 }, { by: 'matches', n: 1, of: 2 }])
    expect(stepsOf(badge('starts10'), counts)).toEqual([{ n: 7, of: 10 }])
    expect(stepsOf(badge('starts5'), counts)).toEqual([{ n: 5, of: 5 }])
    expect(stepsOf(badge('goal1'), counts)).toEqual([])
  })

  it('Next up takes the month that is on, by its closest way, and no other month', () => {
    const counts = badgeCounts(server({ tr: 9, starts: 1 }), [], 'me', { ...months, mjan: { ...months.mjan, earned_on: null } })
    expect(nextUp(counts).map(b => b.id)).toEqual(['train10', 'mfeb', 'train25'])
  })
})
