import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useNavigate, type NavigateOptions } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { NEW_EVENT, createDay } from '@/lib/create-day'
import { Award, ClipboardPen, Plus, CalendarPlus, ListChecks, Megaphone } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { localTodayISO } from '@/lib/event-time'
import { askToEmailFamilies } from '@/lib/event-emails'
import { WEEKDAY_WORD, eventPagePath, repeatDays } from '@/lib/event-edit'
import {
  WEEKDAYS, blankForm, blankRepeat, clashMessage, dateAsDay, dayAsDate, formProblem, formToRow, newDraftFields, pastDateProblem, repeatProblem,
  seriesDates, seriesRows, type EventForm, type Repeat,
} from '@/lib/coach-events'
import { useFeature, useParked } from '@/components/trak/parked'
import { Button } from '@/components/arc/button/button'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { ChipGroup } from '@/components/arc/chip-group/chip-group'
import { Switch } from '@/components/arc/switch/switch'
import { TimePicker } from '@/components/arc/time-picker/time-picker'
import { GlassTabBar, type GlassTabBarProps } from '@/components/arc/glass-tabbar/glass-tabbar'
import { ActionMorph, type MorphFace, type MorphRow } from '@/components/arc/action-morph/action-morph'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { useCoachSquad } from '@/lib/coach-squad'
import { useCreateSaved } from './coach-frame-context'
import { COACH_SCREEN_PATH } from '@/lib/coach-places'
import { CoachTaskCompose } from '@/pages/coach/CoachTaskCompose'
import { AnnouncementForm } from './AnnouncementForm'
import { GiveAwardForm } from './GiveAwardForm'
import { BLANK_AWARD, type AwardDraft } from '@/lib/player-awards'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { currentLanguage, useTranslation } from '@/lib/i18n'

/* TRAK-182 part 8 (Imad, 15 Oct): the coach's "+" opens a menu, then the
   shortest form that makes a real record. Only "New event" finishes here (a
   draft families never see). A match log needs every player's facts (J4:
   nothing invented), so it continues on the log's Squad step; a training is
   logged on its own screen, or its register is taken when today has one.
   TRAK-259 (Imad, 22 Oct): merged into the glass tab bar on a phone, "+ Create"
   at a laptop's top right. TRAK-265 (Imad, 22 Oct): it works as Arc's Action
   morph, one glass shape that grows from the button into the menu (with ✕) and
   into each short form, then folds back.
   TRAK-499 (Imad, 19 and 20 Nov): Log training and Log match are gone, and so is every way into the old log pages.
   A training is planned and registered in Training, a match evaluated in Matches; "+" is Assess player and New event.
   TRAK-689 (Imad, 2 Dec): New event makes an Other event too. More details saves the draft and opens the event's own
   page, where the rest is filled in a group at a time; the 4-step form is gone. A match already played or a training
   already held is saved published and opened on its evaluation or its register, as that form did (TRAK-288, TRAK-426).
   TRAK-806 (Kostas, 13 Dec): Repeats weekly is asked here too, for a training or an Other event still to come, so a coach
   sees it before publishing; until then it sat only behind the event page's When pencil, which Save draft never opens.
   On, Save makes every week as drafts in one series, in one write: all of them or none. */
type Kind = 'training' | 'match' | 'other'
type View = 'fab' | 'menu' | 'event' | 'task' | 'announcement' | 'assess' | 'award'

/* TRAK-711 (Imad, 3 Dec): on a laptop, each of Create's actions opens in a pop-up in the middle of the screen, the
   page dimmed behind it. A face listed here does; the others still grow out of the button. A phone doesn't change. */
// TRAK-713: Send a task too. TRAK-745: Give an award too.
const DIALOG_FACES: ReadonlySet<string> = new Set<View>(['event', 'task', 'announcement', 'assess', 'award'])
// TRAK-715: Assess player is three long steps: its pop-up stays in the middle and scrolls inside, buttons in view.
const TALL_FACES: ReadonlySet<string> = new Set<View>(['assess'])
// The assessment's code loads when it's first opened, as its page does.
const AssessmentForm = lazy(() => import('@/pages/coach/CoachAssessPage').then(page => ({ default: page.AssessmentForm })))

