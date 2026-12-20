import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { academyClock, displayEventTime, meetLead, phoneClock, phoneEventTime } from './event-time'
import { readKitSnapshot, type EventKitSnapshot } from './kit-templates'
import { noteSeenWrite } from './seen-marks'
import { dateLocale, i18n } from './i18n'
import { shownTitle } from './event-title'

/**
 * What a player sees of their squad's events (J8.7, TRAK-130).
 *
 * Rows come from coach_calendar_events, which the database already limits to
 * the player's own squad's published events. J8.2 (TRAK-125) adds the
 * columns below; they are named only here, so if J8.2 settles on different
 * names this is the one place to change. Until J8.2 lands they are absent,
 * and every event reads as scheduled, sequence 0.
 */
export const EVENT_COLUMNS = {
  meetTime: 'meet_time',
  kit: 'kit',
  homeAway: 'home_away',
  status: 'status',
  cancelReason: 'cancel_reason',
  sequence: 'sequence',
  familyNote: 'family_note',
} as const

export type EventKind = 'training' | 'match' | 'tournament' | 'other'

export interface PlayerEvent {
  id: string
  kind: EventKind
  title: string | null
  /** YYYY-MM-DD, the event's day on this phone's clock (Imad, 23 Oct); the academy's day when there's no time yet. */
  date: string
  /** HH:MM on this phone's clock, or null while not known. */
  time: string | null
  /** HH:MM on this phone's clock. */
  meetTime: string | null
  /** The day and time as the coach typed them, on the academy's clock (TRAK-175). */
  academy?: { date: string; time: string | null }
  venue: string | null
  kit: string | null
  kitSnapshot?: EventKitSnapshot | null
  opponent: string | null
  homeAway: 'home' | 'away' | null
  status: 'scheduled' | 'cancelled'
  cancelReason: string | null
  /** Goes up on every change the coach makes (J8.2). */
  sequence: number
  /** When the coach last changed it, or null where the read doesn't say (TRAK-134). */
  updatedAt: string | null
  /** What the coach wrote for families (TRAK-161), already scrubbed by child_events(); never the coach-only notes. */
  familyNote: string | null
  /** The start instant, where the read has it: the coach's sheet hides pre-event details once it has passed (TRAK-182). */
  startsAt?: string | null
  /** TRAK-750: HH:MM on the same clock as `time`: the start plus the length the coach set, or null where not known. */
  endTime?: string | null
  /** TRAK-940: the end instant, where the read has it. */
  endsAt?: string | null
}

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  training: 'Training',
  match: 'Match',
  tournament: 'Tournament',
  other: 'Event',
}

const KINDS = new Set<EventKind>(['training', 'match', 'tournament', 'other'])
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const clock = (v: unknown): string | null => (typeof v === 'string' && /^\d{2}:\d{2}/.test(v) ? v.slice(0, 5) : null)

/** TRAK-750: the end on the start's own clock, from the event's length (ends_at minus starts_at), under a day long. */
function endClock(time: string | null, startsAt: unknown, endsAt: unknown): string | null {
  const length = typeof startsAt === 'string' && typeof endsAt === 'string' ? Math.round((Date.parse(endsAt) - Date.parse(startsAt)) / 60_000) : NaN
  if (!time || !(length > 0 && length < 1440)) return null
  const at = (Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + length) % 1440
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
}

