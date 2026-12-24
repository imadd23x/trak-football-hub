import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowUpDown, Check, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { motionTokens } from '@/components/arc/motion-tokens'
import { useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import { Button } from '@/components/arc/button/button'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { reelWords } from '@/lib/date-reel-words'
import { LoadError } from '@/components/trak/LoadError'
import { Bone, Outline } from '@/components/coach/Outline'
import { MatchAction } from '@/components/coach/games/MatchAction'
import { gameTitle } from '@/components/coach/games/useGames'
import { NextStep } from '@/components/coach/CoachWeekStrip'
import { EventSheetCoach } from '@/components/coach/EventSheetCoach'
import { EventSheet } from '@/components/trak/EventSheet'
import { toPlayerEvent } from '@/lib/player-events'
import { venueParts } from '@/lib/venue-link'
import { NEXT_STEP_SIZE, NEXT_STEP_WIDTH } from '@/components/coach/next-step'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { phoneEventTime } from '@/lib/event-time'
import { evalDay } from '@/lib/evaluation'
import { planPath, herePath } from '@/lib/training/plans'
import { squadName, type WeekItem } from '@/lib/coach-week'
import { currentLanguage, dateLocale, useTranslation } from '@/lib/i18n'
import { dateAsDay, dayAsDate, isCancelled, type EventRow } from '@/lib/coach-events'
import type { HomeTodoEvent } from './useHomeTodos'
import { TodoPreview, type PreviewKind } from './TodoPreview'
import { useAddTodo, useTickTodo, useUntickTodo } from './useOwnTodos'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { openThenDone } from '@/lib/home-todos'
import { shownTitle } from '@/lib/event-title'
import { dayAtTime } from '@/lib/day-at-time'

/* TRAK-608 (New Home 2/8, spec TRAK-606): Home's To-do, in homeTodos()'s order (TRAK-607). Each keeps the app's own next
   step: the week's (Take register, Share), the match's split button (TRAK-333), or the training's planner; a button
   that can't be used yet is greyed and says when it opens.
   TRAK-922 (Imad, 19 Dec): no numbers. The first open to-do is a pine block with the one orange button (Reports ready
   also shows the squad's faces); every other open one is a white row with one outlined button; then Add a to-do; then
   the done ones, shaded, each with a green tick and what happened ("Shared", "Published", "Done"). */

const hhmm = (ms: number) => format(new Date(ms), 'HH:mm')

/** TRAK-610: a suggestion that isn't an event's step: the top Players job (drafts, assess, positions, watched, stuck). */
export type Suggestion = { key: string; title: string; line: string; action: ReactNode }
/** A player on the Reports ready block. */
export type TodoFace = { id: string; name: string }
/** TRAK-653: a to-do's line under its title, two lines at most, and a word with no spaces breaks rather than widening the card. */
const LINE = 'line-clamp-2 [overflow-wrap:anywhere]'
const FACES_SHOWN = 5

export function TodoList({ items, failed, onRetry, coachId, showSquad, onChanged, onOpenReports, nextStep = null, playerJob = null, today = null, onMove, onSetUrgent, onRemove, facesOf }: {
  /** null while loading. */
  items: HomeTodoEvent[] | null
  failed: boolean
  onRetry: () => void
  coachId: string
  /** Under All, for a coach of two squads or more: each to-do names its squad. */
  showSquad: boolean
  onChanged: () => void
  /** Reports ready opens the squad's reports, picking that squad under All. */
  onOpenReports: (squad: string | null) => void
  /** TRAK-610: the next missing step this week that isn't already a to-do, the first suggestion. */
  nextStep?: HomeTodoEvent | null
  /** TRAK-610: the top Players job, the second suggestion. */
  playerJob?: Suggestion | null
  /** TRAK-612: the academy's day (YYYY-MM-DD), for adding a to-do; null until known. */
  today?: string | null
  /** TRAK-613: Change order moves an open to-do up (-1) or down (1). Without it there's no Change order. */
  onMove?: (key: string, by: -1 | 1) => void
  /** TRAK-613: the coach's own to-do marked urgent, or not; and removed. */
  onSetUrgent?: (id: string, urgent: boolean) => void
  onRemove?: (id: string) => void
  /** TRAK-922: a squad's players, for the faces on Reports ready. */
  facesOf?: (squad: string | null) => TodoFace[]
}) {
  const { t } = useTranslation()
  // TRAK-609: which previews are open; each starts closed.
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const toggle = (key: string) => setOpen(now => { const next = new Set(now); if (!next.delete(key)) next.add(key); return next })
  // TRAK-613: Change order puts ↑ and ↓ on every open to-do (and Urgent and the bin on the coach's own) in place of their buttons.
  const [ordering, setOrdering] = useState(false)
  const { open: pending, done } = openThenDone(items ?? [])
  const canOrder = !!onMove && pending.length > 1
  const [first, ...rest] = pending
  const sub = ({ todo, row }: HomeTodoEvent, onPine = false) => todo.kind === 'own' && row
    ? <OwnEventLine row={row} coachId={coachId} onChanged={onChanged} onPine={onPine} />
    // TRAK-653: two lines at most. A training's name can be a pasted session plan (Kostas, 29 Oct), and Home
    // showed all 1,000+ characters of it; the rest is still read out.
    : <span className={`text-caption ${onPine ? 'text-on-brand/75' : 'text-ink-2'} ${LINE}`}>{[showSquad && todo.kind !== 'own' && !onPine ? squadName(todo.squad) : null, line(todo, row, t)].filter(Boolean).join(', ')}</span>
  const preview = ({ todo, row }: HomeTodoEvent, onPine = false) => row && previewOf(todo) && <>
    <PreviewToggle kind={previewOf(todo)!} open={open.has(todo.key)} onPine={onPine} onToggle={() => toggle(todo.key)} />
    {/* TRAK-947: a match plan in a row opens under the whole row (below), not squeezed beside its step or its tick. */}
    {(onPine || previewOf(todo) !== 'match-plan') && <PreviewPanel open={open.has(todo.key)} kind={previewOf(todo)!} eventId={row.id} themes={row.training_themes ?? []} />}
  </>
  const below = ({ todo, row }: HomeTodoEvent) => row && previewOf(todo) === 'match-plan'
    && <PreviewPanel open={open.has(todo.key)} kind="match-plan" eventId={row.id} themes={[]} />
  const step = ({ todo, row }: HomeTodoEvent, index: number) => ordering && onMove
    ? <OrderButtons name={title(todo, row, t)} first={index === 0} last={index === pending.length - 1} onMove={by => onMove(todo.key, by)}
      own={todo.kind === 'own' ? { urgent: todo.urgent, onUrgent: () => onSetUrgent?.(todo.key.slice('own:'.length), !todo.urgent),
        onRemove: () => onRemove?.(todo.key.slice('own:'.length)) } : null} />
    : action(todo, row, { t, coachId, onChanged, onOpenReports })
  const faces = first?.todo.kind === 'reports' ? facesOf?.(first.todo.squad) ?? [] : []
  return <section aria-labelledby="todo-title" className="grid gap-3">
    <div className="flex items-center justify-between gap-3">
      <h2 id="todo-title" className="text-heading font-medium text-ink">{t('coachHome:todoTitle')}</h2>
      {(canOrder || ordering) && (ordering
        ? <Button size="sm" onClick={() => setOrdering(false)}>{t('coachHome:orderDone')}</Button>
        : <Button size="sm" variant="ghost" onClick={() => setOrdering(true)}><ArrowUpDown aria-hidden="true" size={16} />{t('coachHome:orderChange')}</Button>)}
      {/* TRAK-884: Change order's height kept while the to-dos load, so they don't move down when it comes. */}
      {!items && !failed && <span aria-hidden="true" className="h-9" />}
    </div>
    {failed ? <LoadError what={t('coachHome:todoWhat')} onRetry={onRetry} />
      : !items ? <Outline label={t('coachHome:todoLoading')} className="grid gap-3">
        {/* TRAK-884: the to-dos' outline: the pine block, then rows with their button, then Add a to-do. */}
        <Bone className="h-[188px] w-full rounded-2xl laptop:h-[118px]" />
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {[0, 1].map(i => <div key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line/60 px-4 py-3.5 first:border-t-0 laptop:px-5 laptop:py-4">
            <span className="grid min-w-0 flex-1 gap-1.5"><Bone className={`h-5 ${i ? 'w-40' : 'w-48'} max-w-full`} /><Bone className="h-5 w-56 max-w-full" /></span>
            <Bone className="ml-auto h-10 w-28 rounded-full" />
          </div>)}
          <div className="flex items-center gap-3 border-t border-line/60 px-4 py-4 laptop:px-5"><Bone className="size-8 rounded-full" /><Bone className="h-5 w-28" /></div>
        </div>
      </Outline>
      : <div className="grid gap-3">
        {/* TRAK-922: the most important to-do, in pine. */}
        {first && <div data-todo-first="" className="arc pine-buttons grid gap-4 rounded-2xl bg-brand p-5 text-on-brand laptop:flex laptop:items-center laptop:gap-6 laptop:px-7 laptop:py-6">
          <div className="grid min-w-0 flex-1 gap-1.5">
            <h3 className="text-card font-semibold leading-tight tracking-tight">
              {first.todo.urgent && <span className="sr-only">{t('coachHome:urgent')}</span>}{title(first.todo, first.row, t)}
            </h3>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              {showSquad && first.todo.kind !== 'own' && first.todo.squad && <span className="rounded-md bg-on-brand/15 px-2 py-0.5 font-kit kit-row leading-tight text-on-brand">{squadName(first.todo.squad)}</span>}
              {sub(first, true)}
            </span>
            {preview(first, true)}
          </div>
          {faces.length > 0 && !ordering && <div className="flex flex-none items-center gap-3">
            <span aria-hidden="true" className="flex -space-x-2">
              {faces.slice(0, FACES_SHOWN).map(face => <PlayerFace key={face.id} name={face.name} playerId={face.id} size="sm" className="ring-2 ring-brand" />)}
            </span>
            <span className="text-caption text-on-brand/75">{t('coachHome:playersCount', { count: faces.length })}</span>
          </div>}
          {/* On a phone its button fills the block's width. */}
          <div className="flex-none [&_[data-split]>button:first-child]:flex-1 [&_[data-split]]:flex [&_[data-variant]]:w-full laptop:[&_[data-split]]:inline-flex laptop:[&_[data-variant]]:w-auto">{step(first, 0)}</div>
        </div>}
        <ul data-todo-rest="" className="arc overflow-hidden has-[[aria-expanded=true]]:overflow-visible rounded-2xl border border-line bg-surface [&_[data-split]]:border-line [&_[data-variant=primary]:not(:disabled)]:border-line">
          {!items.length && <li className="p-5 text-caption text-ink-2">{t('coachHome:todoNone')}</li>}
          {rest.map((item, index) => <li key={item.todo.key} className="border-t border-line/60 px-4 py-3.5 first:border-t-0 laptop:px-5 laptop:py-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="grid min-w-0 flex-1">
              <span className="text-body font-medium text-ink">
                {item.todo.urgent && <span className="sr-only">{t('coachHome:urgent')}</span>}{title(item.todo, item.row, t)}
              </span>
              {sub(item)}
              {preview(item)}
            </span>
            <span className="ml-auto">{step(item, index + 1)}</span>
            </div>
            {below(item)}
          </li>)}
          {/* TRAK-612: the coach adds their own; TRAK-922: above the done ones. */}
          {today && !ordering && <AddTodo today={today} />}
          {done.map(item => <li key={item.todo.key} className="border-t border-line/60 bg-raised/60 px-4 py-3.5 first:border-t-0 laptop:px-5">
            <div className="flex items-center gap-3">
            {item.todo.kind === 'own'
              ? <UntickButton id={item.todo.key.slice('own:'.length)} name={title(item.todo, item.row, t)} />
              : <span aria-hidden="true" className={TICK}><Check size={16} strokeWidth={3} /></span>}
            <span className="grid min-w-0 flex-1">
              <span className="text-body font-medium text-ink-2">{title(item.todo, item.row, t)}</span>
              {sub(item)}
              {preview(item)}
            </span>
            <StatusPill tone="done" size="sm">{t(doneWord(item.todo))}</StatusPill>
            </div>
            {below(item)}
          </li>)}
        </ul>
      </div>}
    {/* TRAK-610: once every to-do is done (a greyed one isn't), 2 suggestions at most. */}
    {items && items.every(({ todo }) => todo.done) && (nextStep || playerJob) && <div className="arc grid gap-1 rounded-2xl border border-line bg-surface px-4 py-3 laptop:px-5">
      {items.length > 0 && <p className="flex items-center gap-3 py-1 font-medium text-ink">
        <span aria-hidden className={TICK}><Check size={16} strokeWidth={3} /></span>{t('coachHome:todoAllDone')}
      </p>}
      <h3 className="pt-1 text-caption font-medium text-ink-2">{t('coachHome:todoIfTime')}</h3>
      <ul aria-label={t('coachHome:todoIfTime')} className="grid">
        {nextStep && <SuggestionRow title={title(nextStep.todo, nextStep.row, t)} line={line(nextStep.todo, nextStep.row, t)}
          action={action(nextStep.todo, nextStep.row, { t, coachId, onChanged, onOpenReports })} />}
        {playerJob && <SuggestionRow title={playerJob.title} line={playerJob.line} action={playerJob.action} />}
      </ul>
    </div>}
  </section>
}

/** A done to-do's green tick. */
const TICK = 'grid size-8 flex-none place-items-center rounded-full bg-success text-on-brand'

/** TRAK-922: what a done to-do says at its end. */
function doneWord(todo: Todo) {
  switch (todo.kind) {
    case 'training-plan': case 'match-plan': return 'coachHome:todoDoneShared' as const
    case 'publish': return 'coachHome:todoDonePublished' as const
    case 'own': return 'coachHome:todoDoneWord' as const
    default: return 'coachHome:todoDoneSaved' as const
  }
}

/** TRAK-613: a to-do's ↑ and ↓ while the coach changes the order; the coach's own also get Urgent and the bin. */
function OrderButtons({ name, first, last, onMove, own }: {
  name: string; first: boolean; last: boolean; onMove: (by: -1 | 1) => void
  own: { urgent: boolean; onUrgent: () => void; onRemove: () => void } | null
}) {
  const { t } = useTranslation()
  const square = 'grid size-9 place-items-center rounded-lg border border-line bg-surface text-ink disabled:text-line-strong disabled:opacity-50'
  return <span className="flex flex-wrap gap-1.5">
    <button type="button" className={square} disabled={first} aria-label={t('coachHome:orderUp', { name })} onClick={() => onMove(-1)}>↑</button>
    <button type="button" className={square} disabled={last} aria-label={t('coachHome:orderDown', { name })} onClick={() => onMove(1)}>↓</button>
    {own && <button type="button" aria-pressed={own.urgent} onClick={own.onUrgent}
      className={`rounded-lg border px-3 text-meta font-medium ${own.urgent ? 'border-attention bg-attention/20 text-ink' : 'border-line bg-surface text-ink-2'}`}>
      {t('coachHome:todoAddUrgent')}</button>}
    {own && <button type="button" className={square} aria-label={t('coachHome:orderRemove', { name })} onClick={own.onRemove}><Trash2 aria-hidden="true" size={16} /></button>}
  </span>
}

/** TRAK-612: ticks one of the coach's own to-dos; TRAK-922: its toast can undo it. */
function TickButton({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation()
  const tick = useTickTodo()
  const untick = useUntick()
  // Ticked, the row moves down and this button goes before the save is acknowledged: mutate's own callbacks would never
  // run, so the toast hangs on the save's promise, which settles either way.
  return <Button size={NEXT_STEP_SIZE} variant="secondary" className={NEXT_STEP_WIDTH} loading={tick.isPending}
    onClick={() => tick.mutateAsync(id).then(
      () => toast.success(t('coachHome:todoTicked', { title: name }), { action: { label: t('coachHome:todoUndo'), onClick: () => untick(id) } }),
      () => toast.error(t('coachHome:todoTickFailed')),
    )}>{t('coachHome:todoDone')}</Button>
}

/** TRAK-749 (Kostas, 4 Dec): a ticked to-do of the coach's own is open again. */
function useUntick() {
  const { t } = useTranslation()
  const untick = useUntickTodo()
  // The toast's Undo outlives the row that made it, so this waits on the promise too.
  return (id: string) => untick.mutateAsync(id).catch((error: unknown) => toast.error((error as { code?: string } | null)?.code === '23505'
    ? t('coachHome:eventTodoTaken') : t('coachHome:todoUndoFailed')))
}

/** TRAK-922: a done to-do of the coach's own: its green tick takes the tick off, while it's still on Home (until midnight). */
function UntickButton({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation()
  const untick = useUntick()
  return <button type="button" aria-label={t('coachHome:todoUntick', { title: name })} onClick={() => untick(id)}
    className={`${TICK} hover:bg-success/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2`}>
    <Check aria-hidden="true" size={16} strokeWidth={3} />
  </button>
}

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

/** TRAK-612 (Kostas, 26 Nov): the dotted "Add a to-do" step. It opens in place: the words, Today / Tomorrow / Select a date (TRAK-648),
 *  and Urgent. Not linked to an event and not in + Create; only the coach sees it.
 *  TRAK-934 (Imad, 19 Dec): Select a date is Arc's Date reel, as Tasks' Due (TRAK-880), and opens as it is chosen. The
 *  list (data-todo-rest) shows what overflows it while the reel is open, so Done isn't cut off by its rounded edge. */
function AddTodo({ today }: { today: string }) {
  const { t } = useTranslation()
  const add = useAddTodo()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [when, setWhen] = useState<'today' | 'tomorrow' | 'date'>('today')
  const [date, setDate] = useState(() => addDays(today, 2))
  const [urgent, setUrgent] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const dateId = useId()
  const dueOn = when === 'today' ? today : when === 'tomorrow' ? addDays(today, 1) : date
  const close = () => { setOpen(false); setText(''); setWhen('today'); setUrgent(false) }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim() || !dueOn || dueOn < today) return
    add.mutate({ title: text, dueOn, urgent }, {
      onSuccess: () => { setNote(dueOn === today ? null : t('coachHome:todoAddedFor', { day: evalDay(dueOn) })); close() },
      onError: () => toast.error(t('coachHome:todoAddFailed')),
    })
  }
  const chip = (pressed: boolean) => `rounded-full border px-3 py-1 text-meta font-medium ${pressed ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink-2'}`
  if (!open) return <li className="border-t border-line/60 first:border-t-0">
    <button type="button" onClick={() => { setOpen(true); setNote(null) }}
      className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left text-body font-medium text-ink-2 hover:bg-raised/60 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary laptop:px-5">
      <span aria-hidden className="grid size-8 flex-none place-items-center rounded-full border-[1.5px] border-dashed border-line-strong"><Plus size={16} /></span>{t('coachHome:todoAdd')}
    </button>
    {note && <p role="status" className="px-4 pb-3 text-caption font-medium text-success laptop:px-5">{note}</p>}
  </li>
  return <li className="border-t border-line/60 p-3 first:border-t-0 laptop:px-4">
    <form onSubmit={submit} aria-label={t('coachHome:todoAdd')} className="grid gap-3 rounded-xl border-[1.5px] border-dashed border-line-strong p-3">
      <input autoFocus value={text} maxLength={120} onChange={event => setText(event.target.value)} aria-label={t('coachHome:todoAddWhat')}
        placeholder={t('coachHome:todoAddWhat')} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-body text-ink placeholder-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-primary" />
      <div role="group" aria-label={t('coachHome:todoAddWhen')} className="flex flex-wrap gap-2">
        {(['today', 'tomorrow', 'date'] as const).map(option => <button key={option} type="button" aria-pressed={when === option} className={chip(when === option)}
          onClick={() => { setWhen(option); if (option === 'date') requestAnimationFrame(() => document.getElementById(dateId)?.click()) }}>{t(option === 'today' ? 'coachHome:todoAddToday' : option === 'tomorrow' ? 'coachHome:todoAddTomorrow' : 'coachHome:todoAddPick')}</button>)}
      </div>
      {when === 'date' && <DatePicker id={dateId} label={t('coachHome:todoAddDate')} className="arc-trak-field" value={dayAsDate(date)} minDate={dayAsDate(today)}
        onChange={day => day && setDate(dateAsDay(day))} clearable={false} format={{ weekday: 'short', day: 'numeric', month: 'short' }}
        locale={currentLanguage() === 'en' ? 'en-GB' : currentLanguage()} reel={reelWords()} />}
      <button type="button" aria-pressed={urgent} onClick={() => setUrgent(value => !value)}
        className={`flex items-center gap-2 justify-self-start rounded-full border px-3 py-1 text-meta font-medium ${urgent ? 'border-attention bg-attention/20 text-ink' : 'border-line bg-surface text-ink-2'}`}>
        <span aria-hidden className={`size-2.5 rounded-full border-[1.5px] border-attention ${urgent ? 'bg-attention' : ''}`} />{t('coachHome:todoAddUrgent')}
      </button>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={close}>{t('coachHome:todoAddCancel')}</Button>
        <Button type="submit" size="sm" loading={add.isPending} disabled={!text.trim()}>{t('coachHome:todoAddSave')}</Button>
      </div>
    </form>
  </li>
}

/** TRAK-624 (Other events → To-do 4/6): a to-do added from an event says which event, as TRAK-615 does for trainings and
 *  matches: "Drinks · Sat 28 Nov · 19:00 · Café Nikos". A tap opens the event's sheet. A cancelled event says so first. */
function OwnEventLine({ row, coachId, onChanged, onPine = false }: { row: EventRow; coachId: string; onChanged: () => void; onPine?: boolean }) {
  const { t } = useTranslation()
  const ink = onPine ? 'text-on-brand/75 decoration-on-brand/40 hover:text-on-brand' : 'text-ink-2 decoration-line hover:text-ink'
  const event = toPlayerEvent(row as unknown as Record<string, unknown>)
  const time = when(row)
  const cancelled = isCancelled(row)
  const text = [shownTitle(row), dayAtTime(time?.date ? evalDay(time.date) : null, time?.time), row.venue ? venueParts(row.venue).text || null : null].filter(Boolean).join(', ')
  const label = <>{cancelled && <span className={`font-medium ${onPine ? 'text-on-brand' : 'text-danger'}`}>{t('coachHome:noteCancelled')}: </span>}{text}</>
  if (!event) return <span className={`text-caption ${onPine ? 'text-on-brand/75' : 'text-ink-2'} ${LINE}`}>{label}</span>
  return <EventSheet event={event} role="coach" trigger={
    <button type="button" className={`justify-self-start rounded text-left text-caption underline underline-offset-[3px] ${ink} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${LINE}`}>
      {label}
    </button>}>
    <EventSheetCoach event={event} coachId={coachId} onChanged={onChanged} />
  </EventSheet>
}

function SuggestionRow({ title, line, action }: { title: string; line: string; action: ReactNode }) {
  return <li className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 py-3 first:border-t-0">
    <span className="grid min-w-0"><span className="text-body font-medium text-ink">{title}</span>{line && <span className={`text-caption text-ink-3 ${LINE}`}>{line}</span>}</span>
    <span>{action}</span>
  </li>
}

type T = ReturnType<typeof useTranslation>['t']

/** TRAK-609: what a to-do can preview, once there's something written: a plan, saved Notes, a drafted evaluation. */
function previewOf(todo: HomeTodoEvent['todo']): PreviewKind | null {
  if (todo.kind === 'training-plan') return todo.step === 'plan' ? null : 'training-plan'
  if (todo.kind === 'match-plan') return todo.step === 'plan' || todo.step === 'logistics' ? null : 'match-plan'
  if (todo.kind === 'notes') return todo.done ? 'notes' : null
  if (todo.kind === 'publish') return 'evaluation'
  return null
}

const TOGGLE: Record<PreviewKind, ['coachHome:previewPlanShow' | 'coachHome:previewNotesShow' | 'coachHome:previewEvaluationShow',
  'coachHome:previewPlanHide' | 'coachHome:previewNotesHide' | 'coachHome:previewEvaluationHide']> = {
  'training-plan': ['coachHome:previewPlanShow', 'coachHome:previewPlanHide'],
  'match-plan': ['coachHome:previewPlanShow', 'coachHome:previewPlanHide'],
  notes: ['coachHome:previewNotesShow', 'coachHome:previewNotesHide'],
  evaluation: ['coachHome:previewEvaluationShow', 'coachHome:previewEvaluationHide'],
}

/** TRAK-947: a match plan's preview opens and closes smoothly (its height and a fade, in Arc's motion tokens, under the
 *  standard's 200 ms; at once with reduced motion). The other previews still appear and go at once, as before. */
function PreviewPanel({ open, kind, eventId, themes }: { open: boolean; kind: PreviewKind; eventId: string; themes: readonly string[] }) {
  const still = useReducedMotion()
  if (kind !== 'match-plan') return open ? <TodoPreview kind={kind} eventId={eventId} themes={themes} /> : null
  return <AnimatePresence initial={false}>
    {open && <motion.div key="plan" className="min-w-0" style={{ overflow: 'hidden' }}
      initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }}
      exit={{ height: 0, opacity: 0, overflow: 'hidden' }}
      transition={still ? { duration: 0 } : { duration: motionTokens.duration.exit, ease: [...motionTokens.ease.standard] }}>
      <TodoPreview kind={kind} eventId={eventId} themes={themes} />
    </motion.div>}
  </AnimatePresence>
}

