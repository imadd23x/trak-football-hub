// TRAK-132 (J8.9): the text of a person's private calendar feed (RFC 5545).
//
// Pure: no database, no clock, no network. The feed endpoint decides whose
// events go in (active consent, current squad, link not revoked) and hands
// them here. Same events in, same text out, so a calendar app that refetches
// sees no change unless something really changed.
//
// What makes Apple, Google and Outlook update an event instead of adding a
// second copy: the UID never changes for an event, and SEQUENCE goes up on
// every change (J8.2 bumps it). A cancelled event stays in the feed marked
// CANCELLED; dropping it would leave it on phones that already have it.
//
// Privacy (J8 check 6): no entry may contain a child's name. Titles are built
// from the squad and the event type only. Coach free text that could name a
// child (notes, cancel reason, an "other" event's title) is never an input.
// The fields that do go in (opponent, venue, kit) are dropped if they contain
// a rostered child's name.

import { kitLine } from './kit-line.ts'

export type FeedEventKind = 'training' | 'match' | 'tournament' | 'other'

export interface FeedEvent {
  /** coach_calendar_events.id: becomes the UID, so it must never change. */
  id: string
  kind: FeedEventKind
  /** The squad, e.g. "U15". Never a child. */
  squadLabel: string
  /** YYYY-MM-DD as the coach entered it (event_date). */
  date: string
  /** HH:MM wall clock in the academy's time, or null when not known yet. */
  startTime: string | null
  endTime: string | null
  meetTime: string | null
  opponent: string | null
  homeAway: 'home' | 'away' | null
  venue: string | null
  kit: string | null
  status: 'scheduled' | 'cancelled'
  /** J8.2's change counter. */
  sequence: number
  /** ISO instant of the last change; becomes DTSTAMP and LAST-MODIFIED. */
  updatedAt: string
  /** TRAK-175: the academy's clock the times are on. Dubai when absent. */
  timeZone?: FeedTimeZone
}

export interface FeedOptions {
  /** Full names of the children the feed covers and their squads. Any detail containing one is left out. */
  childNames?: string[]
  /** TRAK-412: the language the link's owner picked in Trak; English when absent. */
  language?: FeedLanguage
}

/**
 * TRAK-412 (Languages 7/8): the feed's own words, in the owner's language.
 * English word for word as before; Greek uses the app's words (Προπόνηση,
 * Αγώνας, Σέντρα, Εμφάνιση). Coach-typed text (opponent, venue, kit) stays as
 * typed. The calendar's name, Trak Football, is a name and stays.
 */
export type FeedLanguage = 'en' | 'el'
interface FeedWords {
  kind: Record<FeedEventKind, string>
  vs: (opponent: string) => string
  side: Record<'home' | 'away', string>
  cancelledTitle: (title: string) => string
  cancelledLine: string
  zone: Record<FeedTimeZone, string>
  hours: (h: number) => string
  minutes: (m: number) => string
  meetAt: (clock: string) => string
  meetBefore: (lead: string, kickoff: boolean, clock: string) => string
  kit: (kit: string) => string
  schedule: (link: string) => string
  /** The database's own name for a squad it can't name. */
  squad: string
}
const FEED_WORDS: Record<FeedLanguage, FeedWords> = {
  en: {
    kind: { training: 'Training', match: 'Match', tournament: 'Tournament', other: 'Event' },
    vs: opponent => ` vs ${opponent}`,
    side: { home: 'home', away: 'away' },
    cancelledTitle: title => `Cancelled: ${title}`,
    cancelledLine: 'This event is cancelled.',
    zone: { 'Asia/Dubai': 'Dubai time', 'Europe/Athens': 'Athens time', 'Europe/Madrid': 'Madrid time', 'Europe/Lisbon': 'Lisbon time' },
    hours: h => `${h} h`,
    minutes: m => `${m} min`,
    meetAt: clock => `Meet at ${clock}`,
    meetBefore: (lead, kickoff, clock) => `Meet ${lead} before ${kickoff ? 'kick-off' : 'the start'} (${clock})`,
    kit: kit => `Kit: ${kit}`,
    schedule: link => `Full schedule in Trak: ${link}`,
    squad: 'Squad',
  },
  el: {
    kind: { training: 'Προπόνηση', match: 'Αγώνας', tournament: 'Τουρνουά', other: 'Δραστηριότητα' },
    vs: opponent => ` με ${opponent}`,
    side: { home: 'εντός', away: 'εκτός' },
    cancelledTitle: title => `Ακυρώθηκε: ${title}`,
    cancelledLine: 'Αυτή η δραστηριότητα ακυρώθηκε.',
    zone: { 'Asia/Dubai': 'ώρα Ντουμπάι', 'Europe/Athens': 'ώρα Αθήνας', 'Europe/Madrid': 'ώρα Μαδρίτης', 'Europe/Lisbon': 'ώρα Λισαβόνας' },
    hours: h => `${h} ${h === 1 ? 'ώρα' : 'ώρες'}`,
    minutes: m => `${m} ${m === 1 ? 'λεπτό' : 'λεπτά'}`,
    meetAt: clock => `Συνάντηση στις ${clock}`,
    meetBefore: (lead, kickoff, clock) => `Συνάντηση ${lead} πριν ${kickoff ? 'τη σέντρα' : 'την έναρξη'} (${clock})`,
    kit: kit => `Εμφάνιση: ${kit}`,
    schedule: link => `Όλο το πρόγραμμα στο Trak: ${link}`,
    squad: 'Ομάδα',
  },
}
const feedWords = (language: FeedLanguage | undefined) => FEED_WORDS[language ?? 'en'] ?? FEED_WORDS.en

