import { StatusPill } from '@/components/trak/standard/StatusPill'
import { i18n, useTranslation } from '@/lib/i18n'
import { TRAINING_WORD } from '@/lib/training/words'
import { shown as shownWord } from '@/lib/squad/trait-words'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { Check, ChevronRight, History, Info, X } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useCoachSquad } from '@/lib/coach-squad'
import { localTodayISO, phoneEventTime } from '@/lib/event-time'
import { splitTrainings, trainingMinutes } from '@/lib/training/sessions'
import { useTrainingEnded } from '@/lib/training/ended'
import { herePath, planPath } from '@/lib/training/plans'
import { registerProblem } from '@/lib/event-register'
import { nextTraining, searchPast, trainingBadge, type Phase } from '@/lib/training/next'
import { gameWhen } from '@/components/coach/games/useGames'
import { venueName } from '@/lib/venue-link'
import {
  useDrafts, useHere, useNotes, usePastTrainings, usePlannedTrainings, useRegisters, useTrainings, type Draft, type Training,
} from '@/components/coach/training/useTraining'
import { NotesForm } from '@/components/coach/training/NotesForm'
import { EVENT_COLOR, startedLocked } from '@/lib/coach-events'
import { squadName } from '@/lib/coach-week'
import { openNewEvent } from '@/lib/create-day'
import { PastPlanSheet } from '@/components/coach/training/PastPlanSheet'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { PitchViewRoute, ToTab, TrainingRoute } from './CoachTrainingPlan'
import { AllDrills, ClubDrillPage, ClubDrills, DrillPage, LibraryHome, PracticePage } from './DrillLibrary'
import { LoadError, ONE_COLUMN } from '@/components/trak'
import { Button } from '@/components/arc/button/button'
import { EmptyState } from '@/components/arc/empty-state/empty-state'
import { EmptyScene } from '@/components/arc/blocks/empty-states/empty-states'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { SplitButton } from '@/components/arc/split-button/split-button'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { NEXT_STEP_SMALL, NEXT_STEP_WIDTH } from '@/components/coach/next-step'
import { RegisterPopUp } from '@/components/coach/RegisterPopUp'
import { SearchField } from '@/components/arc/search-field/search-field'
import { GlassSegmented } from '@/components/arc/glass-segmented/glass-segmented'
import { HeroListOutline, SearchListOutline } from '@/components/coach/Outline'
import { EditIcon } from '@/components/trak/IconAction'
import { PageTop } from '@/components/coach/PageTop'
import { BTN, CARD, LIST, LIST_ROW, MORE, PAST_ROW, ROW_BAR, RowWhen, SectionHeading, SquadBadge } from '@/components/coach/pitch-ready'
import { PhotoCard } from '@/components/coach/PhotoCard'
import { shownTitle } from '@/lib/event-title'
import { dayAtTime } from '@/lib/day-at-time'

/* TRAK-294 (Training 1/5, spec TRAK-293): Training home, behind the academy's training switch. Sessions lists the
   coach's trainings from Schedule (Coming up, then Last week); Drills holds My drills, then the Library's tiles.
   Homework and Value of the month are parked (TRAK-293). TRAK-295 (Training 2/5): a training coming up says whether
   it's planned; Plan this session and New session asked how (TRAK-339: no more), and a plan has its own pages. TRAK-296: a
   drill can be added to the next training not planned yet. TRAK-298: Last week says which trainings are closed (ended
   with their register taken) and opens each one's page. TRAK-310 (Kostas, 29 Oct): a training coming up has View plan
   and Edit plan, or Create plan, and New session is gone, since every training coming up has its own Create plan.
   TRAK-311 (Kostas, 29 Oct): View plan opens View, and a training last week has the same buttons. TRAK-339 (Training
   redo 1/5, spec TRAK-338): Sessions is laid out like Matches, from the 2 Nov prototype; see below. TRAK-387 (Drill
   Library 3/11): Drills is the new Library (DrillLibrary.tsx); the coach's own drills left it (Kostas, 8 Nov). */

export const TRAINING_PATH = '/coach/training'
const PAST_PATH = `${TRAINING_PATH}/past`
/** Kostas, 3 Nov: the mockup's row of four; the rest one tap away. */
const UPCOMING_SHOWN = 4
/** Schedule's quick hand-over (TRAK-182 part 8): New event, on its first step, with Training picked. */
const linkClass = 'rounded text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

