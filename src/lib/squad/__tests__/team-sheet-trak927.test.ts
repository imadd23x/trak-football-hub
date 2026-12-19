import { describe, expect, it } from 'vitest'
import { teamSheet } from '@/lib/squad/by-position'

const p = (name: string, group: string | null, shirt: number | null, squad = 'U18', waiting = false) => ({ name, group, shirt, squad, waiting })
const SQUAD = [
  p('Paolo Maldini', 'DEF', 3), p('Iker Casillas', 'GK', 1, 'U18'), p('Victor Valdes', 'GK', 1, 'U12'), p('Gerard Pique', 'DEF', 14),
  p('Sergio Ramos', 'DEF', 4), p('Luka Modric', 'MID', 10), p('Xavi Hernandez', 'MID', null), p('Andres Iniesta', 'MID', 8, 'U8'),
  p('Lionel Messi', 'ATT', 10, 'U12'), p('Kaka', null, 22), p('Ronaldinho', 'ATT', 10, 'U18', true),
]
const names = (lanes: ReturnType<typeof teamSheet>) => lanes.map(lane => [lane.key, lane.players.map(x => x.name)])

describe('TRAK-927: the team sheet', () => {
  it('puts every player in their line once, by number, then no position yet, then waiting for consent', () => {
    const lanes = teamSheet(SQUAD, 'number')
    expect(names(lanes)).toEqual([
      ['GK', ['Iker Casillas', 'Victor Valdes']],
      ['DEF', ['Paolo Maldini', 'Sergio Ramos', 'Gerard Pique']],
      ['MID', ['Andres Iniesta', 'Luka Modric', 'Xavi Hernandez']],
      ['ATT', ['Lionel Messi']],
      ['NONE', ['Kaka']],
      ['WAITING', ['Ronaldinho']],
    ])
    expect(lanes.flatMap(lane => lane.players)).toHaveLength(SQUAD.length)
  })

  it('with every squad in view, by squad first (U8 before U12), then number', () => {
    const lanes = teamSheet(SQUAD, 'number', x => x.squad)
    expect(names(lanes).slice(0, 3)).toEqual([
      ['GK', ['Victor Valdes', 'Iker Casillas']],
      ['DEF', ['Paolo Maldini', 'Sergio Ramos', 'Gerard Pique']],
      ['MID', ['Andres Iniesta', 'Luka Modric', 'Xavi Hernandez']],
    ])
  })

  it('by name, and leaves out an empty line', () => {
    const lanes = teamSheet(SQUAD.filter(x => x.group !== 'GK'), 'name')
    expect(lanes.map(lane => lane.key)).toEqual(['DEF', 'MID', 'ATT', 'NONE', 'WAITING'])
    expect(lanes[0].players.map(x => x.name)).toEqual(['Gerard Pique', 'Paolo Maldini', 'Sergio Ramos'])
  })
})
