import { StatusPill } from '@/components/trak/standard/StatusPill'
import { ChevronRight, CircleCheck, CircleX } from 'lucide-react'
import { DetailLink } from '@/components/player/DetailOverList'
import { CantMakeItButton, UndoCantMakeIt, closed } from '@/components/parent/CantMakeIt'
import { CANCELLED_COLOR, PINE_EVENT_COLOR } from '@/lib/coach-events'
import { absenceReasonWord } from '@/lib/absence-reasons'
import { lineName } from '@/lib/games/formations'
import { lineWord } from '@/lib/position-words'
import { eventHeading, type PlayerEvent } from '@/lib/player-events'
import { venueName } from '@/lib/venue-link'
import { i18n, useTranslation } from '@/lib/i18n'

/* TRAK-728 (Player look 5/15, index TRAK-723): one event as a row of a fixture list, in the player look. The start in
   kit lettering beside a bar in its kind's colour; the title and the place, or for a match "vs"/"at" the opponent, then
   home or away and the meeting time. Under it, the player's place in a match (orange "you", L4) and their answer:
   "You're going" with Can't make it, or "You can't make it" with the reason and Undo. Below the academy's consent age
   (`self` false) the answer shows without its buttons. A cancelled event is struck through, says Cancelled and has no
   answer. The row opens the event's pop-up (R6). Home shows the same row (slice 13). */

/** The player's answer on an event: going (null), can't make it with its reason ('' for none), or not known yet. */
export type Absence = string | null | undefined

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
  const cancelled = event.status === 'cancelled'
  const match = event.kind === 'match' && !!event.opponent
  const title = match
    ? event.homeAway === 'away' ? t('common:atOpponent', { opponent: event.opponent }) : t('coachSchedule:vsOpponent', { opponent: event.opponent })
    : eventHeading(event)
  const where = venueName(event.venue)
  const side = event.homeAway && t(`coachSchedule:${event.homeAway}`)
  const sub = match
    ? side && event.meetTime ? t('common:sideMeet', { side, time: event.meetTime }) : side || where
    : where
  const colour = cancelled ? CANCELLED_COLOR : PINE_EVENT_COLOR[event.kind === 'tournament' ? 'match' : event.kind]
  const answer = !cancelled && !closed(event) && absence !== undefined
  const reason = absence ? absenceReasonWord(absence) : null

  return <article aria-label={title} className="overflow-hidden rounded-2xl border border-line bg-surface">
    <DetailLink to={to} className="flex min-h-[64px] items-center gap-3 px-4 py-3 text-left hover:bg-raised focus-visible:bg-raised">
      <span aria-hidden="true" className="w-1 self-stretch rounded-full" style={{ background: colour }} />
      {/* Kit lettering's digits differ in width: a fixed box keeps the titles in line. */}
      <span className={`font-kit w-[4.75rem] flex-none kit-row leading-none text-ink ${cancelled ? 'line-through text-ink-3' : ''}`}>
        {event.time ?? '–'}
      </span>
      <span className="grid min-w-0 flex-1">
        <span className={`truncate text-body font-medium ${cancelled ? 'text-ink-3 line-through' : 'text-ink'}`}>{title}</span>
        {sub && <span className="truncate text-caption text-ink-3">{sub}</span>}
      </span>
      {cancelled ? <StatusPill tone="risk" size="sm">{t('coachHome:noteCancelled')}</StatusPill>
        : updated && <StatusPill tone="watch" size="sm">{updated}</StatusPill>}
      <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
    </DetailLink>
    {!cancelled && <Place role={role} slot={slot} />}
    {answer && <div className="flex min-h-[52px] items-center justify-between gap-3 border-t border-line px-4 py-2">
      {absence === null
        ? <span className="flex items-center gap-2 text-caption text-ink">
          <CircleCheck size={16} aria-hidden="true" className="flex-none text-success" />{t('common:youreGoing')}
        </span>
        : <span className="flex items-center gap-2 text-caption text-ink">
          <CircleX size={16} aria-hidden="true" className="flex-none text-danger" />
          {reason ? t('common:youCantMakeItWhy', { reason: reason.toLocaleLowerCase() }) : t('common:youCantMakeIt')}
        </span>}
      {self && (absence === null
        ? <CantMakeItButton event={event} child={{ id: childId, name: 'you' }} self />
        : <UndoCantMakeIt event={event} child={{ id: childId }} label={t('common:undoAnswer')} />)}
    </div>}
  </article>
}

/** The player's place in a match, in words: starting (with the line, when the line-up is shared) or on the bench.
 *  Null for anything else. Also the event pop-up's (TRAK-729). */
export function placeWords(role?: string, slot?: { formation: string; slot: number }) {
  if (role === 'bench') return i18n.t('common:you_bench')
  if (role !== 'starter') return null
  return slot ? i18n.t('common:youreStartingAs', { line: lineWord(lineName(slot.formation, slot.slot)).toLocaleLowerCase() }) : i18n.t('common:youreStarting')
}

/** Starting or on the bench. TRAK-967 (Mist): a starter's place is good, the bench a plain fact. */
export function YouPill({ role, children }: { role?: string; children: string }) {
  return <StatusPill tone={role === 'starter' ? 'good' : 'fact'}>{children}</StatusPill>
}

/** A match's place for this player: starting or on the bench in orange, "Not in the squad" quiet. Nothing before the
 *  coach shares the plan. */
function Place({ role, slot }: { role?: string; slot?: { formation: string; slot: number } }) {
  const { t } = useTranslation()
  if (role === 'not_selected') return <p className="m-0 px-4 pb-3 text-caption text-ink-3">{t('common:you_not_selected')}</p>
  const words = placeWords(role, slot)
  return words ? <p className="m-0 px-4 pb-3"><YouPill role={role}>{words}</YouPill></p> : null
}
