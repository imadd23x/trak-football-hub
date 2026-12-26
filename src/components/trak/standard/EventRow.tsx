import { useId, type ReactNode } from 'react'
import { CANCELLED_COLOR } from '@/lib/coach-events'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CARD_EDGE } from './SectionCard'

/* TRAK-989 (Imad, 23 Dec): a training, a match or another event in a list, on every role: the kind's colour bar, the
   day, the time in kit lettering, the name, then the place or the squad. A role adds only its last part, on the right:
   `status` (its pills) and `action` (its buttons). In a row narrower than 480 px that part goes under the name, so a
   long name and a long place keep their room. */

export type EventRowKind = 'training' | 'match' | 'tournament' | 'other'
/** The bars' colours: a player's look sets its own shade (--t-event-*); elsewhere it is the Light look's. */
const BAR: Record<EventRowKind, string> = {
  training: 'rgb(var(--t-event-training, 77 140 15))', match: 'rgb(var(--t-event-match, 105 21 194))',
  tournament: 'rgb(var(--t-event-match, 105 21 194))', other: 'rgb(var(--t-event-other, 11 127 124))',
}

/** The bar's colour in words, for a screen reader. */
const WORD = { training: 'coachSchedule:kindTraining', match: 'coachSchedule:kindMatch', tournament: 'coachSchedule:kindTournament', other: 'coachSchedule:kindOther' } as const

/** The panel a list of event rows sits in (the <ul>, each row in an <li>). */
export const EVENT_LIST = `m-0 grid list-none divide-y divide-line/60 overflow-hidden ${CARD_EDGE} p-0`

/** TRAK-863 (Pen): an event's day, small, over its time in kit lettering (a shirt number's lettering). Kit digits differ
 *  in width, so the column is fixed and the names beside it line up. No time yet: a dash.
 *  TRAK-865: the longest day in English or Greek ("Παρ 27 Μαρ", "Wed 27 May") is 74 px at a phone's 13 px and 86 px at a
 *  laptop's 15 px, so the column is 76 px, and 88 px on a laptop. */
export function RowWhen({ id, day, time, off = false }: { id?: string; day: string; time: string | null; off?: boolean }) {
  // The space is for a screen reader and a test that read the two as one.
  return <span id={id} className="grid w-[4.75rem] flex-none gap-1 laptop:w-[5.5rem]">
    <span className="truncate text-meta text-ink-2">{day}</span>
    <span className={cn('font-kit kit-row leading-none', off ? 'text-ink-3 line-through' : 'text-ink')}>{time ?? '–'}</span>
  </span>
}

/** What `open` gets: spread it on the link or button that opens the event. It covers the whole row. */
export type OpenProps = { className: string; children: ReactNode; 'aria-labelledby': string; 'data-cover': '' }

/* The name's link covers the row (its ::after); the row's own buttons and links sit above it. */
const COVER = "block max-w-full text-left focus-visible:outline-none focus-visible:ring-0 after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-primary"
const ABOVE = '[&_:is(a,button)]:relative [&_:is(a,button)]:z-10'

export function EventRow({ kind, day, time, name, sub, cancelled = false, open, status, action, children }: {
  kind: EventRowKind
  day: string
  time: string | null
  name: string
  /** The place, or the squad. */
  sub?: ReactNode
  cancelled?: boolean
  open?: (props: OpenProps) => ReactNode
  /** The role's last part: where the event stands, in pills. */
  status?: ReactNode
  /** The role's last part: its buttons. */
  action?: ReactNode
  /** Under the row, across it: a coach's steps for the event. */
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const id = useId()
  const [when, title, where, state] = ['when', 'name', 'where', 'state'].map(part => `${id}-${part}`)
  const words = <p id={title} className={cn('m-0 break-words text-body font-medium', cancelled ? 'text-ink-3 line-through' : 'text-ink')}>{name}</p>
  return <article aria-labelledby={title} data-press="" className="relative [container-type:inline-size] transition-colors hover:bg-raised/60">
    <div className="flex flex-wrap items-center gap-3 p-4 pl-7">
      <span aria-hidden="true" data-kind={kind} className="absolute inset-y-4 left-3.5 w-[3px] rounded-sm"
        style={{ background: cancelled ? CANCELLED_COLOR : BAR[kind] }} />
      <RowWhen id={when} day={day} time={time} off={cancelled} />
      <div className="grid min-w-0 flex-1">
        {open ? open({ className: COVER, children: words, 'data-cover': '', 'aria-labelledby': [when, title, sub && where, status && state].filter(Boolean).join(' ') }) : words}
        {/* TRAK-508: no kind word on screen; the bar says it. A screen reader still hears it. */}
        <span className="sr-only">{t(WORD[kind])}</span>
        {sub && <span id={where} className={cn('min-w-0 break-words text-meta text-ink-2', ABOVE)}>{sub}</span>}
      </div>
      {(status || action) && <span className={cn(
        'flex w-full flex-wrap items-center gap-2 pl-[5.5rem] laptop:pl-[6.25rem]',
        '[@container_(min-width:480px)]:w-auto [@container_(min-width:480px)]:max-w-[50%] [@container_(min-width:480px)]:justify-end [@container_(min-width:480px)]:pl-0', ABOVE)}>
        {status && <span id={state} className="contents">{status}</span>}
        {action}
      </span>}
      {children && <div className={cn('grid w-full gap-3', ABOVE)}>{children}</div>}
    </div>
  </article>
}
