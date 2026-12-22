import { describe, expect, it } from 'vitest'
import { FORMATIONS, FORMATS } from '../formations'
import { linesOf, shortNames } from '../plan-preview'

/* TRAK-947: Home's Preview plan groups the starters by the lines of whatever formation the coach chose, in any format,
   and names each by first name. */

const full = (shape: string) => new Map(Array.from({ length: 1 + shape.split('-').reduce((s, n) => s + Number(n), 0) }, (_, i) => [i + 1, `P${i + 1}`]))

describe('linesOf', () => {
  it('a 4-3-3: the keeper, then defenders, midfielders and forwards, each in place order', () => {
    expect(linesOf('4-3-3', full('4-3-3'))).toEqual([
      { word: 'Goalkeeper', names: ['P1'] },
      { word: 'Defender', names: ['P2', 'P3', 'P4', 'P5'] },
      { word: 'Midfielder', names: ['P6', 'P7', 'P8'] },
      { word: 'Forward', names: ['P9', 'P10', 'P11'] },
    ])
  })

  it('every formation of every format: each place once, the keeper first, the lines between back and front as one', () => {
    for (const format of FORMATS) for (const shape of FORMATIONS[format]) {
      const lines = linesOf(shape, full(shape))
      expect(lines.flatMap(line => line.names)).toHaveLength(format)
      expect(lines[0]).toEqual({ word: 'Goalkeeper', names: ['P1'] })
      expect(lines.map(line => line.word)).toEqual(['Goalkeeper', 'Defender', ...(shape.split('-').length > 2 ? ['Midfielder'] : []), 'Forward'])
    }
  })

  it('an incomplete line-up keeps every line, an empty one with no names, and leaves out places it has no one for', () => {
    expect(linesOf('2-2', new Map([[3, 'Ana'], [2, 'Bo']]))).toEqual([
      { word: 'Goalkeeper', names: [] },
      { word: 'Defender', names: ['Bo', 'Ana'] },
      { word: 'Forward', names: [] },
    ])
    expect(linesOf('4-4-2', new Map())).toHaveLength(4)
  })

  it("no formation, or one that isn't a shape: the starters in place order, unnamed; and no starters, no lines", () => {
    expect(linesOf(null, new Map([[3, 'C'], [1, 'A']]))).toEqual([{ word: null, names: ['A', 'C'] }])
    expect(linesOf(null, new Map())).toEqual([])
    expect(linesOf('diamond', new Map([[2, 'B']]))).toEqual([{ word: null, names: ['B'] }])
  })
})

describe('shortNames', () => {
  const roster = [
    { id: 'a', player_name: 'Γιώργος Παπαδόπουλος' },
    { id: 'b', player_name: '  Γιώργος   Νικολάου ' },
    { id: 'c', player_name: 'Lionel' },
    { id: 'd', player_name: '   ' },
    { id: 'e', player_name: 'Paolo Maldini' },
  ]

  it("first names; two with the same first name also get their surname's initial", () => {
    expect(shortNames(roster, ['a', 'b', 'c', 'e'])).toEqual(new Map([['a', 'Γιώργος Π.'], ['b', 'Γιώργος Ν.'], ['c', 'Lionel'], ['e', 'Paolo']]))
  })

  it('only players in the plan count, and a blank name or someone not on the roster has no name', () => {
    expect(shortNames(roster, ['a', 'd', 'gone'])).toEqual(new Map([['a', 'Γιώργος']]))
  })
})
