import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'
import { academyLine, eventDay, eventHeading, eventTime, meetText, type PlayerEvent } from '@/lib/player-events'
import { CANCELLED_COLOR } from '@/lib/coach-events'
import { KitAnnouncement } from '@/components/trak/kits/KitAnnouncement'
import { withAlpha } from '@/lib/with-alpha'
import { venueParts } from '@/lib/venue-link'
import { useTranslation } from '@/lib/i18n'

/**
 * Every detail of one event (TRAK-130), shared by the player's and the
 * parent's event pages (TRAK-131) so both show exactly the same thing.
 * Cancelled stays visible, with the coach's reason. Kit and the family note
 * show on every kind of event (TRAK-161).
 */
export function EventDetails({ event: e, changes = [], bare = false, heading = true, updated }: {
  event: PlayerEvent
  /** TRAK-441: under the match header, which already says who, the day, the time and the venue. */
  bare?: boolean
  /** TRAK-704: false in a pop-up whose own title names the event, so it isn't said twice (R9). */
  heading?: boolean
  /** TRAK-134: what moved since this device last saw it (changesSinceSeen). */
  changes?: string[]
  /** TRAK-671: the player's "Updated 12 Nov" beside the title, on the visit that saw the change. */
  updated?: ReactNode
}) {
  const { t } = useTranslation()
  const cancelled = e.status === 'cancelled'
  // TRAK-161: home or away sits on the venue line, "Olympiacos Stadium (Away)".
  const side = e.kind === 'match' && e.homeAway ? t(e.homeAway === 'home' ? 'events:placeHome' : 'events:placeAway') : null
  // TRAK-225: a pasted Maps link opens that place; the row shows the name without it.
  const place = e.venue ? venueParts(e.venue) : null
  const venueText = place?.text || null
  const venue = venueText && side ? `${venueText} (${side})` : venueText ?? side
  // Imad, 23 Oct: "20:00 (19:00 Athens time)": this phone's clock, with the academy's only when they differ.
  const academy = academyLine(e)
  const rows: [string, string][] = [
    ...(bare ? [] : [[t('family:evDate'), eventDay(e)], [t('family:evTime'), `${eventTime(e)}${e.time && e.endTime ? `–${e.endTime}` : ''}${academy && e.time ? ` (${academy})` : ''}`]] as [string, string][]),
    ...(e.meetTime ? [[t('events:rowMeet'), meetText(e, e.meetTime)] as [string, string]] : []),
    ...(venue && !bare ? [[t('family:evVenue'), venue] as [string, string]] : []),
    ...(e.kit && !e.kitSnapshot ? [[t('events:rowKit'), e.kit] as [string, string]] : []),
    ...(e.familyNote ? [[t('family:evNotes'), e.familyNote] as [string, string]] : []),
  ]
  return (
    <div className="space-y-4">
      {!bare && (heading || updated) && <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {heading && <h1 className={`text-[22px] font-medium ${cancelled ? 'line-through text-ink-2' : 'text-ink'}`}>{eventHeading(e)}</h1>}
        {updated}
      </div>}
      {changes.length > 0 && (
        <div role="status" aria-label={t('family:evWhatChanged')} className="rounded-2xl px-4 py-3 border border-primary/40">
          <p className="text-[13px] font-semibold text-primary">{t('family:evChangedSince')}</p>
          <ul className="mt-1 space-y-1">
            {changes.map(line => <li key={line} className="text-[13px] text-ink">{line}</li>)}
          </ul>
        </div>
      )}
      {cancelled && (
        <div className="rounded-2xl px-4 py-3" style={{ border: `1px solid ${withAlpha(CANCELLED_COLOR, 0.5)}` }}>
          <p className="text-[13px] font-semibold text-danger">{t('family:evCancelled')}</p>
          {e.cancelReason && <p className="text-[13px] text-ink-2 mt-1">{e.cancelReason}</p>}
        </div>
      )}
      {rows.length > 0 &&
      <ul aria-label={t('family:evDetails')} className="rounded-2xl divide-y divide-line"
        style={{ background: 'rgb(var(--t-surface))', border: '1px solid rgb(var(--t-line))' }}>
        {rows.map(([label, value]) => (
          <li key={label} className="flex justify-between gap-4 px-4 py-3 text-[13px]">
            <span className="text-ink-3">{label}</span>
            <span className="text-ink text-right">{value}</span>
          </li>
        ))}
      </ul>}
      {place && !cancelled && (
        <a href={place.mapsUrl} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[13px] text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary rounded-md">
          <MapPin size={14} aria-hidden="true" />{t('events:openInMaps')}
        </a>
      )}
      {e.kitSnapshot && <KitAnnouncement kit={e.kitSnapshot.design} slot={e.kitSnapshot.slot} />}
    </div>
  )
}
