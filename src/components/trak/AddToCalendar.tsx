import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { format } from 'date-fns'
import { dateLocale, i18n, useTranslation } from '@/lib/i18n'
import { isGuardianCreatedChild } from '@/lib/child-login'
import { relativeLabel } from '@/lib/alert-read-state'
import {
  CALENDAR_APP_LABEL, calendarApps, createCalendarLink, feedLinks, fetchCalendarLink, startCalendarHandoff,
  revokeCalendarLink, type CalendarApp, type FeedLinks,
} from '@/lib/calendar-link'

/* TRAK-133 (J8.10): "Add Trak to my calendar" in one tap: a card on Home
   after setup, and Settings → Calendar. A person's link is shown only once
   and they have one (TRAK-132), so a link is made only on a tap, never when a
   screen opens, and one link serves every app tapped in this visit. */

const font = { fontFamily: 'var(--t-font)' }
// A guardian-created child login has no mailbox, and change emails skip it
// (TRAK-135), so it's never promised one (Kostas, #286).
// TRAK-494 (Kostas, 20 Nov): one short line for everyone.
const howItWorks = (_childLogin: boolean) => i18n.t('family:calHowItWorks')
// TRAK-411: a player reads Greek in the informal σου, a parent in the formal σας; English is the same for both.
const useWho = () => (useAuth().profile?.role === 'player' ? 'you' : 'parent')

const statusKey = (userId: string | undefined) => ['calendar-link', userId]

/** TRAK-441 slice 6: also Profile's Calendar row ("In your calendar"). */
export function useCalendarLinkStatus(wanted = true) {
  const { user } = useAuth()
  return useQuery({
    queryKey: statusKey(user?.id),
    queryFn: fetchCalendarLink,
    enabled: !!user && wanted,
    networkMode: 'always',
  })
}

/** The buttons, the device's own calendar first. Makes the link on the first tap only. */
function AddToCalendarButtons({ onAdded, compact = false }: { onAdded?: () => void, compact?: boolean }) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const who = useWho()
  const queryClient = useQueryClient()
  const links = useRef<FeedLinks | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  // TRAK-228: the browser blocked the calendar's tab; a link to tap instead.
  const [blocked, setBlocked] = useState<{ url: string; label: string } | null>(null)
  // Compact (the Home card): the device's own calendar, the rest on request.
  const [showOthers, setShowOthers] = useState(!compact)
  const [first, ...others] = calendarApps(typeof navigator === 'undefined' ? '' : navigator.userAgent)

  async function linksForThisVisit(): Promise<FeedLinks | null> {
    if (links.current) return links.current
    try {
      links.current = feedLinks(await createCalendarLink())
      void queryClient.invalidateQueries({ queryKey: statusKey(user?.id) })
      return links.current
    } catch {
      setError(t(`family:calLinkFailed_${who}`))
      return null
    }
  }

  // TRAK-228: Apple's link opens the Calendar app; the others are web pages,
  // opened in their own tab so Trak stays open.
  async function add(pick: (l: FeedLinks) => string, label: string, web: boolean) {
    if (busy) return
    const handoff = startCalendarHandoff(web)
    setBusy(true)
    setError(null)
    setBlocked(null)
    const l = await linksForThisVisit()
    setBusy(false)
    if (!l) { handoff.cancel(); return }
    const url = pick(l)
    if (!handoff.go(url)) { setBlocked({ url, label }); return }
    onAdded?.()
  }

  async function copy() {
    if (busy) return
    setBusy(true)
    setError(null)
    const l = await linksForThisVisit()
    setBusy(false)
    if (!l) return
    try {
      await navigator.clipboard.writeText(l.copy)
      setCopied(true)
      onAdded?.()
    } catch {
      setError(t(`family:calCopyFailed_${who}`))
    }
  }

  // TRAK-855 (P13b): the other calendars are white buttons with a thin line, as Settings' other secondary buttons, not grey fills.
  const quiet = { background: 'rgb(var(--t-surface))', border: '1px solid rgb(var(--t-line))', color: 'rgb(var(--t-ink))' }
  const button = (app: CalendarApp, primary = false) => (
    <button key={app} type="button" disabled={busy} onClick={() => void add(l => l[app], CALENDAR_APP_LABEL[app], app !== 'apple')}
      className="w-full py-3 rounded-xl text-[14px] font-medium disabled:opacity-60"
      style={{ ...font, ...(primary ? { background: 'rgb(var(--t-brand))', color: 'rgb(var(--t-on-brand))' } : quiet) }}>
      {t('family:calAddTo', { app: CALENDAR_APP_LABEL[app] })}
    </button>
  )

  return (
    <div className="space-y-2">
      {button(first, true)}
      {!showOthers ? (
        <button type="button" onClick={() => setShowOthers(true)}
          className="w-full py-2 text-[13px] text-ink-2" style={font}>{t('family:calOther')}</button>
      ) : <>
      <p className="pt-1 text-[11px] text-ink-3" style={font}>{t('family:calOther')}</p>
      {others.map(app => button(app))}
      <button type="button" disabled={busy} onClick={() => void add(l => l.outlookWork, 'Outlook', true)}
        className="w-full py-2.5 rounded-xl text-[13px] disabled:opacity-60"
        style={{ ...font, ...quiet }}>
        {t('family:calOutlookWork')}
      </button>
      <button type="button" disabled={busy} onClick={() => void copy()}
        className="w-full py-2.5 text-[13px] text-ink-2 disabled:opacity-60" style={font}>
        {copied ? t('family:calCopied') : t('family:calCopy')}
      </button>
      </>}
      {blocked && <p className="text-[12px] text-ink-2" style={font}>
        {t(`family:calBlocked_${who}`)}{' '}
        <a href={blocked.url} target="_blank" rel="noopener noreferrer" onClick={() => onAdded?.()}
          className="font-medium text-brand underline">{t('family:calOpen', { app: blocked.label })}</a>
      </p>}
      {error && <p role="alert" className="text-[12px] text-danger" style={font}>{error}</p>}
    </div>
  )
}