export default function CoachTraining() {
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  // As the Library's pages do: a page the coach opens (a plan once saved, too) starts at its top; Back (POP) is left to
  // the browser, which returns them to their place.
  useLayoutEffect(() => {
    if (navigation !== 'POP') (document.scrollingElement ?? document.documentElement).scrollTo(0, 0)
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps -- only a new page moves to the top

  return (
    <Routes>
      <Route index element={<SessionsView />} />
      <Route path="past" element={<PastTrainings />} />
      {/* TRAK-387 (Drill Library 3/11): Drills is the new Library. */}
      <Route path="drills" element={<Page view="drills"><LibraryHome /></Page>} />
      {/* TRAK-935: My drills is Saved drills on the Drills page; Change any practice is gone (drills/* below). */}
      <Route path="drills/mine" element={<Navigate to={`${TRAINING_PATH}/drills?show=saved`} replace />} />
      <Route path="drills/all" element={<AllDrills />} />
      <Route path="drills/club" element={<ClubDrills />} />
      <Route path="drills/club/:clubId" element={<ClubDrillPage />} />
      <Route path="drills/kind/:kind" element={<PracticePage />} />
      <Route path="drills/d/:drillId" element={<DrillPage />} />
      <Route path="drills/*" element={<Navigate to={`${TRAINING_PATH}/drills`} replace />} />
      {/* TRAK-456: a training's page, built like a match's: Logistics, Training plan and After training tabs (?tab=). */}
      <Route path=":eventId" element={<TrainingRoute />} />
      {/* Plan session and Who's here were pages of their own; an open tab or an older link lands on the tab. */}
      <Route path=":eventId/plan" element={<ToTab tab="plan" />} />
      <Route path=":eventId/here" element={<ToTab tab="after" />} />
      <Route path=":eventId/view" element={<PitchViewRoute />} />
      {/* TRAK-309: View was Run it, at /run. An open tab or an older link (Home's Today card) still lands on it. */}
      <Route path=":eventId/run" element={<Navigate to="../view" relative="path" replace />} />
      <Route path="*" element={<Navigate to={TRAINING_PATH} replace />} />
    </Routes>
  )
}

function Page({ view, children }: { view: 'sessions' | 'drills'; children: ReactNode }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const coachSquad = useCoachSquad(user?.id)
  return (
    <div className="min-h-screen bg-ground pb-28">
      <div className={ONE_COLUMN}>
        {/* Kostas, 30 Oct: no visible title ("training" too repetitive). TRAK-422 (Kostas, 13 Nov): every coach page has
            the one title, Training too, with its Sessions / Drills switch beside it. */}
        <PageTop title={t('nav:training')} pill={<SquadBadge>{coachSquad.everySquad ? t('coachHome:allSquads') : squadName(coachSquad.squad)}</SquadBadge>}>
          {/* TRAK-431 (Kostas, 16 Nov): every page's tabs are Squad's big glass pill. */}
          <div className="arc w-full tablet:w-[320px]">
            <GlassSegmented label={t('coachTraining:trainingView')} value={view} fullWidth
              options={[{ value: 'sessions', label: t('coachTraining:tabSessions') }, { value: 'drills', label: t('nav:drills') }]}
              onValueChange={next => navigate(next === 'drills' ? `${TRAINING_PATH}/drills` : TRAINING_PATH)} />
          </div>
        </PageTop>
        {children}
      </div>
    </div>
  )
}

/* ── Sessions ───────────────────────────────────────────────────────────── */

/* TRAK-339 (Training redo 1/5, spec TRAK-338, 2 Nov prototype): laid out like Matches. TRAK-577: in Matches' pitch-ready
   look (TRAK-576), one column on every screen: the Next training card (where it is in its loop and its one next action),
   the open drafts straight under it (amber while any is open), the trainings to come as bold bordered cards with the
   training stripe, and Past trainings at the very bottom (Kostas, 2 Nov). After a training, its Notes are asked on the
   card. */


function SessionsView() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const coachSquad = useCoachSquad(user?.id)
  const navigate = useNavigate()
  const trainings = useTrainings()
  const planned = usePlannedTrainings()
  const registers = useRegisters()
  const notes = useNotes()
  const drafts = useDrafts()
  const past = usePastTrainings()
  const location = useLocation()
  // TRAK-340: back from saving a plan, say so and offer the next one not planned yet.
  const [savedPlan, setSavedPlan] = useState<string | null>(() => (location.state as { savedPlan?: string } | null)?.savedPlan ?? null)
  // The countdown's end moves the card on, so the clock is read again then.
  const [now, setNow] = useState(() => Date.now())
  const [closed, setClosed] = useState<string | null>(null)
  const [allUpcoming, setAllUpcoming] = useState(false)
  // TRAK-305: All or one squad, as picked at the top of the frame.
  const { everySquad } = coachSquad
  const inView = (trainings.data ?? []).filter(t => everySquad || coachSquad.eventInSquad(t.squad))
  const isToday = (training: Training) => phoneEventTime(training).date === localTodayISO()
  const next = nextTraining(inView, now, id => !!notes.data?.has(id), isToday)
  const upcoming = splitTrainings(inView, now).comingUp
  const pastInView = (past.data ?? []).filter(t => everySquad || coachSquad.eventInSquad(t.squad))
  const reads = [trainings, planned, registers, notes, drafts]
  const justSaved = savedPlan ? inView.find(t => t.id === savedPlan) : undefined
  const nextToPlan = justSaved ? upcoming.find(t => t.id !== justSaved.id && !planned.data?.has(t.id)) : undefined

  return (
    <Page view="sessions">
      {reads.some(r => r.error) ? <LoadError what={t('coachTraining:yourTrainingsWhat')} onRetry={() => reads.forEach(r => void r.refetch())} retrying={reads.some(r => r.isFetching)} />
        : reads.some(r => r.isPending) ? <HeroListOutline label={t('coachTraining:loadingTrainings')} />
        : <div className="grid gap-6 sm:gap-7">
          {closed && <div role="status" className={`${CARD} arc flex flex-wrap items-center gap-3 px-5 py-3.5`}>
            <Check aria-hidden size={18} className="text-success" />
            <p className="min-w-0 flex-1 text-[15px] text-ink"><span className="font-medium">{t('coachTraining:closedMsg', { title: closed })}</span>
              <span className="text-ink-2">{t('coachTraining:nowInPast')}</span></p>
            <button type="button" className={BTN} onClick={() => navigate(PAST_PATH)}>{t('coachTraining:pastTrainings')}</button>
            <button type="button" aria-label={t('coachTraining:closeMessage')} onClick={() => setClosed(null)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-3 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X aria-hidden size={16} /></button>
          </div>}

          {justSaved && <div role="status" className={`${CARD} arc flex flex-wrap items-center gap-3 px-5 py-3.5`}>
            <Check aria-hidden size={18} className="text-success" />
            <p className="min-w-0 flex-1 text-[15px] text-ink"><span className="font-medium">{t('coachTraining:planSavedFor', { title: shownTitle(justSaved), day: gameWhen(justSaved).day })}</span>
              {nextToPlan && <span className="text-ink-2">{t('coachTraining:nextToPlan', { title: shownTitle(nextToPlan), day: gameWhen(nextToPlan).day })}</span>}</p>
            {nextToPlan && <Button size="sm" onClick={() => navigate(planPath(nextToPlan.id))}>
              {t(drafts.data?.has(nextToPlan.id) ? 'coachTraining:continueNamed' : 'coachTraining:planNamed', { title: shownTitle(nextToPlan) })}</Button>}
            <button type="button" aria-label={t('coachTraining:closeMessage')} onClick={() => setSavedPlan(null)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-3 hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><X aria-hidden size={16} /></button>
          </div>}

          {/* TRAK-577: one column. TRAK-589 (Kostas, 25 Nov): no Open drafts box; a draft is the amber Draft badge on its card and row. */}
          {next ? <NextTraining key={next.training.id} draft={drafts.data?.get(next.training.id)} training={next.training} phase={next.phase} planned={!!planned.data?.has(next.training.id)}
            sessionId={registers.data?.get(next.training.id) ?? null} onStart={() => setNow(Date.now())}
            onClosed={() => setClosed(shownTitle(next.training))} />
            : <div className={`${CARD} arc`}>
              {/* Imad, 23 Dec: Arc's Empty states look, as Matches'. */}
              <EmptyScene scene="training" title={t('coachTraining:noTrainingComing')}
                action={<Button onClick={() => openNewEvent('training')}>{t('coachTraining:addTraining')}</Button>} />
            </div>}

          {upcoming.length > 0 && <section aria-labelledby="upcoming" className="grid min-w-0 gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <SectionHeading id="upcoming">{t('coachTraining:upcomingTrainings')}</SectionHeading>
              {upcoming.length > UPCOMING_SHOWN && <button type="button" className={MORE} onClick={() => setAllUpcoming(!allUpcoming)}>
                {allUpcoming ? t('coachTraining:showFewer') : t('coachTraining:showAll', { count: upcoming.length })}</button>}
            </div>
            <ul className={LIST}>
              {(allUpcoming ? upcoming : upcoming.slice(0, UPCOMING_SHOWN)).map(training => {
                const { day, time } = gameWhen(training)
                const badge = trainingBadge({ phase: 'before', planned: !!planned.data?.has(training.id),
                  draft: drafts.data?.has(training.id) })
                return <TrainingRow key={training.id} training={training} badge={badge}
                  when={{ day: isToday(training) ? t('coachHome:today') : day, time }} line={[everySquad ? training.squad : null]} />
              })}
            </ul>
          </section>}

          <button type="button" className={PAST_ROW} onClick={() => navigate(PAST_PATH)}>{t('coachTraining:pastTrainings')}
            {past.data && <span className="ml-auto text-sm tabular-nums text-ink-3">{pastInView.length}</span>}
            <ChevronRight aria-hidden size={18} className={past.data ? 'text-ink-3' : 'ml-auto text-ink-3'} /></button>
        </div>}
    </Page>
  )
}

/** The training the card shows. TRAK-584 (Kostas, 25 Nov; mockup T3mPZUwXMG2fMJw9ZzytPG): in the Next match card's style
 *  (CoachGames' NextGame). A "Next training" label over its name; no loop stepper (as TRAK-333 took the match's away); the
 *  badge as Matches' (cardBadge); one split button, the next thing to do with the training's other pages behind the
 *  chevron; the countdown always, ending on Started, then Finished. After the training, Notes opens in a sheet, as
 *  Evaluate opens a match's. The message to families is edited in Events, as a match's is. */
function NextTraining({ training, phase, planned, draft, sessionId, onStart, onClosed }: {
  training: Training; phase: Phase; planned: boolean; draft: Draft | undefined; sessionId: string | null; onStart: () => void; onClosed: () => void
}) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [copying, setCopying] = useState(false)
  const [noting, setNoting] = useState(false)
  const [taking, setTaking] = useState(false)
  const { user } = useAuth()
  const { day, time, academy } = gameWhen(training)
  const minutes = trainingMinutes(training)
  // TRAK-493: once the training is over it says "Finished", never "Started". TRAK-874: said once, as its status.
  const ended = useTrainingEnded(training)
  const started = startedLocked(training)
  const badge = cardBadge({ phase: ended ? 'after' : phase, started, planned, draft: !!draft })
  // Who's here opens as the register does everywhere else: published, not cancelled, started.
  const registerWhy = registerProblem({ ...training, event_type: 'training' }, new Date())
  // TRAK-456: a plan, written or not, is the training page's Training plan tab.
  const plan = () => navigate(planPath(training.id))
  const viewPlan = { label: t('coachMatches:actViewPlan'), onSelect: plan }
  const logistics = { label: t('coachMatches:actLogistics'), onSelect: () => navigate(`${TRAINING_PATH}/${training.id}?tab=logistics`) }
  const action = phase === 'after'
    // TRAK-875 (Imad, 17 Dec): no register yet, so Take register first, here in a pop-up, then "How did it go?"; Notes
    // stays behind the chevron.
    ? !sessionId && !registerWhy
      ? { label: t('coachHome:takeRegister'), onClick: () => setTaking(true),
          more: [{ label: t('coachTraining:loopNotes'), onSelect: () => setNoting(true) }, ...(planned ? [viewPlan, logistics] : [logistics])] }
      : { label: t('coachTraining:loopNotes'), onClick: () => setNoting(true), more: planned ? [viewPlan, logistics] : [logistics] }
    : phase === 'day' && started
      ? { label: t('coachTraining:loopHere'), onClick: () => navigate(herePath(training.id)), disabled: !!registerWhy && !sessionId, more: planned ? [viewPlan, logistics] : [logistics] }
      : planned ? { label: viewPlan.label, onClick: plan, more: [logistics] }
      : draft ? { label: t('coachTraining:continuePlan'), onClick: plan, more: [logistics] }
      : { label: t('coachTraining:planSession'), onClick: plan, more: [{ label: t('coachTraining:usePastPlan'), onSelect: () => setCopying(true) }, logistics] }

  const today = phase !== 'before' && phoneEventTime(training).date === localTodayISO()
  // TRAK-864 (Pen): on the training-ground photo, its start in kit lettering over the name; the line under it is where
  // and how long, so the day and time are said once.
  return (
    <>
      <PhotoCard id="next-training" kind="training" href={`${TRAINING_PATH}/${training.id}`} heading={t('coachTraining:nextTraining')}
        day={today ? t('coachHome:today') : day} time={time} title={shownTitle(training)} academy={academy}
        details={[venueName(training.venue), minutes ? t('coachHome:minutes', { count: minutes }) : null].filter(Boolean).join(', ')}
        status={<StatusPill tone={trainingTone(badge.label)} mark={badge.label !== 'No plan'}>{shownWord(TRAINING_WORD, badge.label)}</StatusPill>} startsAt={training.starts_at} countdownLabel={t('coachTraining:startsIn')} onStart={onStart}>
        <span className="arc pine-buttons"><SplitButton className={NEXT_STEP_WIDTH} label={action.label} onClick={action.onClick} disabled={'disabled' in action && action.disabled}
          actions={action.more} /></span>
      </PhotoCard>

      <PastPlanSheet open={copying} onOpenChange={setCopying} training={training} />
      {user && <RegisterPopUp open={taking} onOpenChange={setTaking} event={{ ...training, event_type: 'training' }} coachId={user.id}
        sessionId={null} description={[shownTitle(training), dayAtTime(day, time)].filter(Boolean).join(', ')} onSaved={() => {}} onNotesSaved={onClosed} />}
      <BottomSheet className="arc" open={noting} onOpenChange={setNoting} detents={[0.92]} title={t('coachTraining:loopNotes')}
        description={[shownTitle(training), dayAtTime(day, time)].filter(Boolean).join(', ')}>
        <div className="pb-4"><NotesForm training={training} planned={planned} onReview={plan} onClosed={() => { setNoting(false); onClosed() }} /></div>
      </BottomSheet>
    </>
  )
}

/** TRAK-584: the Next training card's badge, as Matches' (lib/games/loop STATE): No plan and Draft wait on the
 *  coach; Plan ready is a match's Plan shared (a training plan is the coach's own); Started and Finished are a match's
 *  Locked at kick-off and Full time. */
function cardBadge({ phase, started, planned, draft }: { phase: Phase; started: boolean; planned: boolean; draft: boolean }) {
  if (phase === 'after') return { label: shownWord(TRAINING_WORD, 'Finished'), tone: 'neutral' }
  if (started) return { label: i18n.t('coachTraining:started'), tone: 'neutral' }
  if (planned) return { label: shownWord(TRAINING_WORD, 'Plan ready'), tone: 'success' }
  return draft ? { label: shownWord(TRAINING_WORD, 'Draft'), tone: 'attention' } : { label: shownWord(TRAINING_WORD, 'No plan'), tone: 'attention' }
}

/** TRAK-968 (Mist): Plan ready ticks; Draft and No plan wait on the coach (No plan without its mark, Imad 22 Dec);
 *  Today, Finished and the attendance are plain facts. `label` is trainingBadge's own word, before it's translated. */
const trainingTone = (label: string) => label === 'Plan ready' ? 'done' : label === 'Draft' || label === 'No plan' ? 'needs' : 'fact'

/** A training in a list (Upcoming, Past), as Matches' rows (TRAK-591): its name and when, its status in plain words, and
 *  the whole row opens it. TRAK-852: a row in the list's one panel, the training's colour a thin bar in it. TRAK-875: a
 *  row with Take register beside it has no status word: the button says it. */
function TrainingRow({ training, when, line, badge, action }: { training: Training; when?: { day: string; time: string | null }; line: (string | null | undefined)[]; badge: { label: string; tone: string } | null
  /** TRAK-875: a button beside the row (Take register), outside its link so nothing nests. */
  action?: ReactNode }) {
  const shownLine = line.filter(Boolean).join(', ')
  return <li className={action ? 'flex items-center' : undefined}>
    <Link to={`${TRAINING_PATH}/${training.id}`} className={action ? `${LIST_ROW} min-w-0 flex-1` : LIST_ROW}>
      <span aria-hidden="true" className={ROW_BAR} style={{ background: EVENT_COLOR.training }} />
      {when && <RowWhen {...when} />}
      <span className="grid min-w-0 flex-1">
        <span className="break-words text-base font-medium text-ink">{shownTitle(training)}</span>
        {shownLine && <span className="truncate text-[13px] tabular-nums text-ink-2">{shownLine}</span>}
      </span>
      {badge && <StatusPill tone={trainingTone(badge.label)} mark={badge.label !== 'No plan'} className="max-w-[40%]">{shownWord(TRAINING_WORD, badge.label)}</StatusPill>}
    </Link>
    {action && <span className="flex-none pr-4">{action}</span>}
  </li>
}

/* ── Past trainings ─────────────────────────────────────────────────────── */

/** Every training that's over, newest first (Kostas, 30 Oct: Past trainings is a list of its own, not a row on the
 *  front page). TRAK-591 (Kostas, 26 Nov): each row as Upcoming trainings' (as Previous matches are as Your matches):
 *  the whole card opens the training; its badge says who came, else Finished. Its plan and Notes are on its page; a
 *  past plan is reused from the training it's for (Plan session ▾ → Use a past plan). */
function PastTrainings() {
  const { user } = useAuth()
  const { t } = useTranslation()
  const coachSquad = useCoachSquad(user?.id)
  const past = usePastTrainings()
  const registers = useRegisters()
  const [query, setQuery] = useState('')
  const { everySquad } = coachSquad
  const inView = (past.data ?? []).filter(t => everySquad || coachSquad.eventInSquad(t.squad))
  const shown = searchPast(inView.map(t => ({ ...t, note: t.notes?.note ?? '' })), query)
  const here = useHere(inView.flatMap(t => registers.data?.get(t.id) ?? []))
  // TRAK-875: a training with no register is taken from its row, in the register's pop-up.
  const [taking, setTaking] = useState<(typeof inView)[number] | null>(null)

  return (
    <div className="min-h-screen bg-ground pb-28">
      <div className={ONE_COLUMN}>
        <PageTop className="arc" title={t('coachTraining:pastTrainings')} trail={<CoachTrail current={t('coachTraining:pastTrainings')} />} />
        {past.error ? <LoadError what={t('coachTraining:pastWhat')} onRetry={() => void past.refetch()} retrying={past.isFetching} />
          : past.isPending ? <SearchListOutline label={t('coachTraining:loadingPast')} />
          : inView.length === 0 ? <div className="arc"><EmptyState icon={<History size={24} strokeWidth={1.5} />} title={t('coachTraining:noPastYet')}
              description={t('coachTraining:pastKept')} /></div>
          : <div className="grid gap-4">
            <div className="arc max-w-[560px]">
              <SearchField label={t('coachTraining:searchPast')} placeholder={t('coachTraining:searchPastPh')} value={query} onValueChange={setQuery} />
            </div>
            {shown.length === 0 ? <p className="text-[15px] text-ink-2">{t('coachTraining:noPastMatch', { query: query.trim() })}</p>
              : <ul aria-label={t('coachTraining:pastTrainings')} className={LIST}>
                {shown.map(training => {
                  const { day, time } = gameWhen(training)
                  const sessionId = registers.data?.get(training.id)
                  const count = sessionId ? here.data?.get(sessionId) : undefined
                  const noRegister = registers.data && !sessionId && !registerProblem({ ...training, event_type: 'training' }, new Date())
                  return <TrainingRow key={training.id} training={training} line={[day, time, everySquad ? training.squad : null]}
                    badge={noRegister ? null : trainingBadge({ phase: 'after', planned: training.planned, here: count })}
                    action={noRegister && <span className="arc"><Button size={NEXT_STEP_SMALL} onClick={() => setTaking(training)}>{t('coachHome:takeRegister')}</Button></span>} />
                })}
              </ul>}
          </div>}
        {taking && user && <RegisterPopUp open event={{ ...taking, event_type: 'training' }} coachId={user.id} sessionId={null}
          description={[shownTitle(taking), dayAtTime(gameWhen(taking).day, gameWhen(taking).time)].filter(Boolean).join(', ')}
          onOpenChange={open => { if (!open) setTaking(null) }} onSaved={() => {}} />}
      </div>
    </div>
  )
}
