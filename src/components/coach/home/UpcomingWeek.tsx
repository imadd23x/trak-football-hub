import { Link } from 'react-router-dom'
import { addDays, format } from 'date-fns'
import { Check, ChevronRight } from 'lucide-react'
import { gameTitle } from '@/components/coach/games/useGames'
import { BoneList, Outline } from '@/components/coach/Outline'
import { useEventTodos } from '@/components/coach/EventTodo'
import { DONE, FOCUS, LIST, MORE, RowWhen } from '@/components/coach/pitch-ready'
import { EVENT_COLOR, type EventRow } from '@/lib/coach-events'
import { squadName } from '@/lib/coach-week'
import { eventPagePath } from '@/lib/event-edit'
import { phoneEventTime } from '@/lib/event-time'
import { evalDay } from '@/lib/evaluation'
import { shownTitle } from '@/lib/event-title'
import { weekStatus, type WeekStatus } from '@/lib/home-todos'
import { useTranslation } from '@/lib/i18n'
import { weekdayDayMonth } from '@/lib/squad/format'
import type { UpcomingEvent, UpcomingOther } from './useHomeTodos'

/* TRAK-611 (New Home 5/8): what's coming, in the week strip's place on Home (Events keeps the strip). Today's trainings
   and matches are in To-do. TRAK-625: the coach's Other events from today.
   TRAK-922 (Imad, 19 Dec): "Next 7 days" is one list, soonest first. Each row: the day over the time, a thin bar in the
   kind's colour, the name, the squad and kind, and where its plan is, in words (TRAK-915: no box; "No plan" dark and
   bold, as everything that waits on the coach). The whole row opens the event's page; its next step is there. An Other
   event's Add to To-do is on its page too (TRAK-709); here it says In To-do (from its day) or Done once it's in. */

type Row = { row: EventRow; status: WeekStatus | 'inTodo' | 'todoDone' | null; today: boolean; from?: string }

const ROW = `flex items-center gap-3 p-4 transition-colors hover:bg-raised/60 laptop:gap-4 laptop:px-5 ${FOCUS} focus-visible:ring-inset`
const KIND = { match: 'coachSchedule:kindMatch', training: 'coachSchedule:kindTraining', other: 'coachSchedule:kindOther' } as const
const WORD = {
  ready: 'coachHome:weekReady', draft: 'coachHome:stateDraft', noPlan: 'coachMatches:statePlan',
  logistics: 'coachMatches:stateLogistics', changes: 'coachMatches:stateChanges', inTodo: 'coachHome:upcomingInTodo',
  todoDone: 'coachHome:todoDoneWord',
} as const
/** TRAK-915's words, no box: Ready green with its tick (TRAK-916's DONE); what waits on the coach dark and bold; Draft
    quiet. In To-do has no tick, so it keeps its grey box (TRAK-917). */
const WORDS = 'inline-flex w-fit items-center gap-1 text-[13px] laptop:text-sm'
const WAITS = `${WORDS} font-semibold text-ink`, CALM = `${WORDS} font-medium text-ink-2`
const LOOK: Record<keyof typeof WORD, string> = {
  ready: `${DONE} laptop:text-sm`, noPlan: WAITS, logistics: WAITS, changes: WAITS,
  draft: CALM, inTodo: `${WORDS} whitespace-nowrap rounded-full bg-raised px-2.5 py-1 font-medium text-ink-2`, todoDone: `${DONE} laptop:text-sm`,
}