/** "Last synced 2h ago", "Last synced yesterday", or that no calendar has asked yet. */
function syncedText(lastFetchedAt: string | null, look = false): string {
  if (!lastFetchedAt) return i18n.t(look ? 'family:calSyncedNeverLook' : 'family:calSyncedNever')
  const label = relativeLabel(lastFetchedAt)
  const ago = /^(\d+)([mh])$/.exec(label)
  if (ago) return i18n.t(ago[2] === 'm' ? 'family:calSyncedMinutes' : 'family:calSyncedHours', { count: Number(ago[1]) })
  if (label === 'Just now') return i18n.t('family:calSyncedJustNow')
  if (label === 'Yesterday') return i18n.t('family:calSyncedYesterday')
  return i18n.t('family:calSyncedOn', { day: format(new Date(lastFetchedAt), 'd MMM', { locale: dateLocale() }) })
}

/** Settings → Calendar, for players and parents. TRAK-765: `look`, a player's Profile › Calendar page in the player look:
 *  the same status, buttons and new link, with "Get a new link" as a row of its own (a line and its New link button). */
export function CalendarSettings({ look = false }: { look?: boolean }) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const who = useWho()
  const queryClient = useQueryClient()
  const status = useCalendarLinkStatus()
  const [revoking, setRevoking] = useState(false)
  const [revoked, setRevoked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A new set of buttons after "Get a new link": the old visit's link is gone.
  const [visit, setVisit] = useState(0)

  async function newLink() {
    setRevoking(true)
    setError(null)
    try {
      await revokeCalendarLink()
      setRevoked(true)
      setVisit(v => v + 1)
      await queryClient.invalidateQueries({ queryKey: statusKey(user?.id) })
    } catch {
      setError(t(`family:calRevokeFailed_${who}`))
    } finally {
      setRevoking(false)
    }
  }

  if (look) return <div className="grid gap-4">
    <p role="status" className="m-0 text-[15px] text-ink">
      {status.isPending ? t('family:calChecking')
        : status.isError ? t('family:calCheckFailed')
          : `${status.data ? syncedText(status.data.lastFetchedAt, true) : t('family:calNotAdded')}.`}
    </p>
    {revoked && <p role="status" className="m-0 text-sm text-ink-2">{t(`family:calOldGone_${who}`)}</p>}
    <AddToCalendarButtons key={visit} />
    {status.data && <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4">
      <span className="grid flex-1 gap-0.5">
        <span className="text-[15px] text-ink">{t('family:calGetNew')}</span>
        <span className="text-sm text-ink-3">{t('family:calGetNewHint')}</span>
      </span>
      <button type="button" disabled={revoking} onClick={() => void newLink()}
        className="min-h-9 flex-none rounded-full border border-line px-4 text-sm font-medium text-ink hover:bg-raised disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-primary">
        {t('family:calNewLink')}
      </button>
    </div>}
    {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}
  </div>

  return (
    <div className="py-3.5 space-y-3">
      <p className="text-[13px] text-ink" style={font}>
        {status.isPending ? t('family:calChecking')
          : status.isError ? t('family:calCheckFailed')
            : status.data ? syncedText(status.data.lastFetchedAt) : t('family:calNotAdded')}
      </p>
      <p className="text-[12px] text-ink-2 leading-relaxed" style={font}>{howItWorks(isGuardianCreatedChild(user))}</p>
      {status.data && !revoked && (
        <p className="text-[12px] text-ink-2 leading-relaxed" style={font}>
          {t(`family:calAgainWarn_${who}`)}
        </p>
      )}
      {revoked && <p role="status" className="text-[12px] text-ink-2" style={font}>
        {t(`family:calOldGone_${who}`)}
      </p>}
      <AddToCalendarButtons key={visit} />
      {status.data && (
        <button type="button" disabled={revoking} onClick={() => void newLink()}
          className="w-full py-2.5 text-[13px] disabled:opacity-60" style={{ ...font, color: 'rgb(var(--t-danger))' }}>
          {t('family:calGetNew')}
        </button>
      )}
      {error && <p role="alert" className="text-[12px] text-danger" style={font}>{error}</p>}
    </div>
  )
}

