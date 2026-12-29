/** TRAK-1048 (Player onboarding 4/11): every idea a joining player can choose has its match moment: a question, two different
 *  choices, the reason, the cue for training and a drawing, in both languages. */
import { describe, expect, it } from 'vitest'
import { MOMENT_PITCHES, momentOf } from '@/lib/match-moments'
import enMoments from '@/locales/en/moments.json'
import elMoments from '@/locales/el/moments.json'
import enWords from '@/locales/en/reflection.json'
import enTitles from '@/locales/en/objectives.json'
import elTitles from '@/locales/el/objectives.json'

/** The ideas on joining (joining-trak832.test.tsx: exactly the ones a player can be shown). */
const IDEAS = Object.keys(enWords).filter(key => key.startsWith('i_')).map(key => key.slice(2)).sort()
const [WIDE, HIGH] = [344, 190]

describe('TRAK-1048: the match moments', () => {
  it('there is one for every idea, and none for anything else', () => {
    expect(IDEAS).toHaveLength(19)
    for (const moments of [enMoments, elMoments, MOMENT_PITCHES]) expect(Object.keys(moments).sort()).toEqual(IDEAS)
  })

  it.each([['English', enMoments], ['Greek', elMoments]])('%s: a question, two different choices, a reason and a cue', (_, moments) => {
    for (const [key, { ask, good, other, why, cue }] of Object.entries(moments)) {
      for (const words of [ask, good, other, why, cue]) expect(words.trim(), key).not.toBe('')
      expect(ask, key).toMatch(/[?;]$/)
      expect(good, key).not.toBe(other)
    }
    // No two ideas share a moment.
    expect(new Set(Object.values(moments).map(moment => moment.ask)).size).toBe(IDEAS.length)
  })

  it('each drawing has you, both teams and the ball on the pitch, and where you go', () => {
    for (const [key, { you, opponents, mates, ball, pass, move }] of Object.entries(MOMENT_PITCHES)) {
      expect(opponents.length, key).toBeGreaterThan(0)
      expect(mates.length, key).toBeGreaterThan(0)
      for (const [x, y] of [you, ball, ...opponents, ...mates]) expect(x > 0 && x < WIDE && y > 0 && y < HIGH, `${key} ${x},${y}`).toBe(true)
      expect(move, key).toMatch(/^M[\d ]+/)
      if (pass) expect(pass, key).toMatch(/^M[\d ]+/)
    }
  })

  it('is found by the idea\'s title in either language; a coach\'s own words have none', () => {
    expect(momentOf(enTitles.libMidfielder3)).toBe('libMidfielder3')
    expect(momentOf(elTitles.libMidfielder3)).toBe('libMidfielder3')
    expect(momentOf(enTitles.libMidfielder4)).toBeUndefined() // ready-made, never offered on joining
    expect(momentOf('Arrives late in the box')).toBeUndefined()
    expect(momentOf('')).toBeUndefined()
  })
})