export function UpcomingWeek({ coachId, today, week, others = null, inTodo, showSquad, matchesOn, trainingOn }: {
  coachId: string
  /** The academy's day; null while loading. */
  today: string | null
  /** null while loading. */
  week: UpcomingEvent[] | null
  /** TRAK-625: the coach's "Other" events from today; null while loading. */
  others?: UpcomingOther[] | null
  /** The keys of today's to-dos. */
  inTodo: Set<string>
  showSquad: boolean
  /** Where Matches is off a match opens its event page, not its match page. */
  matchesOn: boolean
  /** Where Training is off a training has no plan, so it says nothing about one. */
  trainingOn: boolean
}) {
  const { t } = useTranslation()
  // Only Other events can have one (TRAK-623): with none, nothing to ask.
  const linked = useEventTodos(others?.length ? coachId : undefined)
  const rows: Row[] | null = week && others && [
    ...week.map(({ row, step }) => ({
      row, today: false,
      status: step && inTodo.has(step.todo.key) ? 'inTodo' as const : row.event_type === 'training' && !trainingOn ? null : weekStatus(step?.todo),
    })),
    ...others.map(({ row, today: on }) => {
      const todo = linked.get(row.id)
      return { row, today: on, status: todo ? todo.done ? 'todoDone' as const : 'inTodo' as const : null,
        from: todo && !todo.done && today && todo.dueOn > today ? todo.dueOn : undefined }
    }),
  ].sort((a, b) => Date.parse(a.row.starts_at) - Date.parse(b.row.starts_at))
  const pageOf = (row: EventRow) => row.event_type === 'match' && matchesOn ? `/coach/matches/${row.id}`
    : row.event_type === 'training' && trainingOn ? `/coach/training/${row.id}` : eventPagePath(row.id)
  const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd')
  const dayOf = ({ row, today }: Row) => {
    const { date } = phoneEventTime(row)
    return today ? t('coachHome:today') : date === tomorrow ? t('common:tomorrow') : date ? weekdayDayMonth(date) : ''
  }
  return <section aria-labelledby="upcoming-title" className="grid gap-3">
    <div className="flex items-center justify-between gap-3">
      <h2 id="upcoming-title" className="text-lg font-medium text-ink">{t('coachHome:weekTitle')}</h2>
      <Link to="/coach/schedule" className={`${MORE} inline-flex min-h-9 items-center gap-1`}>{t('coachHome:weekAll')}<ChevronRight aria-hidden="true" size={16} /></Link>
    </div>
    {!rows ? <Outline label={t('coachHome:upcomingLoading')}><BoneList rows={4} lead="date" /></Outline>
      : !rows.length ? <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-2">{t('coachHome:weekNone')}</p>
      : <ul className={LIST}>
        {rows.map(item => {
          const { row, status } = item
          const kind = row.event_type === 'match' || row.event_type === 'training' ? row.event_type : 'other'
          const word = t(KIND[kind])
          return <li key={row.id}>
            <Link to={pageOf(row)} className={ROW}>
              <RowWhen day={dayOf(item)} time={phoneEventTime(row).time ?? null} />
              {/* The kind's bar sits between the time and the name, as Pen draws it. */}
              <span aria-hidden="true" className="w-[3px] self-stretch rounded-sm" style={{ background: EVENT_COLOR[kind] }} />
              <span className="grid min-w-0 flex-1 gap-0.5 laptop:flex laptop:items-center laptop:gap-4">
                <span className="grid min-w-0 laptop:flex-1">
                  <span className="break-words text-base font-medium text-ink">{row.event_type === 'match' ? gameTitle(row) : shownTitle(row)}</span>
                  <span className="truncate text-sm text-ink-2">{showSquad && row.squad ? `${squadName(row.squad)} ${word.toLocaleLowerCase()}` : word}</span>
                </span>
                {status && <span className={LOOK[status]}>
                  {(status === 'ready' || status === 'todoDone') && <Check aria-hidden="true" size={14} strokeWidth={3} />}
                  {item.from ? t('coachHome:eventTodoInFrom', { day: evalDay(item.from) }) : t(WORD[status])}
                </span>}
              </span>
              <ChevronRight aria-hidden="true" size={18} className="flex-none text-ink-3" />
            </Link>
          </li>
        })}
      </ul>}
  </section>
}