export function toPlayerEvent(row: Record<string, unknown>): PlayerEvent | null {
  const when = {
    event_date: row.event_date as string | null,
    start_time: row.start_time as string | null,
    starts_at: row.starts_at as string | null,
  }
  const shown = phoneEventTime(when)
  if (!shown.date || typeof row.id !== 'string') return null
  const kind = KINDS.has(row.event_type as EventKind) ? (row.event_type as EventKind) : 'other'
  const homeAway = row[EVENT_COLUMNS.homeAway]
  const sequence = Number(row[EVENT_COLUMNS.sequence])
  return {
    id: row.id,
    kind,
    title: text(row.title),
    date: shown.date,
    time: shown.time,
    meetTime: phoneClock(when, clock(row[EVENT_COLUMNS.meetTime])),
    academy: displayEventTime(when),
    venue: text(row.venue),
    kit: text(row[EVENT_COLUMNS.kit]),
    kitSnapshot: readKitSnapshot(row.kit_snapshot),
    opponent: text(row.opponent),
    homeAway: homeAway === 'home' || homeAway === 'away' ? homeAway : null,
    status: row[EVENT_COLUMNS.status] === 'cancelled' ? 'cancelled' : 'scheduled',
    cancelReason: text(row[EVENT_COLUMNS.cancelReason]),
    sequence: Number.isInteger(sequence) && sequence > 0 ? sequence : 0,
    updatedAt: text(row.updated_at),
    familyNote: text(row[EVENT_COLUMNS.familyNote]),
    startsAt: text(row.starts_at),
    endTime: endClock(shown.time, row.starts_at, row.ends_at),
    endsAt: text(row.ends_at),
  }
}

/** TRAK-940: its end has passed. Not known (no end in the read) counts as not ended. */
export const hasEnded = (event: PlayerEvent) => !!event.endsAt && Date.parse(event.endsAt) <= Date.now()

/**
 * PostgREST filter for "from today on". An untimed event is stored at local
 * midnight, so filtering on the instant would drop it from its own day the
 * moment the clock passed 00:00; the calendar day decides, with the instant
 * as the fallback for rows written before event_date existed.
 */
export function upcomingEventsFilter(now: Date = new Date()): string {
  return `event_date.gte.${now.toLocaleDateString('en-CA')},and(event_date.is.null,starts_at.gte.${now.toISOString()})`
}

/** From today on, soonest first: Home's today line and next match (TRAK-698), Events' Coming up (TRAK-699). */
export function useUpcomingEvents(childId: string) {
  return useQuery({
    queryKey: ['player-home', 'upcoming', childId],
    enabled: !!childId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('child_events', { p_child: childId }).or(upcomingEventsFilter())
        .order('event_date', { ascending: true, nullsFirst: false }).order('starts_at', { ascending: true }).limit(20)
      if (error) throw error
      return (data ?? []).map(row => toPlayerEvent(row as Record<string, unknown>)).filter((e): e is PlayerEvent => e !== null)
    },
  })
}

/** "Match vs Rivals FC (away)", the coach's title, or the type. */
/** TRAK-407: 'training' -> "Training", in the language showing. */
export const kindWord = (kind: EventKind) => i18n.t(KIND_WORD[kind])
const KIND_WORD = { training: 'events:kindTraining', match: 'events:kindMatch', tournament: 'events:kindTournament', other: 'events:kindEvent' } as const

export function eventHeading(event: PlayerEvent): string {
  if (event.kind === 'match' && event.opponent) {
    return event.homeAway === 'home' || event.homeAway === 'away'
      ? i18n.t('events:matchVsWhere', { opponent: event.opponent, where: i18n.t(`events:${event.homeAway}`) })
      : i18n.t('events:matchVs', { opponent: event.opponent })
  }
  // TRAK-407: EVENT_KIND_LABEL keeps the English; the word shown is in the language showing. TRAK-413: so is Trak's
  // own "Training", saved for a training the coach left untitled.
  return shownTitle(event)?.trim() || kindWord(event.kind)
}

/** "Sat 14 Nov", from the calendar day itself. */
export const eventDay = (event: PlayerEvent) => format(parseISO(event.date), 'EEE d MMM', { locale: dateLocale() })
/** The coach's time, or "Time to be confirmed": never midnight. */
export const eventTime = (event: PlayerEvent) => event.time ?? i18n.t('events:timeTbc')

/** "16:15, 45 min before kick-off", on this phone's clock as the start is (Imad, 23 Oct). */
export function meetText(event: PlayerEvent, meet: string): string {
  const lead = event.time ? meetLead(meet, event.time, event.kind) : null
  return `${meet}${lead ? `, ${lead}` : ''}`
}

/** TRAK-223: "19:00 Athens time" when this phone's clock differs from the academy's that day, else null. */
export const academyLine = (event: PlayerEvent) =>
  academyClock({ ...(event.academy ?? { date: event.date, time: event.time }), startsAt: event.startsAt })