function PreviewToggle({ kind, open, onToggle, onPine = false }: { kind: PreviewKind; open: boolean; onToggle: () => void; onPine?: boolean }) {
  const { t } = useTranslation()
  return <button type="button" aria-expanded={open} onClick={onToggle}
    className={`mt-1 justify-self-start rounded text-caption font-medium ${onPine ? 'text-on-brand/75 hover:text-on-brand' : 'text-ink-2 hover:text-ink'} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}>
    {t(TOGGLE[kind][open ? 1 : 0])} <span aria-hidden className={`inline-block transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}>▾</span>
  </button>
}
type Todo = HomeTodoEvent['todo']

const opponent = (row: EventRow | null) => row?.opponent || row?.title || ''
const when = (row: EventRow | null) => row ? phoneEventTime(row) : null

function title(todo: Todo, row: EventRow | null, t: T): string {
  switch (todo.kind) {
    case 'training-plan': return todo.step === 'plan' ? t('coachHome:todoNoTrainingPlan') : t('coachHome:todoTrainingPlan')
    case 'register': return t('coachHome:todoRegister')
    case 'notes': return t('coachHome:todoNotes')
    case 'match-plan': return todo.step === 'plan' || todo.step === 'logistics'
      ? t('coachHome:todoNoMatchPlan', { opponent: opponent(row) }) : t('coachHome:todoMatchPlan', { opponent: opponent(row) })
    case 'evaluate': return t('coachHome:todoEvaluate')
    case 'publish': return t('coachHome:todoPublish')
    case 'reports': return t('coachHome:reportsReady')
    case 'own': return todo.title ?? ''
    case 'next-training': {
      const day = row?.starts_at ? format(new Date(row.starts_at), 'EEEE', { locale: dateLocale() }) : ''
      return todo.step === 'share' ? t('coachHome:todoShareTraining', { day }) : t('coachHome:todoNextTraining', { day })
    }
    case 'next-match': return todo.step === 'logistics' ? t('coachHome:todoShareLogistics', { opponent: opponent(row) })
      : todo.step === 'plan' ? t('coachHome:todoWritePlan', { opponent: opponent(row) }) : t('coachHome:todoSharePlan', { opponent: opponent(row) })
  }
}