const field = 'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-body text-ink placeholder-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** Home or away as two pressed buttons: it starts unanswered, as on Schedule,
 *  so a fixture is never saved as Home because nobody chose (Tarek, #319). */
function HomeAway({ value, onChange }: { value: '' | 'home' | 'away'; onChange: (v: 'home' | 'away') => void }) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={t('coachSchedule:homeOrAway')} className="grid grid-cols-2 gap-2">
      {(['home', 'away'] as const).map(v => (
        <Button key={v} size="sm" className="pine-buttons" variant={value === v ? 'primary' : 'secondary'} aria-pressed={value === v} onClick={() => onChange(v)}>
          {v === 'home' ? t('coachSchedule:home') : t('coachSchedule:away')}
        </Button>
      ))}
    </div>
  )
}

/** Keeps a form above the on-screen keyboard (8g): the visual viewport shrinks when it opens. */
function useKeyboardInset() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setInset(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update) }
  }, [])
  return inset
}

/** Pages keep saying `<QuickAdd onSaved={…} />`: inside the coach's frame (TRAK-259) the "+" is the frame's,
 *  and this only tells the page when it saved something. */
export function QuickAdd({ onSaved }: { onSaved?: () => void; corner?: 'top' | 'bottom'; sideMenuOnly?: boolean }) {
  useCreateSaved(onSaved)
  return null
}

/** What Create's button draws: its menu, and the forms that grow out of it. */
interface Create { view: string; rows: MorphRow[]; faces: MorphFace[]; show: (view: string) => void; choose: (id: string) => void; button: RefObject<HTMLButtonElement | null> }
const CreateContext = createContext<Create | null>(null)

/** TRAK-1028: Create's forms and its pop-up, around the frame that holds its button. A tablet turned swaps the top bar's
 *  button for the tab bar's, and a form that lived in either went with it, with what was typed. `hasButton`: false on a
 *  phone's page without a tab bar. */
