import { format, parseISO } from 'date-fns'
import { displayEventTime } from './event-time'
import type { EventRow } from './coach-events'
import { currentLanguage, dateLocale, i18n } from './i18n'
import { shownEventKit } from './kit-templates'
import type englishWords from '@/locales/en/coachSchedule.json'

/**
 * "Share to WhatsApp" (J8.16, TRAK-139): the event's details, pre-written for
 * the coach's parents' group.
 *
 * Trak sends nothing. The link opens WhatsApp with the text filled in; the
 * coach picks the chat and taps send. There is no integration, account or
 * approval behind it.
 *
 * The message is built only from the event's own fields, never a "who can't
 * make it" list; absences stay in Trak (J8.14). Venue, kit, opponent and the
 * cancel reason are coach-typed, so they get Imad's 10 Oct rule, as in the
 * calendar feed (#258) and the change emails (#264): text naming a child on
 * the squad is left out, and so is a reason with a link, or any reason while
 * the squad's names are unknown.
 */
export interface ShareableEvent {
  /** coach_calendar_events.id: the message links to this event (TRAK-168). */
  id: string
  kind: 'training' | 'match' | 'tournament' | 'other'
  /** The squad, e.g. "U15". */
  squadLabel: string
  /** YYYY-MM-DD, the day the coach chose (event_date). */
  date: string
  /** HH:MM wall clock, or null while the time is not known. */
  startTime: string | null
  meetTime: string | null
  opponent: string | null
  homeAway: 'home' | 'away' | null
  venue: string | null
  kit: string | null
  status: 'scheduled' | 'cancelled'
  cancelReason: string | null
}

export interface ShareOptions {
  /** Every child on the coach's squad rows, departed too; null while unknown. */
  childNames: string[] | null
}

// The same two checks as supabase/functions/_shared: namePatterns
// (ical-feed.ts) and LINK (send-email.ts). Copied, not imported: those are
// Deno modules, and #264 is the one that exports them.
const NOT_A_NAME = new Set(['al', 'el', 'bin', 'bint', 'ibn', 'abu', 'van', 'von', 'de', 'da', 'di', 'del', 'la', 'le'])