function line(todo: Todo, row: EventRow | null, t: T): string {
  const time = when(row)
  const event = [!row || row.event_type === 'match' ? null : shownTitle(row), time?.time, row?.venue].filter(Boolean).join(', ')
  switch (todo.kind) {
    case 'training-plan': return todo.step === 'plan' && time?.time ? t('coachHome:todoPlanBefore', { time: time.time }) : event
    case 'match-plan': return todo.step === 'plan' || todo.step === 'logistics'
      ? t('coachHome:todoWriteBefore', { time: time?.time ?? '' }) : event
    // TRAK-615 (Kostas, live check of 27 Nov): which match or training it's for, with its day, so two to-dos with the
    // same title (two matches to evaluate, two trainings' notes) are always told apart.
    case 'evaluate': case 'publish': return [row ? gameTitle(row) : null, time?.date ? evalDay(time.date) : null].filter(Boolean).join(', ')
    case 'register': case 'notes': return [row ? shownTitle(row) : null, dayAtTime(time?.date ? evalDay(time.date) : null, time?.time)].filter(Boolean).join(', ')
    case 'reports': return t('coachHome:evaluationDueSince', { day: evalDay(new Date(todo.at).toISOString().slice(0, 10)) })
    case 'next-training': case 'next-match': return dayAtTime(time?.date ? evalDay(time.date) : null, time?.time)
    case 'own': return t('coachHome:todoAddedByYou')
    default: return event
  }
}

