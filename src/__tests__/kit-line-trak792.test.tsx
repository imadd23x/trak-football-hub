/**
 * TRAK-792 (Languages extra 4, TRAK-201, Kostas 9 Dec): two bits of Trak's own words read in each person's language:
 * the kit line Trak writes for a team kit ("Home kit: Red shirt with white stripes, …") on screens, in the WhatsApp
 * text, the emails, the reminders and the phone calendar; and the academy's time under an event on a phone in
 * another zone ("19:00 Athens time"). English reads exactly as before, a coach's own kit words stay as typed, and
 * nothing is machine-translated: every word ships in Trak's word files.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { i18n, LANGUAGES, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { KitAnnouncement } from '@/components/trak/kits/KitAnnouncement'
import {
  colorWord, describeEventKit, describeKit, KIT_COLLECTIONS, KIT_COLORS, KIT_PATTERN_LABELS, KIT_PATTERNS, KIT_SLOT_LABELS, KIT_SLOTS,
  kitLine, shownEventKit, slotKitWord, snapshotKit, type EventKitSnapshot,
} from '@/lib/kit-templates'
import { academyClock } from '@/lib/event-time'
import { shareableFromRow, whatsAppShareText } from '@/lib/event-share'
import { kitLine as serverKitLine } from '../../supabase/functions/_shared/kit-line'
import { KIT_WORDS } from '../../supabase/functions/_shared/kit-words'
import { composeEventEmail, type ClaimedNotice, type EventFields } from '../../supabase/functions/_shared/event-email'
import { composeReminderEmails, type ClaimedReminder, type ReminderEvent } from '../../supabase/functions/_shared/event-reminder'
import { buildCalendarFeed, type FeedEvent } from '../../supabase/functions/_shared/ical-feed'

const realZone = process.env.TZ
afterEach(async () => {
  cleanup()
  process.env.TZ = realZone
  await i18n.changeLanguage(SOURCE_LANGUAGE)
})

const redWhite = snapshotKit(KIT_COLLECTIONS.find(collection => collection.id === 'red-white')!.kits, 'home')
/** Trak's words for it: what the event saves. */
const SAVED = 'Home kit: Red shirt with white stripes, white trim, white shorts, red socks'
const GREEK = 'Εμφάνιση εντός: Φανέλα σε κόκκινο με ρίγες σε λευκό, τελείωμα σε λευκό, σορτς σε λευκό, κάλτσες σε κόκκινο'
/** A kit with colours Trak has no names for, in halves. */
const custom: EventKitSnapshot = {
  version: 1, slot: 'away', design: { pattern: 'halves', shirt: '#A1B2C3', secondary: '#0f0f0f', trim: '#F5F3EC', shorts: '#abcdef', socks: '#24272C' },
}
/** Every kit in Trak's collections in every slot, every colour in every part with every pattern, and `custom`. */
const SNAPSHOTS: EventKitSnapshot[] = [
  ...KIT_COLLECTIONS.flatMap(collection => KIT_SLOTS.map(slot => snapshotKit(collection.kits, slot))),
  ...KIT_COLORS.map((color, at): EventKitSnapshot => ({
    version: 1, slot: KIT_SLOTS[at % KIT_SLOTS.length],
    design: {
      pattern: KIT_PATTERNS[at % KIT_PATTERNS.length], shirt: color.hex, secondary: KIT_COLORS[(at + 1) % 24].hex,
      trim: KIT_COLORS[(at + 5) % 24].hex, shorts: KIT_COLORS[(at + 11) % 24].hex, socks: KIT_COLORS[(at + 17) % 24].hex,
    },
  })),
  custom,
]

