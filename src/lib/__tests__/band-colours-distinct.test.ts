/**
 * Tarek, 17 Oct (TRAK-189): the bands must keep their own colours so a player's
 * six bands tell apart at a glance. The colour pass had given Standout and Good
 * the same green in four places; every band colour now comes from BANDS.
 */
import { describe, expect, it } from 'vitest'
import { BANDS } from '@/lib/types'

describe('band colours', () => {
  it('every band has its own colour', () => {
    const colours = BANDS.map(b => b.color.toLowerCase())
    expect(new Set(colours).size).toBe(BANDS.length)
  })
})
