import { describe, expect, it, vi } from 'vitest'
import { handleCalendarFeedRequest, type CalendarFeedDependencies } from '../../supabase/functions/calendar-feed/handler'
import { buildCalendarFeed, type FeedEvent } from '../../supabase/functions/_shared/ical-feed'

// TRAK-412 (Languages 7/8): a phone calendar shows Trak's own words in the
// language the link's owner picked in Trak (calendar_feed_language, tested in
// supabase/tests/calendar_feed.sql). English stays word for word: the
// calendar-feed-ical, handler, Madrid and Lisbon tests pin it.

const base: FeedEvent = {
  id: 'e1', kind: 'match', squadLabel: 'U15', date: '2026-11-13', startTime: '18:00', endTime: '19:30',
  meetTime: '17:15', opponent: 'Rivals FC', homeAway: 'away', venue: 'Main pitch', kit: 'White', status: 'scheduled',
  sequence: 0, updatedAt: '2026-10-08T10:15:30.000Z', timeZone: 'Europe/Athens',
}
/** Logical lines: folded lines joined back, then iCalendar's escapes read. */
const text = (feed: string) => feed.replace(/\r\n[ \t]/g, '').replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\\(?=;)/g, '')

describe('the calendar in Greek', () => {
  it('a match: title, meet line, kit and the schedule link', () => {
    const feed = text(buildCalendarFeed([base], { language: 'el' }))
    expect(feed).toContain('SUMMARY:U15 Αγώνας με Rivals FC (εκτός)')
    expect(feed).toContain('DESCRIPTION:Συνάντηση 45 λεπτά πριν τη σέντρα (17:15 ώρα Αθήνας)\nΕμφάνιση: White\n'
      + 'Όλο το πρόγραμμα στο Trak: https://trakfootball.com')
    expect(feed).toContain('LOCATION:Main pitch')
    // The calendar's name is a name.
    expect(feed).toContain('X-WR-CALNAME:Trak Football')
  })

  it('a cancelled training, a meet with no start, hours, and the database\'s "Squad"', () => {
    const feed = text(buildCalendarFeed([
      { ...base, id: 'e2', kind: 'training', opponent: null, homeAway: null, kit: null, status: 'cancelled', squadLabel: 'Squad' },
      { ...base, id: 'e3', kind: 'training', opponent: null, homeAway: null, kit: null, startTime: null, endTime: null, date: '2026-11-14' },
      { ...base, id: 'e4', kind: 'tournament', opponent: null, homeAway: null, kit: null, meetTime: '16:30', date: '2026-11-15' },
    ], { language: 'el' }))
    expect(feed).toContain('SUMMARY:Ακυρώθηκε: Ομάδα Προπόνηση')
    expect(feed).toContain('DESCRIPTION:Αυτή η δραστηριότητα ακυρώθηκε.\nΣυνάντηση 45 λεπτά πριν την έναρξη (17:15 ώρα Αθήνας)')
    expect(feed).toContain('DESCRIPTION:Συνάντηση στις 17:15 ώρα Αθήνας')
    expect(feed).toContain('DESCRIPTION:Συνάντηση 1 ώρα 30 λεπτά πριν την έναρξη (16:30 ώρα Αθήνας)')
    expect(feed).not.toMatch(/Training|Meet|Kit:|Full schedule/)
  })

  it('English stays as it was when no language, or English, is asked', () => {
    expect(buildCalendarFeed([base], { language: 'en' })).toBe(buildCalendarFeed([base]))
    expect(text(buildCalendarFeed([base]))).toContain('SUMMARY:U15 Match vs Rivals FC (away)')
  })
})

describe('the feed asks the link\'s language', () => {
  const TOKEN = 'A'.repeat(21) + '_' + 'b'.repeat(20) + '-'
  const request = () => new Request(`https://edge.test/functions/v1/calendar-feed/${TOKEN}.ics`)
  const deps = (languageFor?: CalendarFeedDependencies['languageFor']) => ({
    feedFor: vi.fn<CalendarFeedDependencies['feedFor']>().mockResolvedValue({ found: true, events: [base], childNames: [] }),
    languageFor,
  })

  it('Greek for an owner who picked Ελληνικά', async () => {
    const languageFor = vi.fn(async () => 'el')
    const response = await handleCalendarFeedRequest(request(), deps(languageFor))
    expect(languageFor).toHaveBeenCalledWith(TOKEN)
    expect(text(await response.text())).toContain('SUMMARY:U15 Αγώνας με Rivals FC (εκτός)')
  })

  it('English for an owner who never picked, another language, or a failed lookup; never a broken calendar', async () => {
    for (const languageFor of [async () => null, async () => 'fr', async () => { throw new Error('down') }, undefined]) {
      const response = await handleCalendarFeedRequest(request(), deps(languageFor))
      expect(response.status).toBe(200)
      expect(text(await response.text())).toContain('SUMMARY:U15 Match vs Rivals FC (away)')
    }
  })

  it('a token that never existed is still 404, without asking its language', async () => {
    const languageFor = vi.fn(async () => 'el')
    const d = { feedFor: vi.fn<CalendarFeedDependencies['feedFor']>().mockResolvedValue({ found: false }), languageFor }
    expect((await handleCalendarFeedRequest(request(), d)).status).toBe(404)
    expect(languageFor).not.toHaveBeenCalled()
  })
})
