import {
  blankRepeat, formProblem, formToRow, pastDateProblem, repeatProblem, rowToForm, startedLocked, weekdayOf, whatProblem,
  type EventForm, type EventKind, type EventRow, type Repeat,
} from '@/lib/coach-events'
import { localTodayISO } from '@/lib/event-time'

/** TRAK-407: the words the form's lists show, in the language showing: t(KIND_WORD.match). */
export const KIND_WORD = { match: 'coachSchedule:kindMatch', training: 'coachSchedule:kindTraining', other: 'coachSchedule:kindOther' } as const satisfies Record<EventKind, string>
export const COMPETITION_WORD = { league: 'coachSchedule:competitionLeague', tournament: 'coachSchedule:competitionTournament', friendly: 'coachSchedule:competitionFriendly' } as const
export const WEEKDAY_WORD = ['coachSchedule:weekdayMon', 'coachSchedule:weekdayTue', 'coachSchedule:weekdayWed', 'coachSchedule:weekdayThu', 'coachSchedule:weekdayFri', 'coachSchedule:weekdaySat', 'coachSchedule:weekdaySun'] as const
export const THEME_WORD = { technical: 'coachSchedule:themeTechnical', attacking: 'coachSchedule:themeAttacking', defending: 'coachSchedule:themeDefending', transition: 'coachSchedule:themeTransition',
  goalkeeping: 'coachSchedule:themeGoalkeeping', physical: 'coachSchedule:themePhysical', psychological: 'coachSchedule:themePsychological' } as const

/* TRAK-331 (Imad, 2 Nov): what the pages that save an event share, moved out of Schedule as it was. TRAK-689: the
   4-step form that used them is gone; an event's groups (below) took its place. */

/** A write that changed no row was refused (RLS filters, it doesn't error). */
export function failed(error: unknown, data: unknown[] | null) {
  return !!error || !data?.length
}

export const SAVE_FAILED = "Couldn't save the event. Check your connection and try again; your details are still here."

export const inputClass = 'w-full bg-surface border border-line rounded-xl px-3 py-2.5 text-[14px] text-ink placeholder-ink-3 outline-none'
export const font = { fontFamily: 'var(--t-font)' }
export const mono = { fontFamily: 'var(--t-font-mono)' }

export const KIND_LABEL: Record<EventKind, string> = { match: 'Match', training: 'Training', other: 'Other' }

export type Scope = 'one' | 'following'
/** TRAK-127: a past date an edit moves an event to. An edit that keeps a past event's own date still saves. */
export const pastProblem = (form: EventForm, editing: EventRow) => pastDateProblem(form.date, localTodayISO(), rowToForm(editing).date)

export const inSeries = (row: EventRow | null): row is EventRow & { series_id: string; event_date: string } =>
  !!row?.series_id && !!row.event_date

/* TRAK-689 (Imad, 2 Dec): an event's details in groups, each edited on its own from the event's page. */
export const EVENT_GROUPS = ['what', 'when', 'where', 'kit', 'message'] as const
export type EventGroup = typeof EVENT_GROUPS[number]

/** What an editor holds while it is open: the event as typed, a new weekly repeat, and which weeks of a series change. */
export type GroupDraft = { form: EventForm; repeat: Repeat; scope: Scope }
export const draftOf = (row: EventRow): GroupDraft => {
  const form = rowToForm(row)
  return { form, repeat: blankRepeat(form.date), scope: 'one' }
}

/** A weekly repeat is offered on a draft that isn't a match, isn't in a series yet and hasn't started. */
export const canRepeat = (row: EventRow) =>
  !row.published && row.event_type !== 'match' && !row.series_id && !startedLocked(row)

/** A new repeat's weekdays: the ones chosen, and always the event's own day, as the event is already on it. */
export const repeatDays = ({ form, repeat }: Pick<GroupDraft, 'form' | 'repeat'>) =>
  [...new Set([...repeat.days, weekdayOf(form.date)])].sort((a, b) => a - b)

const GROUP_COLUMNS = {
  what: ['title', 'opponent', 'home_away', 'competition'],
  when: ['starts_at', 'ends_at', 'event_date', 'start_time', 'end_time', 'meet_time'],
  where: ['venue'], kit: ['kit', 'kit_snapshot'], message: ['family_note'],
} as const satisfies Record<EventGroup, readonly string[]>

/** The columns one group's save writes, and no others: what its editor didn't show stays as the database has it
 *  (another group saved a moment ago, a later week's own title or message, a training's themes). */
export function groupColumns(group: EventGroup, form: EventForm): Partial<ReturnType<typeof formToRow>> {
  const columns: readonly string[] = GROUP_COLUMNS[group]
  return Object.fromEntries(Object.entries(formToRow(form)).filter(([column]) => columns.includes(column)))
}

/** What stops a group's save, in words the coach can act on: only what that group can fix. */
export function groupProblem(group: EventGroup, draft: GroupDraft, row: EventRow): string | null {
  if (group === 'what') return whatProblem(draft.form)
  if (group !== 'when') return null
  return formProblem(draft.form) ?? pastProblem(draft.form, row)
    ?? (canRepeat(row) ? repeatProblem(draft.form, { ...draft.repeat, days: repeatDays(draft) }) : null)
}

/** Where an event's details are filled in and changed: its own page. A match or a training goes on from there to its
 *  page in Matches or Training (CoachEvent), so a link never needs to know the event's type. `edit` opens that group. */
export const eventPagePath = (id: string, edit?: EventGroup) => `/coach/events/${id}${edit ? `?edit=${edit}` : ''}`
