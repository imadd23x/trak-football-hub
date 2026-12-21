import { StatusPill } from '@/components/trak/standard/StatusPill'
import { currentLanguage, i18n } from '@/lib/i18n'

/* TRAK-671 (coach–player rename 3/6, Makis's contract for P03): a changed event tells the player "Updated 12 Nov", the
   day the coach last changed it on the academy's clock, until they open it; it comes back after the next change. The
   player's week on Home says it in words (updatedWords); the event's page shows the badge. A parent's screens keep
   "Changed" (TRAK-134). */

const LOCALE = { en: 'en-GB', el: 'el-GR' } as const

/** "Updated 12 Nov" ("Ενημερώθηκε 12 Νοε"), on the academy's clock; just "Updated" when the day isn't known. */
export function updatedWords(at: string | null | undefined, timeZone?: string | null): string {
  const time = at ? Date.parse(at) : NaN
  if (Number.isNaN(time)) return i18n.t('common:updated')
  const options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
  const locale = LOCALE[currentLanguage() as keyof typeof LOCALE] ?? LOCALE.en
  let day: string
  try { day = new Intl.DateTimeFormat(locale, { ...options, ...(timeZone ? { timeZone } : {}) }).format(time) }
  catch { day = new Intl.DateTimeFormat(locale, options).format(time) }
  return i18n.t('common:updatedOn', { day })
}

export function UpdatedBadge({ at, timeZone }: { at: string | null | undefined; timeZone?: string | null }) {
  return <StatusPill tone="watch" size="sm">{updatedWords(at, timeZone)}</StatusPill>
}
