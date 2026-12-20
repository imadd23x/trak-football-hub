import { describe, expect, it } from 'vitest'
import { resultCounts } from '@/lib/games/results'
import { latestProgress, progressGroups, type ProgressRow } from '@/lib/objective-progress'

// TRAK-923 (Coach reimagined 2/6): Home's season plan dropdown counts the season's results and puts the squad's players
// with objectives in four groups. Test people are named after footballers.
describe('TRAK-923: the results count', () => {
  it('counts won, drawn and lost from both scores, and skips a match without them', () => {
    expect(resultCounts([
      { ourScore: 3, theirScore: 0 }, { ourScore: 2, theirScore: 1 }, { ourScore: 2, theirScore: 2 }, { ourScore: 1, theirScore: 3 },
      { ourScore: 0, theirScore: 0 }, { ourScore: null, theirScore: 1 }, { ourScore: 2, theirScore: null },
    ])).toEqual({ won: 2, drawn: 2, lost: 1 })
    expect(resultCounts([])).toEqual({ won: 0, drawn: 0, lost: 0 })
  })
})

describe('TRAK-923: the player objective groups', () => {
  const row = (objectiveId: string, status: ProgressRow['status'], dueOn: string): ProgressRow => ({ objectiveId, status, dueOn })
  const players = ['maldini', 'nesta', 'pirlo', 'totti', 'buffon', 'cannavaro'].map(id => ({ id }))
  const objectives: Record<string, string[]> = {
    maldini: ['m1', 'm2'], nesta: ['n1'], pirlo: ['p1'], totti: ['t1'], buffon: [], cannavaro: ['c1'],
  }
  const latest = latestProgress([
    row('m1', 'on_track', '2026-11-29'), row('m2', 'not_yet', '2026-11-29'), // the worst open objective counts
    row('n1', 'some_progress', '2026-11-29'), row('n1', 'not_yet', '2026-10-25'), // the latest status counts
    row('p1', 'on_track', '2026-11-29'),
    row('c1', 'met', '2026-11-29'), // met is closed: nothing else rated, so not rated yet
  ])
  const groups = progressGroups(players, id => objectives[id], latest)

  it('puts each player with objectives in exactly one of the four groups, in order', () => {
    expect(groups.map(g => [g.key, g.players.map(p => p.id)])).toEqual([
      ['not_yet', ['maldini']], ['some_progress', ['nesta']], ['on_track', ['pirlo']], ['unrated', ['totti', 'cannavaro']],
    ])
  })

  it('leaves out a player with no objective', () => {
    expect(groups.flatMap(g => g.players).some(p => p.id === 'buffon')).toBe(false)
    expect(groups.flatMap(g => g.players)).toHaveLength(5)
  })
})