/**
 * TRAK-175: the academies' clocks, and how each one keeps time (RFC 5545
 * VTIMEZONE). The same closed list as organizations.time_zone: a zone the
 * feed can't describe would leave phones guessing.
 */
export type FeedTimeZone = 'Asia/Dubai' | 'Europe/Athens' | 'Europe/Madrid' | 'Europe/Lisbon'
export const FEED_TZID: FeedTimeZone = 'Asia/Dubai'
export const FEED_TIME_ZONES: readonly FeedTimeZone[] = ['Asia/Dubai', 'Europe/Athens', 'Europe/Madrid', 'Europe/Lisbon']


const VTIMEZONE: Record<FeedTimeZone, string[]> = {
  // Dubai has had no daylight saving since 1970, so one fixed offset is exact.
  'Asia/Dubai': [
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Dubai',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0400',
    'TZOFFSETTO:+0400',
    'TZNAME:+04',
    'END:STANDARD',
    'END:VTIMEZONE',
  ],
  // EU rules: summer time from 03:00 on the last Sunday of March, back to
  // winter time at 04:00 on the last Sunday of October (local clock).
  'Europe/Athens': [
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Athens',
    'BEGIN:DAYLIGHT',
    'DTSTART:19810329T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0300',
    'TZNAME:EEST',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'DTSTART:19961027T040000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'TZOFFSETFROM:+0300',
    'TZOFFSETTO:+0200',
    'TZNAME:EET',
    'END:STANDARD',
    'END:VTIMEZONE',
  ],
  // Spain: the same EU rules, from 02:00 local in March and back at 03:00 local in October.
  'Europe/Madrid': [
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Madrid',
    'BEGIN:DAYLIGHT',
    'DTSTART:19810329T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'TZNAME:CEST',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'DTSTART:19961027T030000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'TZNAME:CET',
    'END:STANDARD',
    'END:VTIMEZONE',
  ],
  // Portugal: the same EU rules (01:00 UTC both ways), so from 01:00 local in March and back at 02:00 local in October.
  'Europe/Lisbon': [
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Lisbon',
    'BEGIN:DAYLIGHT',
    'DTSTART:19810329T010000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
    'TZOFFSETFROM:+0000',
    'TZOFFSETTO:+0100',
    'TZNAME:WEST',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'DTSTART:19961027T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0000',
    'TZNAME:WET',
    'END:STANDARD',
    'END:VTIMEZONE',
  ],
}

const zoneOf = (event: FeedEvent): FeedTimeZone => event.timeZone ?? FEED_TZID
const UID_DOMAIN = 'trakfootball.com'
const TRAK_LINK = 'https://trakfootball.com'


// Name parts too short or too common to identify a child, and which appear in
// ordinary venue names ("Al Wasl", "Zayed Bin Sultan").
const NOT_A_NAME = new Set(['al', 'el', 'bin', 'bint', 'ibn', 'abu', 'van', 'von', 'de', 'da', 'di', 'del', 'la', 'le'])

/** RFC 5545 3.3.11: backslash, semicolon, comma and line breaks. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

/**
 * RFC 5545 3.1: no line longer than 75 octets; continue with CRLF and a space.
 * Counted in UTF-8 bytes and split only between characters, so an Arabic
 * venue name is never cut in the middle of a letter.
 */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  const parts: string[] = []
  let current = ''
  let size = 0
  for (const ch of line) {
    const bytes = encoder.encode(ch).length
    // The first line holds 75 octets; continuation lines lose one to the space.
    const limit = parts.length === 0 ? 75 : 74
    if (size + bytes > limit) {
      parts.push(current)
      current = ''
      size = 0
    }
    current += ch
    size += bytes
  }
  parts.push(current)
  return parts.join('\r\n ')
}