/** An open to-do's one next step (TRAK-922: a done one says what happened instead, at the list's bottom). */
function action(todo: Todo, row: EventRow | null, { t, coachId, onChanged, onOpenReports }: { t: T; coachId: string; onChanged: () => void; onOpenReports: (squad: string | null) => void }) {
  const button = (label: string, onClick?: () => void, disabled = false) =>
    <Button size={NEXT_STEP_SIZE} className={NEXT_STEP_WIDTH} disabled={disabled} onClick={onClick}>{label}</Button>
  if (todo.kind === 'own') return <TickButton id={todo.key.slice('own:'.length)} name={todo.title ?? ''} />
  if (!row && todo.kind !== 'reports') return null
  // Not yet: greyed, saying when it opens.
  if (todo.opensAt) {
    const label = todo.kind === 'register' ? t('coachHome:todoFrom', { time: hhmm(todo.opensAt) })
      : todo.kind === 'evaluate' ? t('coachHome:todoAfterFullTime') : t('coachHome:todoAfter', { time: hhmm(todo.opensAt) })
    return button(label, undefined, true)
  }
  switch (todo.kind) {
    case 'training-plan': return <Go to={planPath(row!.id)} label={todo.step === 'plan' ? t('coachHome:todoPlanTraining') : t('coachHome:share')} />
    // TRAK-611: a planned training still a draft is shared from its plan's Review & share, which publishes it first.
    case 'next-training': return <Go to={planPath(row!.id)} label={todo.step === 'share' ? t('coachHome:share') : t('coachHome:todoPlanTraining')} />
    case 'register': return <NextStep item={weekItem(row!, 'register')} coachId={coachId} roster={undefined} onChanged={onChanged} />
    case 'notes': return <Go to={herePath(row!.id)} label={t('coachHome:todoWriteNotes')} />
    case 'match-plan': case 'next-match': return <MatchAction state={todo.step as never} eventId={row!.id} />
    case 'evaluate': return <MatchAction state="fullTime" eventId={row!.id} />
    case 'publish': return <MatchAction state="evaluationDraft" eventId={row!.id} />
    case 'reports': return button(t('coachHome:openReports'), () => onOpenReports(todo.squad))
  }
}

function Go({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate()
  return <Button size={NEXT_STEP_SIZE} className={NEXT_STEP_WIDTH} onClick={() => navigate(to)}>{label}</Button>
}

/** The week's next step reads a week item; the register needs only its event's row. */
const weekItem = (row: EventRow, step: 'register'): WeekItem => ({
  id: row.id, date: row.event_date ?? '', kind: 'training', title: row.title, time: phoneEventTime(row).time,
  state: 'needs-you', note: '', step, source: row as unknown as Record<string, unknown>, row,
})
