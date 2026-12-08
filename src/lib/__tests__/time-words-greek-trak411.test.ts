/**
 * TRAK-411 (Languages 6/8), part 4: the bell's "how long ago" and an event's "Updated 2h ago." in Greek. English stays
 * word for word.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { relativeWord, updatedNote } from '@/lib/alert-read-state'

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

const now = new Date('2026-12-07T15:00:00')
const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()
const event = (minutesAgo: number) => ({ sequence: 2, updatedAt: at(minutesAgo), status: 'scheduled' })

describe('TRAK-411: time words in Greek', () => {
  it('says it in English as before', () => {
    expect(relativeWord(at(0), now)).toBe('Just now')
    expect(relativeWord(at(5), now)).toBe('5m')
    expect(relativeWord(at(120), now)).toBe('2h')
    expect(relativeWord(at(20 * 60), now)).toBe('Yesterday')
    expect(relativeWord(at(5 * 24 * 60), now)).toBe('2 Dec')
    expect(updatedNote(event(1 * 24 * 60 * 5))).toMatch(/^Updated \d+ \w{3}\.$/)
  })

  it('says it in Greek with Greek showing', async () => {
    await showLanguage('el')
    expect(relativeWord(at(0), now)).toBe('Μόλις τώρα')
    expect(relativeWord(at(5), now)).toBe('5 λ.')
    expect(relativeWord(at(20 * 60), now)).toBe('Χθες')
    expect(relativeWord(at(5 * 24 * 60), now)).toMatch(/^2 Δεκ/)
    expect(updatedNote(event(5 * 24 * 60))).toMatch(/^Ενημερώθηκε 2 Δεκ/)
  })
})