// ── "Changed" until opened ──────────────────────────────────────────────────
// Per device, like the parent bell (ParentAlertsBell): for each event, the
// change sequence this player has seen. An event seen for the first time sets
// its baseline, so it is never "Changed" to someone who never saw the old
// version. Opening the event page moves the baseline to the current sequence.

const seenKey = (userId: string) => `trak:player-events-seen:${userId}`

export function readSeenSequences(userId: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(seenKey(userId)) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, number>) : {}
  } catch {
    return {}
  }
}

function writeSeen(userId: string, seen: Record<string, number>) {
  try { localStorage.setItem(seenKey(userId), JSON.stringify(seen)) } catch { /* storage unavailable */ }
}

/** Record a baseline for events shown for the first time; returns the seen map. */
export function noteEventsShown(userId: string, events: PlayerEvent[]): Record<string, number> {
  const seen = readSeenSequences(userId)
  let added = false
  for (const e of events) {
    if (seen[e.id] === undefined) { seen[e.id] = e.sequence; added = true }
  }
  if (added) writeSeen(userId, seen)
  noteEventSnapshots(userId, events)
  return seen
}

/** One event as the player opens it (TRAK-130): read through child_events (TRAK-164), what moved since this device last
 *  showed it (TRAK-134, read before opening marks it seen), then marked opened. The event page and the player frame's
 *  pop-up (TRAK-704) both open it this way. `current` is null while it reads; `retry` reads it again. */
export function useOpenedEvent(userId: string | undefined, id: string | undefined) {
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<{ id: string; reloadKey: number; event: PlayerEvent | null; failed: boolean; changes: string[] } | null>(null)
  useEffect(() => {
    let cancelled = false
    setResult(null)
    if (!id || !userId) return
    supabase.rpc('child_events', { p_child: userId }).eq('id', id).maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        const event = data ? toPlayerEvent(data as Record<string, unknown>) : null
        const changes = event ? changesSinceSeen(userId, event) : []
        if (event) markEventOpened(userId, event)
        // An address that isn't a real id (a typo, a link cut short): the database refuses it as malformed (22P02). That's
        // not there, not a lost connection (TRAK-911).
        setResult({ id, reloadKey, event, failed: !!error && error.code !== '22P02', changes })
      })
    return () => { cancelled = true }
  }, [id, userId, reloadKey])
  const current = result && result.id === id && result.reloadKey === reloadKey ? result : null
  return { current, retry: () => setReloadKey(k => k + 1) }
}

/** TRAK-808 (Kostas, 13 Dec): the age from which a player says "Can't make it" for themselves, whatever their academy's
 *  consent age. The database's trak_private.own_absence_age() says the same. */
export const OWN_ABSENCE_AGE = 13

/** TRAK-183, TRAK-808: from 13 a player says "Can't make it" for themselves, as a guardian does, once their consent is
 *  in place (no button that can only fail). No date of birth, or no answer yet: no. */
export function reportsOwnAbsence(status: { required?: boolean; age?: number | null } | null | undefined): boolean {
  return status?.required === false && status.age != null && status.age >= OWN_ABSENCE_AGE
}

/** Whether this player says "Can't make it" for themselves (reportsOwnAbsence). A failed check says no. */
export function useReportsOwnAbsence(userId: string | undefined): boolean {
  const consent = useQuery({
    queryKey: ['player', 'consent-status', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('my_consent_status' as never)
      if (error) throw error
      return data as { required?: boolean; age?: number | null } | null
    },
  })
  return reportsOwnAbsence(consent.data)
}

export function markEventOpened(userId: string, event: PlayerEvent) {
  const seen = readSeenSequences(userId)
  seen[event.id] = Math.max(seen[event.id] ?? 0, event.sequence)
  writeSeen(userId, seen)
  const snapshots = readSnapshots(userId)
  snapshots[event.id] = snapshotOf(event)
  writeSnapshots(userId, snapshots)
}

// ── What changed (TRAK-134) ─────────────────────────────────────────────────
// Per device, beside the sequences: the date, time and venue as this device
// first showed them, moved on when the event is opened. A changed event's page
// compares, so it can say "Moved: Sat 17 Oct → Sun 18 Oct" on that visit.

