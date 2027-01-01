import { StatusPill } from '@/components/trak/standard/StatusPill'
import { EventRow as SharedRow, type OpenProps } from '@/components/trak/standard/EventRow'
import { DetailLink } from '@/components/player/DetailOverList'
import { CantMakeItButton, UndoCantMakeIt, closed } from '@/components/parent/CantMakeIt'
import { absenceReasonWord } from '@/lib/absence-reasons'
import { eventName } from '@/lib/event-title'
import { lineName } from '@/lib/games/formations'
import { lineWord } from '@/lib/position-words'
import type { PlayerEvent } from '@/lib/player-events'
import { weekdayDayMonth } from '@/lib/squad/format'
import { venueName } from '@/lib/venue-link'
import { i18n, useTranslation } from '@/lib/i18n'
import type { ReactNode } from 'react'

/* TRAK-728 (Player look 5/15), then TRAK-989 (Imad, 23 Dec): a family's events in the shared event row. A player's and a
   parent's rows are the same: the day, the time, the name (a match: "vs" the opponent) and the place, or home or away
   where the match has no place. Home or away with a place, and the meeting time, are in the event's pop-up. The last
   part is the reader's: what changed, the child's place in a match, and their answer. */

/** The part of a family's row that a player and a parent share. */
export function FamilyEventRow({ event, open, status, action }: {
  event: PlayerEvent
  open: (props: OpenProps) => ReactNode
  status?: ReactNode
  action?: ReactNode
}) {
  const { t } = useTranslation()
  const cancelled = event.status === 'cancelled'
  return <SharedRow kind={event.kind} day={weekdayDayMonth(event.date)} time={event.time ?? null} name={eventName(event)} cancelled={cancelled}
    sub={venueName(event.venue) || (event.homeAway ? t(`coachSchedule:${event.homeAway}`) : undefined)} open={open}
    status={cancelled ? <StatusPill tone="risk" size="sm">{t('coachHome:noteCancelled')}</StatusPill> : status} action={cancelled ? undefined : action} />
}

/** The player's answer on an event: going (null), can't make it with its reason ('' for none), or not known yet. */
export type Absence = string | null | undefined

/** "You can't make it", with its reason when there is one. */
export function absentWords(absence: string | null) {
  const reason = absence ? absenceReasonWord(absence) : null
  return reason ? i18n.t('common:youCantMakeItWhy', { reason: reason.toLocaleLowerCase() }) : i18n.t('common:youCantMakeIt')
}

/** A player's event. The answer: Can't make it while they are going; once they can't, that with its reason and Undo.
 *  Below the academy's consent age (`self` false) the answer is words alone. */
export function EventRow({ event, to, childId, self, absence, role, slot, updated }: {
  event: PlayerEvent
  /** The event's own link: its pop-up over the list. */
  to: string
  childId: string
  /** At or above the academy's consent age: the player answers for themselves (TRAK-183). */
  self: boolean
  absence: Absence
  /** The player's place in a match whose plan is shared: starter, bench or not_selected. */
  role?: string
  /** Where they start, when the line-up is shared. */
  slot?: { formation: string; slot: number }
  /** "Updated 3 Dec", when the coach changed it since the player last saw it. */
  updated?: string
}) {
  const { t } = useTranslation()
  const answer = !closed(event) && absence !== undefined
  const place = role === 'not_selected' ? t('common:you_not_selected') : placeWords(role, slot)
  const said = !answer ? null : absence !== null ? absentWords(absence)
    : self ? null : t('common:youreGoing')
  return <FamilyEventRow event={event} open={props => <DetailLink to={to} {...props} />}
    status={(updated || place || said) && <>
      {updated && <StatusPill tone="watch" size="sm">{updated}</StatusPill>}
      {place && <YouPill role={role} size="sm">{place}</YouPill>}
      {said && <StatusPill tone="fact" size="sm">{said}</StatusPill>}
    </>}
    action={answer && self && (absence === null
      ? <CantMakeItButton event={event} child={{ id: childId, name: 'you' }} self />
      : <UndoCantMakeIt event={event} child={{ id: childId }} label={t('common:undoAnswer')} />)} />
}

/** The player's place in a match, in words: starting (with the line, when the line-up is shared) or on the bench.
 *  Null for anything else. Also the event pop-up's (TRAK-729). */
export function placeWords(role?: string, slot?: { formation: string; slot: number }) {
  if (role === 'bench') return i18n.t('common:you_bench')
  if (role !== 'starter') return null
  return slot ? i18n.t('common:youreStartingAs', { line: lineWord(lineName(slot.formation, slot.slot)).toLocaleLowerCase() }) : i18n.t('common:youreStarting')
}

/** Starting or on the bench. TRAK-967 (Mist): a starter's place is good, the bench a plain fact. */
export function YouPill({ role, size, children }: { role?: string; size?: 'sm' | 'md'; children: string }) {
  return <StatusPill tone={role === 'starter' ? 'good' : 'fact'} size={size}>{children}</StatusPill>
}
