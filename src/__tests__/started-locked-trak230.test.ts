import { describe, expect, it } from 'vitest'
import { lockedMessage, startPassed, startedLocked, STARTED_LOCKED } from '@/lib/coach-events'

/** TRAK-230 (Kostas, 21 Oct, option A): once an event has started, its details are fixed.
 *  TRAK-1008 (Imad, 23 Dec): a published event's; a draft told families nothing, so it stays editable. */

const NOW = Date.parse('2026-10-24T09:00:00Z')

describe('TRAK-230: when an event locks', () => {
  it('a timed event locks at its start instant, not before', () => {
    expect(startedLocked({ starts_at: '2026-10-24T08:59:00Z', start_time: '11:59:00', published: true }, NOW)).toBe(true)
    expect(startedLocked({ starts_at: '2026-10-24T09:00:00Z', start_time: '12:00:00', published: true }, NOW)).toBe(true)
    expect(startedLocked({ starts_at: '2026-10-24T09:01:00Z', start_time: '12:01:00', published: true }, NOW)).toBe(false)
  })

  it('an old event with no start time locks when its day is over', () => {
    // Academy midnight (Athens, +3) is 21:00Z the day before.
    expect(startedLocked({ starts_at: '2026-10-23T21:00:00Z', start_time: null, published: true }, NOW)).toBe(false)
    expect(startedLocked({ starts_at: '2026-10-22T21:00:00Z', start_time: null, published: true }, NOW)).toBe(true)
  })

  it('TRAK-1008: a draft never locks, but its start still counts as passed', () => {
    const draft = { starts_at: '2026-10-24T08:00:00Z', start_time: '11:00:00', published: false }
    expect(startedLocked(draft, NOW)).toBe(false)
    expect(startedLocked({ ...draft, start_time: null, starts_at: '2026-10-21T21:00:00Z' }, NOW)).toBe(false)
    // "Publish all drafts" and a weekly repeat still list only drafts still to come.
    expect(startPassed(draft, NOW)).toBe(true)
    expect(startPassed({ ...draft, starts_at: '2026-10-24T09:01:00Z' }, NOW)).toBe(false)
  })

  it("names the database's refusal, and only that one", () => {
    expect(lockedMessage({ code: 'P0001', message: STARTED_LOCKED })).toBe(STARTED_LOCKED)
    expect(lockedMessage({ code: 'P0001', message: 'This overlaps Game Day, 17:00–18:30. Change the time or cancel one.' })).toBeNull()
    expect(lockedMessage(null)).toBeNull()
  })
})