describe('TRAK-792: English stays as it was', () => {
  it('a team kit\'s line is the text Trak saves, word for word, and a coach\'s own words stay as typed', () => {
    expect(describeEventKit(redWhite)).toBe(SAVED)
    for (const snapshot of SNAPSHOTS) {
      const saved = describeEventKit(snapshot)
      expect(kitLine(snapshot)).toBe(saved)
      // describeKit, which the kit's picture is titled with, says what it always said.
      expect(`${slotKitWord(snapshot.slot)}: ${describeKit(snapshot.design)}`).toBe(saved)
      expect(shownEventKit(saved, snapshot)).toBe(saved)
    }
    expect(shownEventKit('Blue bibs', null)).toBe('Blue bibs')
    expect(shownEventKit(null, null)).toBeNull()
    expect(shownEventKit(undefined, redWhite)).toBeNull()
  })

  it('the emails, the reminder and the calendar leave English, and any line they don\'t know, as it came', () => {
    for (const snapshot of SNAPSHOTS) expect(serverKitLine(describeEventKit(snapshot), 'en')).toBe(describeEventKit(snapshot))
    for (const typed of ['White', 'Red shirts, bring shin pads', 'Home kit: Red shirt', 'Home kit: Mauve shirt, white trim, white shorts, red socks', ''])
      expect(serverKitLine(typed, 'el'), typed).toBe(typed)
    // A language with no kit words yet.
    expect(serverKitLine(SAVED, 'xx')).toBe(SAVED)
  })

  it('the academy\'s time reads as it always did, on every day of the week', () => {
    process.env.TZ = 'Europe/Lisbon'
    for (let day = 2; day <= 8; day++) {
      // 01:00 in Athens (UTC+2 in November) is still the day before in Lisbon.
      const date = `2026-11-0${day}`
      const startsAt = new Date(Date.UTC(2026, 10, day - 1, 23)).toISOString()
      const weekday = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
      expect(academyClock({ date, time: '01:00', startsAt }), date).toBe(`${weekday} 01:00 Athens time`)
    }
    expect(academyClock({ date: '2026-11-04', time: '19:00', startsAt: '2026-11-04T17:00:00Z' })).toBe('19:00 Athens time')
  })
})