const skipKey = (userId: string) => `trak:calendar-prompt-skipped:${userId}`
function readSkipped(userId: string): boolean {
  try { return localStorage.getItem(skipKey(userId)) === '1' } catch { return false }
}
function writeSkipped(userId: string) {
  try { localStorage.setItem(skipKey(userId), '1') } catch { /* storage unavailable */ }
}

/** The card on Home after setup: shown once there are events to see and no calendar added yet. */
export function CalendarHomePrompt({ hasEvents }: { hasEvents: boolean }) {
  const { user } = useAuth()
  const { t } = useTranslation()
  const who = useWho()
  const [hidden, setHidden] = useState(() => (user ? readSkipped(user.id) : false))
  // Ask about the link only when the card could show: no request on a Home with no events.
  const status = useCalendarLinkStatus(hasEvents && !hidden)
  // No events yet, a calendar already added, or the read failed: say nothing.
  if (!user || !hasEvents || hidden || !status.isSuccess || status.data) return null

  const hide = () => { writeSkipped(user.id); setHidden(true) }
  return (
    // TRAK-855: a white card with a thin line, as Home's others (it was a pine-tinted box).
    <section aria-label={t(`family:calPrompt_${who}`)} className="rounded-2xl border border-line bg-surface p-4 my-4 space-y-3">
      <div className="flex items-center gap-2">
        <CalendarPlus size={16} color="rgb(var(--t-brand))" aria-hidden="true" />
        <p className="text-[14px] font-medium text-ink" style={font}>{t(`family:calPrompt_${who}`)}</p>
      </div>
      <p className="text-[12px] text-ink-2 leading-relaxed" style={font}>{howItWorks(isGuardianCreatedChild(user))}</p>
      <AddToCalendarButtons onAdded={hide} compact />
      <button type="button" onClick={hide} className="w-full py-2 text-[13px] text-ink-2" style={font}>{t('coachSchedule:notNow')}</button>
    </section>
  )
}