type EventSnapshot = { sequence: number; date: string; time: string | null; venue: string | null; startsAt?: string | null }

const snapshotKey = (userId: string) => `trak:event-snapshots:${userId}`
const snapshotOf = (e: PlayerEvent): EventSnapshot => ({ sequence: e.sequence, date: e.date, time: e.time, venue: e.venue, startsAt: e.startsAt })

function readSnapshots(userId: string): Record<string, EventSnapshot> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(snapshotKey(userId)) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, EventSnapshot>) : {}
  } catch {
    return {}
  }
}

function writeSnapshots(userId: string, snapshots: Record<string, EventSnapshot>) {
  try { localStorage.setItem(snapshotKey(userId), JSON.stringify(snapshots)) } catch { /* storage unavailable */ }
}

/** Keep the version shown, for events this device has no copy of yet; a held copy stays the old one. */
export function noteEventSnapshots(userId: string, events: PlayerEvent[]) {
  const snapshots = readSnapshots(userId)
  const fresh = events.filter(e => !snapshots[e.id])
  if (!fresh.length) return
  for (const e of fresh) snapshots[e.id] = snapshotOf(e)
  writeSnapshots(userId, snapshots)
}

/** This device's copy of a changed event, on this phone's clock; null when it hasn't changed since (or is cancelled). */
function copyBeforeChange(userId: string, event: PlayerEvent): EventSnapshot | null {
  const saved = readSnapshots(userId)[event.id]
  if (!saved || event.sequence <= saved.sequence || event.status === 'cancelled') return null
  // The old copy is read on this phone's clock now, so a phone that changed zone since never reads as a moved event.
  return saved.startsAt && saved.time
    ? { ...saved, ...phoneEventTime({ event_date: saved.date, start_time: saved.time, starts_at: saved.startsAt }) } : saved
}

/** TRAK-441: the day or the time moved since this device's copy (the family Events' "Time changed"). */
export function timeChangedSinceSeen(userId: string, event: PlayerEvent): boolean {
  const before = copyBeforeChange(userId, event)
  return !!before && (before.date !== event.date || before.time !== event.time)
}

/** What moved since this device's copy, one line each. Nothing for a cancellation (it says so itself). */
export function changesSinceSeen(userId: string, event: PlayerEvent): string[] {
  const before = copyBeforeChange(userId, event)
  if (!before) return []
  const lines: string[] = []
  const tbc = i18n.t('family:toBeConfirmed'), unset = i18n.t('family:notSet')
  if (before.date !== event.date) lines.push(i18n.t('family:changeMoved', { from: format(parseISO(before.date), 'EEE d MMM', { locale: dateLocale() }), to: eventDay(event) }))
  if (before.time !== event.time) lines.push(i18n.t('family:changeTime', { from: before.time ?? tbc, to: event.time ?? tbc }))
  if ((before.venue ?? '') !== (event.venue ?? '')) lines.push(i18n.t('family:changeVenue', { from: before.venue || unset, to: event.venue || unset }))
  return lines
}

// The bell's own baseline (parent and player): each event's sequence when the
// bell first listed it, so a later edit reads "Changed" and opening the event
// page never flips the title back to "New". Without storage every event reads "New".
export function readFirstSeen(key: string): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, number>) : {}
  } catch { return {} }
}

export function noteFirstSeen(key: string, events: PlayerEvent[]) {
  const seen = readFirstSeen(key)
  const fresh = events.filter(event => seen[event.id] === undefined)
  if (!fresh.length) return
  for (const event of fresh) seen[event.id] = event.sequence
  try { localStorage.setItem(key, JSON.stringify(seen)) } catch { /* storage unavailable */ }
  // TRAK-681 fix 11: the bell's first-seen list goes to the account too.
  noteSeenWrite(key)
}

export function isChanged(event: PlayerEvent, seen: Record<string, number>): boolean {
  if (event.status === 'cancelled') return false
  const baseline = seen[event.id]
  return baseline !== undefined && event.sequence > baseline
}