describe('TRAK-792: in Greek', () => {
  it('a team kit reads in Greek, each colour after «σε», and the saved text stays English', async () => {
    await showLanguage('el')
    expect(kitLine(redWhite)).toBe(GREEK)
    expect(kitLine(custom)).toBe('Εμφάνιση εκτός: Φανέλα σε #A1B2C3 με το ένα μισό σε #0f0f0f, τελείωμα σε λευκό, σορτς σε #abcdef, κάλτσες σε μαύρο')
    expect(shownEventKit(SAVED, redWhite)).toBe(GREEK)
    expect(shownEventKit('Blue bibs', null)).toBe('Blue bibs')
    expect(shownEventKit(SAVED, { not: 'a kit' })).toBe(SAVED)
    expect(shownEventKit(null, null)).toBeNull()
    expect(describeEventKit(redWhite)).toBe(SAVED)
  })

  it('the server says every kit exactly as the screens do, in every language Trak has', async () => {
    for (const { code } of LANGUAGES) {
      await showLanguage(code)
      for (const snapshot of SNAPSHOTS) expect(serverKitLine(describeEventKit(snapshot), code), `${code}: ${describeEventKit(snapshot)}`).toBe(kitLine(snapshot))
    }
  })

  it('the server\'s kit words are the word files\' own, for every language (else: node scripts/kit-words.mjs)', () => {
    const LOCALES = join(process.cwd(), 'src/locales')
    const codes = readdirSync(LOCALES, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()
    expect(Object.keys(KIT_WORDS).sort(), 'run node scripts/kit-words.mjs').toEqual(codes)
    for (const code of codes) {
      const events = JSON.parse(readFileSync(join(LOCALES, code, 'events.json'), 'utf8')) as Record<string, string>
      const pick = (prefix: string) => Object.fromEntries(Object.entries(events)
        .filter(([key]) => key.startsWith(prefix)).map(([key, word]) => [key.slice(prefix.length), word]))
      expect(KIT_WORDS[code], `${code}: run node scripts/kit-words.mjs`).toEqual({
        slotKit: pick('slotKit_'), color: pick('color_'), pattern: pick('patternIn_'),
        describe: events.describe, describePattern: events.describePattern, kitLine: events.kitLine,
      })
    }
    // The English words are the ones the saved line is written with, so every saved line reads back.
    const english = KIT_WORDS[SOURCE_LANGUAGE]
    for (const slot of KIT_SLOTS) expect(english.slotKit[slot]).toBe(`${KIT_SLOT_LABELS[slot]} kit`)
    for (const pattern of KIT_PATTERNS.filter(pattern => pattern !== 'solid')) expect(english.pattern[pattern]).toBe(KIT_PATTERN_LABELS[pattern].toLowerCase())
    expect(english.color).toEqual(Object.fromEntries(KIT_COLORS.map(color => [color.name, color.name])))
  })

  it('the academy\'s time names the academy\'s clock and day in Greek', async () => {
    await showLanguage('el')
    process.env.TZ = 'Asia/Dubai'
    expect(academyClock({ date: '2026-10-28', time: '17:00', startsAt: '2026-10-28T15:00:00Z' })).toBe('17:00 ώρα Αθήνας')
    expect(academyClock({ date: '2026-11-04', time: '19:00', startsAt: '2026-11-04T18:00:00Z' })).toBe('19:00 ώρα Μαδρίτης')
    expect(academyClock({ date: '2026-11-04', time: '19:00', startsAt: '2026-11-04T19:00:00Z' })).toBe('19:00 ώρα Λισαβόνας')
    process.env.TZ = 'Europe/Lisbon'
    expect(academyClock({ date: '2026-10-28', time: '01:00', startsAt: '2026-10-27T23:00:00Z' })).toBe('Τετ 01:00 ώρα Αθήνας')
    process.env.TZ = 'Europe/Athens'
    expect(academyClock({ date: '2026-10-28', time: '18:00', startsAt: '2026-10-28T14:00:00Z' })).toBe('18:00 ώρα Ντουμπάι')
  })
})

describe('TRAK-792: every colour says its name', () => {
  // Found while building this: i18next read "events:color_Royal blue" as a sentence (it has a space), so the kit card
  // showed that code word for Royal blue, Sky blue, Ice blue and Forest green, in English and in Greek.
  it('all 24, in English and in Greek, on the kit card too', async () => {
    const royal = snapshotKit(KIT_COLLECTIONS.find(collection => collection.id === 'royal-white')!.kits, 'home')
    for (const color of KIT_COLORS) expect(colorWord(color.hex)).toBe(color.name)
    render(<KitAnnouncement kit={royal.design} slot="home" animated={false} />)
    expect(screen.getAllByText('Royal blue')).toHaveLength(2)
    expect(document.body.textContent).not.toContain('events:')
    cleanup()

    await showLanguage('el')
    const greek = JSON.parse(readFileSync(join(process.cwd(), 'src/locales/el/events.json'), 'utf8')) as Record<string, string>
    for (const color of KIT_COLORS) expect(colorWord(color.hex)).toBe(greek[`color_${color.name}`])
    render(<KitAnnouncement kit={royal.design} slot="home" animated={false} />)
    expect(screen.getAllByText('Ρουά')).toHaveLength(2)
    expect(document.body.textContent).not.toContain('events:')
  })
})

describe('TRAK-792: what Trak sends', () => {
  const event = (over: Partial<EventFields> = {}): EventFields => ({
    title: 'vs Panionios U14', event_type: 'match', opponent: 'Panionios U14', home_away: 'away', status: 'scheduled',
    starts_at: '2026-11-07T13:00:00Z', event_date: '2026-11-07', start_time: '17:00:00', end_time: '18:30:00',
    meet_time: '16:15:00', venue: 'Academy Pitch 2', cancel_reason: null, kit: SAVED, ...over,
  })
  const notice = (over: Partial<EventFields> = {}): ClaimedNotice => ({
    notice_id: 'n-1', kind: 'published', before: event(over), event: event(over), squad: 'U15', academy: 'Synthetic FC',
    child_names: [], recipients: [{ user_id: 'guardian-1', email: 'guardian@example.org' }],
  })

  it('an event email says a team kit in the reader\'s language, and a coach\'s own words as typed', () => {
    expect(composeEventEmail('guardian@example.org', [notice()], 'el')!.text).toContain(`\nΕμφάνιση: ${GREEK}\n`)
    expect(composeEventEmail('guardian@example.org', [notice({ kit: 'White' })], 'el')!.text).toContain('\nΕμφάνιση: White\n')
    const english = composeEventEmail('guardian@example.org', [notice()], 'en')!
    expect(english.text).toContain(`\nKit: ${SAVED}\n`)
    expect(english.html).toContain(`Kit: ${SAVED}`)
  })

  it('a reminder does too', () => {
    const reminder = (lang: 'en' | 'el') => composeReminderEmails({
      user_id: 'guardian-1', email: 'g@example.org', day: '2026-11-07',
      events: [{ ...event(), id: 'ev-1', squad: 'U15', academy: 'Synthetic FC', child_names: [] } as ReminderEvent],
    } satisfies ClaimedReminder, lang)[0].email.text
    expect(reminder('el')).toContain(`\nΕμφάνιση: ${GREEK}\n`)
    expect(reminder('en')).toContain(`\nKit: ${SAVED}\n`)
  })

  it('the phone calendar says it in its owner\'s language', () => {
    const match: FeedEvent = {
      id: 'e1', kind: 'match', squadLabel: 'U15', date: '2026-11-13', startTime: '18:00', endTime: '19:30', meetTime: null,
      opponent: 'Rivals FC', homeAway: 'away', venue: 'Main pitch', kit: SAVED, status: 'scheduled', sequence: 0,
      updatedAt: '2026-10-08T10:15:30.000Z', timeZone: 'Europe/Athens',
    }
    /** Logical lines: folded lines joined back, then iCalendar's escapes read. */
    const text = (feed: string) => feed.replace(/\r\n[ \t]/g, '').replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\\(?=;)/g, '')
    expect(text(buildCalendarFeed([match], { language: 'el' }))).toContain(`DESCRIPTION:Εμφάνιση: ${GREEK}\n`)
    expect(text(buildCalendarFeed([{ ...match, kit: 'White' }], { language: 'el' }))).toContain('DESCRIPTION:Εμφάνιση: White\n')
    expect(text(buildCalendarFeed([match]))).toContain(`DESCRIPTION:Kit: ${SAVED}\n`)
  })

  it('the WhatsApp text says it in the coach\'s language', async () => {
    const row = {
      id: 'ev-1', title: 'League', event_type: 'match', starts_at: '2026-10-13T14:00:00Z', event_date: '2026-10-13',
      start_time: '18:00:00', venue: 'Rivals Park', opponent: 'Rivals FC', published: true, meet_time: '17:15:00',
      kit: SAVED, kit_snapshot: redWhite, home_away: 'away', status: 'scheduled', cancel_reason: null,
    }
    expect(shareableFromRow(row, 'U15').kit).toBe(SAVED)
    expect(whatsAppShareText(shareableFromRow(row, 'U15'), { childNames: [] })).toContain(`👕 Kit: ${SAVED}`)
    await showLanguage('el')
    expect(whatsAppShareText(shareableFromRow(row, 'U15'), { childNames: [] })).toContain(`👕 Εμφάνιση: ${GREEK}`)
    expect(whatsAppShareText(shareableFromRow({ ...row, kit: 'White', kit_snapshot: null }, 'U15'), { childNames: [] }))
      .toContain('👕 Εμφάνιση: White')
  })
})
