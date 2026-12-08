import { format } from 'date-fns'
import { dateLocale, i18n } from '@/lib/i18n'
import { noteSeenWrite } from '@/lib/seen-marks'

/**
 * TRAK-163: the bell's read state (parent and player) on this device.
 *
 * - `key` is the old parent bell's seen time (TRAK-74, same key): alerts from
 *   before it count as read, so nothing reads as new again after this change.
 *   Nothing writes it any more.
 * - `key:read` holds alerts marked read or unread (one by one or all at once).
 * - `key:dismissed` holds alerts they dismissed.
 *
 * An alert is identified with its date, so an event the coach changes later
 * comes back as unread. Without storage (private mode) everything simply
 * reads as unread, as before. TRAK-681 fix 11: the read and dismissed marks are also
 * saved on the account (seen-marks.ts), so another device shows the same.
 */
export interface DatedAlert { id: string; date: string | null }

export interface BellState {
  seen: number
  overrides: Record<string, boolean>
  dismissed: Set<string>
}

const time = (date: string | null) => Date.parse(date ?? '') || 0
export const alertKey = (alert: DatedAlert) => `${alert.id}@${alert.date ?? ''}`

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch { return fallback }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* storage unavailable */ }
  // TRAK-681 fix 11: and to the account.
  noteSeenWrite(key)
}

export function readBellState(key: string): BellState {
  const overrides = readJson<Record<string, boolean>>(`${key}:read`, {})
  const dismissed = readJson<string[]>(`${key}:dismissed`, [])
  return {
    seen: Number(readJson<number>(key, 0)) || 0,
    overrides: overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {},
    dismissed: new Set(Array.isArray(dismissed) ? dismissed : []),
  }
}

export function isAlertRead(alert: DatedAlert, state: BellState): boolean {
  return state.overrides[alertKey(alert)] ?? time(alert.date) <= state.seen
}

export function setAlertRead(key: string, alert: DatedAlert, read: boolean) {
  const { overrides } = readBellState(key)
  write(`${key}:read`, JSON.stringify({ ...overrides, [alertKey(alert)]: read }))
}

export function dismissAlert(key: string, alert: DatedAlert) {
  const { dismissed } = readBellState(key)
  write(`${key}:dismissed`, JSON.stringify([...dismissed, alertKey(alert)]))
}

/** "Just now", "45m", "5h", "Yesterday", then "3 Oct": when the alert came, never a second event date (TRAK-160). */
export function relativeLabel(date: string | null, now: Date = new Date()): string {
  const at = time(date)
  if (!at) return ''
  const minutes = Math.floor((now.getTime() - at) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m`
  if (minutes < 24 * 60 && new Date(at).toDateString() === now.toDateString()) return `${Math.floor(minutes / 60)}h`
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (new Date(at).toDateString() === yesterday.toDateString()) return 'Yesterday'
  return format(at, 'd MMM')
}

/** "Updated 5h ago.", "Updated yesterday.": the coach changed an event after publishing (TRAK-152 counts each change). */
export function updatedNote(event: { sequence?: number | null; updatedAt?: string | null; status?: string }): string | null {
  if (!event.sequence || !event.updatedAt || event.status === 'cancelled') return null
  const when = relativeLabel(event.updatedAt)
  if (!when) return null
  // TRAK-411: in the language showing (English as before).
  const ago = /^(\d+)([mh])$/.exec(when)
  if (ago) return i18n.t(ago[2] === 'm' ? 'common:updatedMinutes' : 'common:updatedHours', { count: Number(ago[1]) })
  if (when === 'Just now') return i18n.t('common:updatedJustNow')
  if (when === 'Yesterday') return i18n.t('common:updatedYesterday')
  return i18n.t('common:updatedDayNote', { day: format(new Date(event.updatedAt), 'd MMM', { locale: dateLocale() }) })
}

/** relativeLabel as shown: "Just now", "5m", "2h", "Yesterday", "6 Dec", in the language showing (TRAK-411). */
export function relativeWord(date: string | null, now: Date = new Date()): string {
  const when = relativeLabel(date, now)
  const ago = /^(\d+)([mh])$/.exec(when)
  if (ago) return i18n.t(ago[2] === 'm' ? 'common:agoMinutes' : 'common:agoHours', { n: ago[1] })
  if (when === 'Just now') return i18n.t('common:agoJustNow')
  if (when === 'Yesterday') return i18n.t('common:agoYesterday')
  return when && date ? format(new Date(date), 'd MMM', { locale: dateLocale() }) : when
}