/** One pattern per name part that could identify a child; shared with event emails (TRAK-135). */
export function namePatterns(names: string[]): RegExp[] {
  const parts = new Set<string>()
  for (const name of names) {
    for (const part of name.toLowerCase().split(/[\s'’-]+/)) {
      if (part.length >= 3 && !NOT_A_NAME.has(part)) parts.add(part)
    }
  }
  // Whole words only, by Unicode letters rather than \b, which knows only ASCII.
  return [...parts].map(p => new RegExp(`(?<![\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu'))
}

function clean(value: string | null, patterns: RegExp[]): string | null {
  const v = (value ?? '').trim()
  if (!v) return null
  return patterns.some(p => p.test(v)) ? null : v
}

const compactDate = (date: string) => date.replace(/-/g, '')
const compactTime = (time: string) => `${time.slice(0, 2)}${time.slice(3, 5)}00`

function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + 1))
  return next.toISOString().slice(0, 10)
}

function utcStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** "1 h 30 min", "1 h", "45 min". */
function lead(minutes: number, words: FeedWords): string {
  const h = Math.floor(minutes / 60), m = minutes % 60
  return [h ? words.hours(h) : '', m ? words.minutes(m) : ''].filter(Boolean).join(' ')
}

/**
 * TRAK-169: calendars move DTSTART to the phone's time zone but never touch
 * text, so a bare "Meet: 12:30" read as local time beside a converted
 * kickoff. Say the meet relative to the start, which holds in any zone, and
 * label the clock time with the academy's zone (TRAK-175).
 */
/** What a family reads after a clock time, e.g. "18:30 Athens time". */
function meetLine(meet: string, start: string | null, kind: FeedEventKind, zone: FeedTimeZone, words: FeedWords): string {
  const clock = `${meet.slice(0, 5)} ${words.zone[zone]}`
  if (!start) return words.meetAt(clock)
  const before = minutesOf(start) - minutesOf(meet)
  if (before <= 0) return words.meetAt(clock)
  return words.meetBefore(lead(before, words), kind === 'match', clock)
}

function eventLines(event: FeedEvent, patterns: RegExp[], words: FeedWords, language: FeedLanguage): string[] {
  const opponent = clean(event.opponent, patterns)
  const venue = clean(event.venue, patterns)
  // TRAK-792: Trak's kit line in the owner's language; a coach's own words as typed.
  const kit = kitLine(clean(event.kit, patterns) ?? '', language)

  const squad = event.squadLabel === FEED_WORDS.en.squad ? words.squad : event.squadLabel
  let title = `${squad} ${words.kind[event.kind]}`
  if (event.kind === 'match' && opponent) title += words.vs(opponent)
  if (event.kind === 'match' && event.homeAway) title += ` (${words.side[event.homeAway]})`
  const cancelled = event.status === 'cancelled'
  if (cancelled) title = words.cancelledTitle(title)

  const details: string[] = []
  if (cancelled) details.push(words.cancelledLine)
  if (event.meetTime) details.push(meetLine(event.meetTime, event.startTime, event.kind, zoneOf(event), words))
  if (kit) details.push(words.kit(kit))
  details.push(words.schedule(TRAK_LINK))

  const stamp = utcStamp(event.updatedAt)
  const out = [
    'BEGIN:VEVENT',
    `UID:${event.id}@${UID_DOMAIN}`,
    `DTSTAMP:${stamp}`,
    `LAST-MODIFIED:${stamp}`,
    `SEQUENCE:${event.sequence}`,
    `STATUS:${cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
  ]
  if (event.startTime) {
    const zone = zoneOf(event)
    out.push(`DTSTART;TZID=${zone}:${compactDate(event.date)}T${compactTime(event.startTime)}`)
    if (event.endTime) {
      const endDate = event.endTime < event.startTime ? nextDay(event.date) : event.date
      out.push(`DTEND;TZID=${zone}:${compactDate(endDate)}T${compactTime(event.endTime)}`)
    }
  } else {
    // Time not known yet: an all-day entry on the coach's day, never midnight.
    out.push(`DTSTART;VALUE=DATE:${compactDate(event.date)}`)
    out.push(`DTEND;VALUE=DATE:${compactDate(nextDay(event.date))}`)
  }
  out.push(`SUMMARY:${escapeText(title)}`)
  if (venue) out.push(`LOCATION:${escapeText(venue)}`)
  out.push(`DESCRIPTION:${escapeText(details.join('\n'))}`)
  out.push('TRANSP:OPAQUE', 'END:VEVENT')
  return out
}

/** The whole feed. An empty list is still a valid calendar: what a revoked or withdrawn link returns. */
export function buildCalendarFeed(events: FeedEvent[], options: FeedOptions = {}): string {
  const patterns = namePatterns(options.childNames ?? [])

  // A parent with two children in one squad would otherwise get each event twice.
  const unique = [...new Map(events.map(e => [e.id, e])).values()]
  unique.sort((a, b) =>
    a.date.localeCompare(b.date)
    || (a.startTime ?? '').localeCompare(b.startTime ?? '')
    || a.id.localeCompare(b.id))

  // The calendar's own zone is the one most of its events use (a family is
  // normally in one academy); every zone an event uses is described.
  const counts = new Map<FeedTimeZone, number>()
  for (const e of unique) counts.set(zoneOf(e), (counts.get(zoneOf(e)) ?? 0) + 1)
  const calendarZone = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? FEED_TZID
  const zones = [calendarZone, ...FEED_TIME_ZONES.filter(z => z !== calendarZone && counts.has(z))]

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Trak Football//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Trak Football',
    `X-WR-TIMEZONE:${calendarZone}`,
    // Hints only: each app decides how often it really refetches.
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    ...zones.flatMap(z => VTIMEZONE[z]),
    ...unique.flatMap(e => eventLines(e, patterns, feedWords(options.language), options.language ?? 'en')),
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