function namePatterns(names: string[]): RegExp[] {
  const parts = new Set<string>()
  for (const name of names) {
    for (const part of name.toLowerCase().split(/[\s'’-]+/)) {
      if (part.length >= 3 && !NOT_A_NAME.has(part)) parts.add(part)
    }
  }
  // Whole words only, by Unicode letters rather than \b, which knows only ASCII.
  return [...parts].map(p => new RegExp(`(?<![\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu'))
}

const BARE_TLDS = 'com|net|org|info|biz|io|co|me|ly|gl|gg|to|tv|app|link|page|site|online|ae|uk|eu'
const LINK = new RegExp([
  String.raw`\bhttps?:\/\/[^\s<>"')\]]+`,
  String.raw`\bwww\.[^\s<>"')\]]+`,
  String.raw`\b(?:[a-z0-9-]+\.)+[a-z]{2,63}\/[^\s<>"')\]]*`,
  String.raw`\b(?:[a-z0-9-]+\.)+(?:${BARE_TLDS})(?![\w-]|\.[\w-])`,
].join('|'), 'i')

// TRAK-168: Tarek's team-group templates (13 Oct), for the founders to agree.
// The first line is bold so it reads in WhatsApp's chat preview. The link
// opens this event; /event/:id routes each family to it. Tarek's availability
// wording is back now families can answer "Can't make it" (TRAK-137, #299;
// Imad, 15 Oct).
export const eventLink = (id: string) => `https://trakfootball.com/event/${id}`

/**
 * TRAK-161 (Kostas, #293): why families won't see a family note, so the coach
 * is told as they type. The same two checks child_events() applies through
 * family_safe_reason(). With the squad's names unknown, only a link can be
 * judged here; the database still applies the name rule.
 */
export function familyNoteProblem(note: string, childNames: string[] | null): 'link' | 'name' | null {
  const value = note.trim()
  if (LINK.test(value)) return 'link'
  return namePatterns(childNames ?? []).some(p => p.test(value)) ? 'name' : null
}

// TRAK-412 (Languages 7/8): the message is in the language the coach's Trak is
// showing, since the coach is the one who sends it (coachSchedule:wa*). English
// is Tarek's wording, word for word as before.
const KIND = { training: 'Training', match: 'Match', tournament: 'Tournament', other: 'Other' } as const
type WaKey = Extract<keyof typeof englishWords, `wa${string}`>
// One key's own type stands in for all of them, as elsewhere in lib/ (position-words, evaluation).
const w = (key: WaKey, values: Record<string, string> = {}): string =>
  i18n.t(`coachSchedule:${key}` as 'coachSchedule:waVenue', values as { venue: string })
const kindWord = (prefix: 'waHead' | 'waKind' | 'waOff', kind: ShareableEvent['kind']) => w(`${prefix}${KIND[kind]}`)
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Tue, 13 Oct" ("Τρί, 13 Οκτ"), from the calendar date itself, so no time zone can move the day. */
function dayLabel(date: string): string {
  if (currentLanguage() !== 'en') return format(parseISO(date), 'EEE, d MMM', { locale: dateLocale() })
  const [y, m, d] = date.split('-').map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${WEEKDAYS[weekday]}, ${d} ${MONTHS[m - 1]}`
}

/** "17:15:00" as "17:15": 24-hour, as the app shows times (Imad, 14 Oct). */
const clock = (hhmm: string) => hhmm.slice(0, 5)

const text = (value: string | null) => (value ?? '').trim()

export function whatsAppShareText(event: ShareableEvent, options: ShareOptions): string {
  const names = namePatterns(options.childNames ?? [])
  const clean = (value: string | null) => (names.some(p => p.test(text(value))) ? '' : text(value))
  const reason = options.childNames && !LINK.test(text(event.cancelReason)) ? clean(event.cancelReason) : ''
  const opponent = clean(event.opponent)
  const venue = clean(event.venue)
  const isMatch = event.kind === 'match'

  let what = `${event.squadLabel} ${kindWord('waKind', event.kind)}`
  if (isMatch && opponent) what += w('waVs', { opponent })
  const day = dayLabel(event.date)
  const start = event.startTime ? clock(event.startTime) : w('waTimeTbc')
  const link = eventLink(event.id)

  const side = isMatch ? (event.homeAway === 'home' ? w('waHome') : event.homeAway === 'away' ? w('waAway') : '') : ''

  // TRAK-168: Tarek's cancellation wording (option A, 18 Oct). What is off and
  // when sit in the first two lines, which is what the chat list shows. No
  // venue (Imad, 18 Oct): the event is off, so where it was doesn't matter.
  if (event.status === 'cancelled') {
    return [
      `*${w('waCancelled')} | ${what}${side}*`,
      event.startTime ? `📅 ${w('waDayAt', { day, time: start })}` : `📅 ${day}`,
      reason && w('waReason', { reason }),
      kindWord('waOff', event.kind),
      w('waDetails', { link }),
    ].filter(Boolean).join('\n')
  }

  if (isMatch) {
    const meet = text(event.meetTime)
    const kit = clean(event.kit)
    return [
      `*${kindWord('waHead', 'match')} | ${what}${side}*`,
      w('waWhen', { when: day }),
      meet ? w('waMeetKickoff', { meet: clock(meet), start }) : w('waKickoff', { start }),
      venue && w('waVenue', { venue }),
      kit && w('waKit', { kit }),
      w('waConfirm', { link }),
    ].filter(Boolean).join('\n')
  }

  // An earlier meet time goes with the start, in the match template's own
  // pattern (Imad, 14 Oct); otherwise one line, as Tarek's template has it.
  const meetAt = text(event.meetTime) ? clock(text(event.meetTime)) : ''
  const meet = event.startTime && meetAt !== start ? meetAt : ''
  return [
    `*${kindWord('waHead', event.kind)} | ${what}*`,
    w('waWhen', { when: meet ? day : w(event.startTime ? 'waDayAt' : 'waDayTbc', { day, time: start }) }),
    meet && w('waMeetStart', { meet, start }),
    venue && w('waVenue', { venue }),
    w('waDetailsAvailability', { link }),
  ].filter(Boolean).join('\n')
}

/** WhatsApp's standard share link: no phone number, so WhatsApp asks which chat. */
export function whatsAppShareUrl(event: ShareableEvent, options: ShareOptions): string {
  return `https://wa.me/?text=${encodeURIComponent(whatsAppShareText(event, options))}`
}

/** A saved event on the coach's schedule (J8.4's row) as a shareable message. */
export function shareableFromRow(row: EventRow, squadLabel: string): ShareableEvent {
  const shown = displayEventTime(row)
  const kind = (['training', 'match', 'tournament', 'other'] as const).find(k => k === row.event_type) ?? 'other'
  return {
    id: row.id,
    kind,
    squadLabel,
    date: shown.date,
    startTime: shown.time,
    meetTime: row.meet_time ? row.meet_time.slice(0, 5) : null,
    opponent: row.opponent ?? null,
    homeAway: row.home_away === 'home' || row.home_away === 'away' ? row.home_away : null,
    venue: row.venue ?? null,
    // TRAK-792: a team kit in the coach's language; the coach's own words as typed.
    kit: shownEventKit(row.kit, row.kit_snapshot),
    status: row.status === 'cancelled' ? 'cancelled' : 'scheduled',
    cancelReason: row.cancel_reason ?? null,
  }
}

/** The coach's squad for the message title: the age group most of the current squad is in. */
export function squadLabelFrom(rows: { age_group: string | null, status?: string | null }[]): string {
  const counts = new Map<string, number>()
  for (const row of rows) {
    if (row.status === 'coach_departed') continue
    const label = (row.age_group ?? '').trim()
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  let best = i18n.t('coachSchedule:waSquad')
  let top = 0
  for (const [label, n] of counts) if (n > top) { best = label; top = n }
  return best
}