export function CoachCreateForms({ hasButton, onSaved, children }: { hasButton: boolean; onSaved?: () => void; children: ReactNode }) {
  const { user } = useAuth()
  const { t } = useTranslation()
  // TRAK-176: a new event belongs to the squad picked; wait until the squads are known.
  const coachSquad = useCoachSquad(user?.id)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  // Events switched off for the academy (TRAK-124): New event says "Coming soon", as Schedule does.
  const eventsOn = useFeature('events')
  // Coach–player P18: Send a task only where the academy's tasks switch is on.
  const tasksOn = useFeature('tasks')
  const gamesOn = useFeature('games')
  const trainingOn = useFeature('training')
  // TRAK-602: Post announcement only where the announcements switch is on; it opens its own page.
  const announcementsOn = useFeature('announcements')
  // TRAK-745: Give an award only where the academy's awards switch is on.
  const awardsOn = useFeature('awards')
  const { comingSoon } = useParked()
  const [view, setView] = useState<View>('fab')
  // The same test as the pop-up's own card (TRAK-450), so the two can't disagree. TRAK-1028: a form open in the pop-up
  // stays in it until it closes, whatever the screen's width becomes.
  const wide = useSideMenuScreen(), formOpen = view !== 'fab' && view !== 'menu'
  const [inPopUp, setInPopUp] = useState(false)
  if (inPopUp !== (formOpen && (wide || inPopUp))) setInPopUp(!inPopUp)
  const laptop = wide || inPopUp
  const createButton = useRef<HTMLButtonElement | null>(null)
  // Whatever opened a face: Create's menu row, or a page's Add match or Add training.
  const opener = useRef<HTMLElement | null>(null)

  // New event: the fields a valid draft needs.
  const [kind, setKind] = useState<Kind>('training')
  const [date, setDate] = useState(localTodayISO)
  const [time, setTime] = useState('')
  // TRAK-806: the weekly repeat; until the coach turns it on, its weekday follows the date.
  const [repeat, setRepeat] = useState<Repeat>(() => blankRepeat(localTodayISO()))
  // TRAK-635: a training needs its title here too; an Other event is named by it.
  const [title, setTitle] = useState('')
  const [opponent, setOpponent] = useState('')
  const [homeAway, setHomeAway] = useState<'' | 'home' | 'away'>('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // Imad, 24 Oct: a new event's squad, chosen here; until then the squad last picked. null is every squad.
  const [squadPick, setSquadPick] = useState<string | null | undefined>(undefined)
  const [award, setAward] = useState<AwardDraft>(BLANK_AWARD)
  const squad = squadPick === undefined ? coachSquad.squad : squadPick

  // TRAK-424: New event opens on the day picked in Schedule's calendar, else today.
  const show = useCallback((next: string) => {
    setError(null)
    if (next === 'event') { const day = createDay() ?? localTodayISO(); setDate(day); setRepeat(blankRepeat(day)) }
    if (next === 'award') setAward(BLANK_AWARD)
    if (next !== 'fab' && next !== 'menu') opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setView(next as View)
  }, [])
  const close = () => show('fab')
  // A form that grew out of the button goes with it, as on a page without a tab bar.
  const adrift = formOpen && !laptop && !hasButton
  useEffect(() => { if (adrift) show('fab') }, [adrift, show])
  // TRAK-689: Matches' Add match and Training's Add training open New event here, with their type.
  useEffect(() => {
    const open = (event: Event) => { if (!eventsOn) return comingSoon(); setKind((event as CustomEvent<Kind>).detail); show('event') }
    window.addEventListener(NEW_EVENT, open)
    return () => window.removeEventListener(NEW_EVENT, open)
  }, [eventsOn, comingSoon, show])

  const datePassed = pastDateProblem(date, localTodayISO())
  // A match already played, or a training already held: saved published and opened where it is finished.
  const held = !!datePassed && (kind === 'match' ? gamesOn : kind === 'training' && trainingOn)
  // TRAK-407: the date pickers name days and months in the language showing (English as before).
  const dates = currentLanguage() === 'en' ? 'en-GB' : currentLanguage()
  const eventForm = (): EventForm => ({ ...blankForm(date), kind, time, title: kind === 'match' ? '' : title, opponent: kind === 'match' ? opponent : '', homeAway: kind === 'match' ? homeAway : '', squad })
  // TRAK-806: a match never repeats, and a past date is saved as published at once or not at all. The event's own day is one of
  // the repeat's days, as on the event's page.
  const canRepeat = kind !== 'match' && !datePassed
  const repeating = repeat.on && canRepeat
  const weekly: Repeat = { ...repeat, days: repeatDays({ form: eventForm(), repeat }) }
  const weeks = repeating ? seriesDates(date, weekly.until, weekly.days).length : 1
  const pickDay = (day: string) => { setDate(day); if (!repeat.on) setRepeat(blankRepeat(day)); setError(null) }
  // Leaving closes the shape first: on a page that doesn't remount it would otherwise stay open (Tarek, #319).
  const go = (to: string, options?: NavigateOptions) => { close(); navigate(to, options) }
  /** Saves the draft: a new event starts unpublished, and families never see a draft. `page` then opens the event's
   *  own page (More details); otherwise the coach stays where they are. */
  const save = async (then: 'stay' | 'page') => {
    if (!user || saving) return
    const draft = eventForm()
    const problem = formProblem(draft) ?? (held ? null : pastDateProblem(draft.date, localTodayISO())) ?? (repeating ? repeatProblem(draft, weekly) : null)
    if (problem) { setError(problem); return }
    if (!coachSquad.ready) { setError(coachSquad.retry()); return }
    setSaving(true)
    const events = () => supabase.from('coach_calendar_events')
    // A repeat that ends on its first day is one event, as on the event's page.
    const made = weeks > 1 ? seriesRows(draft, weekly, crypto.randomUUID()) : [formToRow(draft)]
    const { data, error: failed } = await events().insert(made.map(row => ({ ...row, ...newDraftFields(user.id, squad) }))).select('id')
    const id = data?.[0]?.id
    if (failed || !id) { setSaving(false); setError(clashMessage(failed) ?? t('coachSchedule:couldntSaveDraft')); return }
    let to = then === 'page' ? eventPagePath(id) : null
    if (held) {
      // The save stands either way; a refused publish leaves the draft, on its page.
      const published = await events().update({ published: true }).eq('id', id).select('id')
      if (published.error || !published.data?.length) toast.error(t('coachSchedule:savedNotPublished', { count: 1, why: clashMessage(published.error) ?? t('coachSchedule:tapPublishAgain') }))
      else { askToEmailFamilies(); to = kind === 'training' ? `/coach/training/${id}/here` : `/coach/matches/${id}?tab=evaluation` }
    }
    setSaving(false)
    setTime(''); setTitle(''); setOpponent(''); setHomeAway(''); setRepeat(blankRepeat(date))
    onSaved?.()
    // More details: the draft is saved before its page opens, and says so.
    if (made.length > 1) toast.success(t('coachSchedule:savedSeriesDrafts', { count: made.length }))
    else if (to && !held) toast.success(t('coachSchedule:draftSaved'))
    if (to) return go(to)
    close()
    if (made.length === 1) toast.success(t('coachSchedule:draftSavedPublish'))
  }

  const choose = (id: string) => {
    setError(null)
    // TRAK-715: on a laptop it opens in the pop-up over the page; a phone still goes to the Assessment page.
    if (id === 'assess') { if (laptop) show('assess'); else go('/coach/assess') }
    else if (id === 'event') { if (eventsOn) show('event'); else { close(); comingSoon() } }
    // TRAK-793 (Kostas, 10 Dec): on a laptop Send a task opens in the pop-up; a phone goes to Tasks, at its form, as
    // Post announcement goes to Announcements.
    else if (id === 'task') { if (laptop) show('task'); else go(COACH_SCREEN_PATH.sentTasks, { state: { write: true } }) }
    else if (id === 'award') show(id)
    // TRAK-670: from "+", the page stays on its form; its menu row opens it at what was posted.
    // TRAK-714: on a laptop it opens in the pop-up and the coach stays on their page; a phone still goes to the page.
    else if (id === 'announcement') { if (laptop) show('announcement'); else go('/coach/announcements', { state: { write: true } }) }
  }
  const rows: MorphRow[] = [
    // Imad, 16 Oct (Kostas's item 9): assessing is one of the coach's quick actions.
    { id: 'assess', label: t('coachSchedule:assessPlayer'), icon: <ClipboardPen /> },
    { id: 'event', label: t('coachSchedule:newEvent'), icon: <CalendarPlus /> },
    ...(tasksOn ? [{ id: 'task', label: t('coachTasks:sendTask'), icon: <ListChecks /> }] : []),
    ...(announcementsOn ? [{ id: 'announcement', label: t('coachTasks:postAnnouncement'), icon: <Megaphone /> }] : []),
    ...(awardsOn ? [{ id: 'award', label: t('coachTasks:giveAnAward'), icon: <Award /> }] : []),
  ]

  // In the tab bar the pickers open upward: opening down ran off the screen (Imad, 16 Oct).
  const pickers = `space-y-3 ${!laptop ? `[&_[role=listbox]]:top-auto [&_[role=listbox]]:bottom-[calc(100%+6px)] [&_[role=listbox]]:origin-bottom
    [&_[aria-label$=calendar]]:top-auto [&_[aria-label$=calendar]]:bottom-[calc(100%+8px)] [&_[aria-label$=calendar]]:origin-bottom-left` : ''}`

  const eventFace = <div className={pickers}>
    <SegmentedControl label={t('coachSchedule:eventType')} value={kind} onValueChange={v => { setKind(v as Kind); setError(null) }}
      options={[{ value: 'training', label: t('coachSchedule:kindTraining') }, { value: 'match', label: t('coachSchedule:kindMatch') }, { value: 'other', label: t('coachSchedule:kindOther') }]} />
    {/* Its own row, labelled like Date and Start, so it never reads as part of Training / Match. */}
    {coachSquad.squads.length >= 2 && <div className="arc-trak-field grid gap-1.5">
      <span aria-hidden="true">{t('nav:squad')}</span>
      <SegmentedControl label={t('nav:squad')} value={squad ?? ''} onValueChange={v => setSquadPick(v || null)}
        options={[...coachSquad.squads.map(s => ({ value: s, label: s })), { value: '', label: t('coachHome:allSquads') }]} />
    </div>}
    {kind !== 'match' && <input aria-label={kind === 'other' ? t('coachSchedule:whatIsIt') : t('coachSchedule:title')} value={title} onChange={e => { setTitle(e.target.value); setError(null) }}
      placeholder={kind === 'other' ? t('coachSchedule:titleExampleOther') : t('coachSchedule:trainingTitleExample')} className={field} />}
    {kind === 'match' && <>
      <input aria-label={t('coachSchedule:opponent')} value={opponent} onChange={e => { setOpponent(e.target.value); setError(null) }}
        placeholder={t('coachSchedule:opponent')} className={field} />
      <HomeAway value={homeAway} onChange={v => { setHomeAway(v); setError(null) }} />
    </>}
    {/* One per row: each picker's panel opens across the form's full width. */}
    <DatePicker label={t('coachSchedule:date')} className="arc-trak-field" value={dayAsDate(date)} clearable={false}
      onChange={d => { if (d) pickDay(dateAsDay(d)) }} placeholder={t('coachSchedule:pickDate')}
      format={{ weekday: 'short', day: 'numeric', month: 'short' }} locale={dates} />
    <TimePicker label={kind === 'match' ? t('coachSchedule:kickoff') : t('coachSchedule:start')} className="arc-trak-field" value={time}
      onChange={picked => { setTime(picked); setError(null) }} minuteStep={5} format="24h" placeholder={t('coachSchedule:pickTime')} emptyAt="17:00" />
    {/* TRAK-806: the same repeat as the event page's When pencil, asked before anything is saved. */}
    {canRepeat && <div className="grid gap-3">
      <Switch label={t('coachSchedule:repeatsWeekly')} checked={repeat.on} onCheckedChange={on => { setRepeat({ ...repeat, on }); setError(null) }} />
      {repeat.on && <>
        <ChipGroup label={t('coachSchedule:repeatOn')} options={WEEKDAYS.map((_, day) => ({ value: String(day), label: t(WEEKDAY_WORD[day]) }))}
          value={weekly.days.map(String)} onValueChange={next => { setRepeat({ ...repeat, days: next.map(Number) }); setError(null) }} />
        <DatePicker label={t('coachSchedule:endsOn')} className="arc-trak-field" value={dayAsDate(repeat.until)} clearable={false}
          onChange={d => { if (d) { setRepeat({ ...repeat, until: dateAsDay(d) }); setError(null) } }} placeholder={t('coachSchedule:pickLastDate')}
          format={{ weekday: 'short', day: 'numeric', month: 'short' }} locale={dates} />
      </>}
    </div>}
    {/* TRAK-127: New event is for what's coming, except a match already played or a training already held (`held`). */}
    {(held ? error : datePassed ?? error) && <p role="alert" className="text-note text-danger">{held ? error : datePassed ?? error}</p>}
    {held ? <Button size="md" className="w-full" loading={saving} onClick={() => void save('page')}>{kind === 'match' ? t('coachSchedule:saveAndEvaluate') : t('coachSchedule:saveAndTakeRegister')}</Button>
      : <div className="flex gap-2">
        <Button size="md" variant="ghost" className="flex-1" disabled={!!datePassed || saving} onClick={() => void save('page')}>{t('coachSchedule:moreDetails')}</Button>
        <Button size="md" className="flex-1" loading={saving} disabled={!!datePassed} onClick={() => void save('stay')}>{weeks > 1 ? t('coachSchedule:saveDrafts', { count: weeks }) : t('coachSchedule:saveDraft')}</Button>
      </div>}
  </div>

  const faces: MorphFace[] = [{ id: 'event', title: t('coachSchedule:newEvent'), content: eventFace },
    ...(laptop ? [{ id: 'task', title: t('coachTasks:sendTask'), content: <CoachTaskCompose className={pickers} onSent={close} /> }] : []),
    { id: 'award', title: t('coachTasks:giveAnAward'), content: <GiveAwardForm className={pickers} draft={award} onDraft={setAward} onGiven={close} /> },
    // Posted: the pop-up closes, and Announcements reads its list again when it next shows.
    ...(laptop ? [{ id: 'announcement', title: t('coachTasks:newAnnouncement'), content: <AnnouncementForm inPopup squads={coachSquad.squads}
      picked={coachSquad.squad} known={coachSquad.ready} onPosted={() => { close(); void queryClient.invalidateQueries({ queryKey: ['coach-announcements'] }) }} /> }] : []),
    // Saved: the pop-up closes, and the page behind reads its assessments again.
    ...(laptop ? [{ id: 'assess', title: t('coachSchedule:assessPlayer'), content: <Suspense fallback={<LoadingSkeleton label={t('coachAssess:loadingAssessment')} rows={2} />}>
      <AssessmentForm onDone={() => { close(); onSaved?.(); void queryClient.invalidateQueries({ queryKey: ['coach'] }) }} />
    </Suspense> }] : [])]
  const inDialog = (id: string) => laptop && DIALOG_FACES.has(id)
  // While a face is in the pop-up, the button stays closed behind it.
  const dialogFace = faces.find(face => face.id === view && inDialog(face.id))
  const returnFocus = useReturnFocus(opener, createButton)
  return <CreateContext.Provider value={{ view: dialogFace ? 'fab' : view, rows, faces: faces.filter(face => !inDialog(face.id)), show, choose, button: createButton }}>
    {children}
    <CreateDialog face={dialogFace} onClose={close} returnFocusTo={returnFocus} />
  </CreateContext.Provider>
}

/** The coach's "+". `bar`: round, in the phone's glass tab bar, growing upward. `top`: "+ Create" at a laptop's top right, growing down.
 *  `quiet`: white, on an opened page (design rules A7b); its menu and forms stay as they are. It is called Create on every screen. */
export function CoachCreate({ placement, quiet }: { placement: 'bar' | 'top'; quiet?: boolean }) {
  const { t } = useTranslation()
  const create = useContext(CreateContext)
  const keyboard = useKeyboardInset()
  const bar = placement === 'bar'
  // TRAK-406: "+ Create" is as wide as its word in the language showing ("+ Δημιουργία" is wider), at least 104 px.
  const topWidth = useTopButtonWidth(t('nav:create'))
  if (!create) return null
  return <ActionMorph label={t('nav:create')} anchor={bar ? 'bottom' : 'top'} lift={bar ? keyboard : 0}
    // At the top the root needs a size of its own: in the bar the slot gives it one.
    className={[bar ? '' : 'arc', quiet ? 'create-quiet' : ''].join(' ').trim() || undefined} style={bar ? undefined : { width: topWidth, height: 44 }} rows={create.rows}
    view={create.view} onViewChange={create.show} onSelect={create.choose} buttonRef={create.button} faces={create.faces}
    trigger={bar
      ? <Plus size={22} strokeWidth={2.2} aria-hidden="true" />
      : <><Plus size={16} strokeWidth={2.2} aria-hidden="true" />{t('nav:create')}</>} />
}

/** TRAK-1061 (Kostas, 29 Dec): the phone's bar stays full size while "+" is open, and grows back if "+" was pressed on a
 *  scrolled page. The form hangs from "+", which the shrinking bar moves in from the edge: an iPhone scrolls the page when
 *  its keyboard opens, and the form went off the left of the screen. */
export function CoachTabBar(props: GlassTabBarProps) {
  // A form in the laptop's pop-up isn't the button's: its view is then 'fab'.
  const open = (useContext(CreateContext)?.view ?? 'fab') !== 'fab'
  const [compact, setCompact] = useState(false)
  if (open && compact) setCompact(false)
  return <GlassTabBar {...props} compact={compact} onCompactChange={setCompact} collapseOnScroll={!open} />
}

/** TRAK-711: Create's pop-up on a laptop, filled with one of its faces. Escape, Close and a press outside shut it,
 *  keeping what was typed, as the button's own Close does. A short form sits near the top and clips nothing, so a
 *  date or time picker opens below its field, over the pop-up's edge instead of being cut off by it, as on a phone
 *  (Imad, 23 Oct). A tall one (TRAK-715) sits in the middle and scrolls inside. */
function CreateDialog({ face, onClose, returnFocusTo }: { face?: MorphFace; onClose: () => void; returnFocusTo: RefObject<HTMLElement | null> }) {
  return <BottomSheet className="arc" roomForPickers={!face || !TALL_FACES.has(face.id)} open={!!face} onOpenChange={open => { if (!open) onClose() }} title={face?.title ?? ''} returnFocusTo={returnFocusTo}>
    {face?.content}
  </BottomSheet>
}

/** Closing hands focus back to what opened the face (a page's Add match), or to Create when that has gone (its menu row). */
function useReturnFocus(opener: RefObject<HTMLElement | null>, createButton: RefObject<HTMLButtonElement | null>) {
  return useMemo<RefObject<HTMLElement | null>>(() => ({
    get current() { const from = opener.current; return from?.isConnected && from !== document.body ? from : createButton.current },
  }), [opener, createButton])
}

/** The laptop's "+ Create" needs a size of its own (ActionMorph morphs from it): its word, plus the "+" and padding. */
function useTopButtonWidth(word: string) {
  return useMemo(() => {
    const MIN = 104, AROUND = 14 * 2 + 16 + 6 + 4 // padding, the "+", the gap, a little room
    if (typeof document === 'undefined') return MIN
    const context = document.createElement('canvas').getContext('2d')
    if (!context) return MIN
    const style = getComputedStyle(document.body)
    context.font = `600 15px ${style.fontFamily}`
    return Math.max(MIN, Math.ceil(context.measureText(word).width + AROUND))
  }, [word])
}
