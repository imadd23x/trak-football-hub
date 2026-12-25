import { StatusPill } from '@/components/trak/standard/StatusPill'
import { TOP_BAR as RAIL_TOP_BAR } from '@/components/arc/blocks/sidebar-rail/sidebar-rail'
import { useTranslation } from '@/lib/i18n'
import { partName, TRAINING_WORD } from '@/lib/training/words'
import { shown } from '@/lib/squad/trait-words'
import { Fragment, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CalendarDays, Check, Clock, Eye, MapPin, Notebook, Share, Users } from 'lucide-react'
import { DRILL_DETAILS, trainingEnd, trainingMinutes } from '@/lib/training/sessions'
import { loopState, practiceStarts } from '@/lib/training/loop'
import { againLabel } from '@/lib/training/next'
import { fromSaved, matchNote, planPath, viewPath, type Practice } from '@/lib/training/plans'
import { clubDrillPath } from '@/lib/training/club'
import { drillPath, libraryDrill, squadPlayers } from '@/lib/training/library'
import { DrillPitch } from '@/components/coach/training/library/DrillPitch'
import { ClubPicture } from '@/components/coach/training/club/ClubDrillCard'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { startedLocked, type EventRow } from '@/lib/coach-events'
import { gameWhen } from '@/components/coach/games/useGames'
import { useClubDrills, useClubPictures, useNearMatches, useNotes, usePlan, useRegisters, useSquadSize, useTraining, type Plan, type Training } from '@/components/coach/training/useTraining'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { RegisterSheet } from '@/components/coach/training/RegisterSheet'
import { NotesForm } from '@/components/coach/training/NotesForm'
import { LoadError, ONE_COLUMN } from '@/components/trak'
import { EventLogistics } from '@/components/coach/EventLogistics'
import { useDraftActions } from '@/components/coach/useDraftActions'
import { Planner, type PlannerOpen } from './Planner'
import { WhosHere } from './WhosHere'
import { PageHeader, PageHeaderPanel, type PageHeaderAction } from '@/components/arc/blocks/page-header/page-header'
import { Arriving } from '@/components/trak/Outline'
import { EventPageOutline, PitchViewOutline } from '@/components/coach/EventOutlines'
import { INNER_TITLE } from '@/components/coach/PageTop'
import { venueName } from '@/lib/venue-link'
import { useFeature } from '@/components/trak/parked'
import { WhoAnswered } from '@/components/coach/WhoAnswered'
import { shortDay } from '@/lib/task-answers'
import { shownTitle } from '@/lib/event-title'
import { dayAtTime } from '@/lib/day-at-time'
import { LoadAlert } from '@/components/trak/LoadError'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-295 (Training 2/5, spec TRAK-293, mockup boards 3A and 5): a training's plan; only the coach sees it. TRAK-298
   (Training 5/5): the page runs the loop: Who's here opens the existing register, and the training closes on its own
   once it has ended with its register taken (Kostas, 28 Oct). View (/coach/training/:eventId/view) is the plan read at
   the pitch side (TRAK-309). TRAK-456 (Imad, 16 Nov): a training's page is built like a match's, so a coach learns one
   layout: Arc's Page header over three tabs, Logistics, Training plan (the planner, its last step Review & share) and
   After training (Who's here, then Notes); the tab lives in the URL (?tab=). The tabs took the old step strip's place;
   Plan session (/plan) and Who's here (/here) were pages of their own and now land on their tab. TRAK-429: the coach
   pages' width. */

const TRAINING_PATH = '/coach/training'
const linkClass = 'rounded text-caption font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
/* Each label is a word key, read in the language showing. */
const TABS = [
  { id: 'logistics', label: 'coachMatches:actLogistics' }, { id: 'plan', label: 'coachHome:trainingPlan' }, { id: 'after', label: 'coachTraining:afterTraining' },
] as const
type Tab = (typeof TABS)[number]['id']
/** The tab the address opens. */
const tabOf = (params: URLSearchParams): Tab => TABS.find(entry => entry.id === params.get('tab'))?.id ?? 'logistics'
type Row = Training & EventRow
/** The laptop's top bar is pinned above the page; the header pins under it, as a match's. */
const TOP_BAR = `${RAIL_TOP_BAR}px`
const icon = { size: 16, strokeWidth: 1.75, 'aria-hidden': true } as const
const metaIcon = { size: 14, strokeWidth: 1.75, 'aria-hidden': true } as const

/** The training and its plan, read together, so the page never shows "Not planned" before the plan arrives; `outline`
 *  until they and what its parts read are in (TRAK-990). */
function WithTraining({ outline, children }: { outline: ReactNode; children: (training: Row, plan: Plan | null) => ReactNode }) {
  const { eventId } = useParams()
  const { t } = useTranslation()
  const training = useTraining(eventId)
  const plan = usePlan(eventId)
  const loading = training.isPending || plan.isPending
  return (
    <div className="min-h-screen bg-ground pb-28">
      {/* TRAK-865 (Pen): a training's page and its pitch view are the 720 px column on a laptop; the drill pop-up has its own. */}
      <div className={ONE_COLUMN}>
        {training.error || plan.error
          ? <div className="pt-10"><LoadError what={t('coachTraining:thisTrainingWhat')} onRetry={() => { void training.refetch(); void plan.refetch() }}
              retrying={training.isFetching || plan.isFetching} /></div>
          : !loading && !training.data ? <div className="grid gap-3 pt-10">
              <p className="text-body text-ink-2">{t('coachTraining:notOnSchedule')}</p>
              <Link to={TRAINING_PATH} className={linkClass}>{t('coachTraining:backToTraining')}</Link>
            </div>
          : <Arriving waiting={loading} outline={outline}>
            {/* Keyed by training: a route that only changes :eventId must never carry one plan's typing into another's. */}
            {!loading && training.data && <Fragment key={training.data.id}>{children(training.data, plan.data ?? null)}</Fragment>}
          </Arriving>}
      </div>
    </div>
  )
}

/** /plan and /here, the pages before TRAK-456: their tab, with what they were opened with (a plan to copy, a drill). */
export function ToTab({ tab }: { tab: Tab }) {
  const { eventId } = useParams()
  const { state } = useLocation()
  return <Navigate to={`${TRAINING_PATH}/${eventId}?tab=${tab}`} state={state} replace />
}

/* ── The training's page (TRAK-456) ───────────────────────────────────────── */

export function TrainingRoute() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  return <WithTraining outline={<EventPageOutline label={t('coachTraining:loadingTraining')} kind="training" tab={tabOf(params)} />}>
    {(training, plan) => <TrainingPage training={training} plan={plan} />}</WithTraining>
}

function TrainingPage({ training, plan }: { training: Row; plan: Plan | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const wide = useSideMenuScreen()
  const tasksOn = useFeature('tasks')
  const [params, setParams] = useSearchParams()
  const tab = tabOf(params)
  const registers = useRegisters()
  const notes = useNotes()
  // TRAK-689: a draft's Publish and Delete draft, from its Logistics.
  const draft = useDraftActions(training, TRAINING_PATH)
  const [log, setLog] = useState(false)
  // What the page asks the planner to open (Review & share, or a part), kept as the planner stays mounted under its tab.
  const [open, setOpen] = useState<PlannerOpen | null>(null)
  // A plan saved from Who's here starts the planner again from what's saved.
  const [fresh, setFresh] = useState(0)
  const [now] = useState(() => Date.now())
  const cancelled = training.status === 'cancelled'
  const sessionId = registers.data?.get(training.id) ?? null
  const started = Date.parse(training.starts_at) <= now
  const over = trainingEnd(training) <= now
  const loop = loopState({ planned: !!plan, registered: !!sessionId, noted: !!notes.data?.has(training.id), started, over })
  const { day, time, academy } = gameWhen(training)
  const minutes = trainingMinutes(training)

  const show = (next: Tab) => setParams({ tab: next }, { replace: true })
  /** The Training plan tab, at a part or at Review & share. */
  const openPlan = (part: number | null = null) => {
    setOpen(current => ({ part, n: (current?.n ?? 0) + 1 }))
    show('plan')
    window.scrollTo({ top: 0 })
  }
  // Before it starts, Review & share, as a match's header; from the start, Who's here. Plan session one column (25 Nov):
  // on the Training plan tab, Your session's Review & share is the only one, so the header has none there.
  const primary: PageHeaderAction | undefined = cancelled || loop.closed ? undefined
    : tab === 'logistics' && draft.publish ? draft.publish
    : !started ? tab === 'plan' ? undefined : { key: 'review', label: t('coachMatches:reviewShare'), icon: <Share {...icon} />, onSelect: () => {
      openPlan()
      requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('plan-share')?.scrollIntoView?.({ block: 'center' })))
    } }
    : tab !== 'after' ? { key: 'here', label: t('coachTraining:loopHere'), icon: <Users {...icon} />, onSelect: () => show('after') }
    : undefined
  // View, the plan at the pitch side; once closed, the log.
  const secondary: PageHeaderAction[] = cancelled ? []
    : loop.closed ? [{ key: 'log', label: t('coachTraining:viewLog'), icon: <Notebook {...icon} />, onSelect: () => setLog(true) }]
    : plan ? [{ key: 'view', label: t('coachTraining:view'), icon: <Eye {...icon} />, onSelect: () => navigate(viewPath(training.id)) }]
    : []
  // TRAK-968 (Mist): Not planned waits on the coach without a mark, as No plan (Imad, 22 Dec).
  const status = cancelled ? <StatusPill tone="risk" on="page">{t('coachHome:noteCancelled')}</StatusPill>
    : loop.closed ? <StatusPill tone="done" on="page">{t('coachTraining:closedBadge')}</StatusPill>
    : <StatusPill tone={plan ? 'done' : 'needs'} mark={!!plan} on="page">{plan ? t('coachTraining:readyBadge') : t('coachTraining:notPlanned')}</StatusPill>

  return <>
    {/* TRAK-975 (Imad, 22 Dec): as the match page, on a laptop the title is in the pinned top row with the actions at its
        end, on every tab. The Training plan tab no longer drops that row (Plan session one column, 25 Nov), so switching
        to it moves nothing. */}
    <PageHeader className="[--ph-bleed:1.25rem] tablet:[--ph-bleed:2rem]" top={wide ? TOP_BAR : '0px'} actionsAt={wide ? 'title' : 'bar'}
      title={shownTitle(training)} status={status}
      // TRAK-367: the trail says which training by its day, as a training's name can be long. TRAK-569 (phone review,
      // 23 Nov): no coach avatar beside it (the side menu isn't needed here), as a match's page.
      crumbs={<CoachTrail current={day} />}
      details={<>
        <span><CalendarDays {...metaIcon} /><strong>{day}</strong></span>
        {time && <span><Clock {...metaIcon} />{[time, minutes ? t('coachHome:minutes', { count: minutes }) : null, academy].filter(Boolean).join(', ')}</span>}
        {venueName(training.venue) && <span><MapPin {...metaIcon} /><strong>{venueName(training.venue)}</strong></span>}
        {training.squad && <span><Users {...metaIcon} />{training.squad}</span>}
      </>}
      primary={primary} secondary={secondary} menu={draft.remove ? [draft.remove] : undefined}
      tabsLabel={t('coachTraining:thisTraining')} value={tab} onValueChange={next => show(next as Tab)}
      tabs={cancelled ? [] : TABS.map(entry => ({ value: entry.id, label: t(entry.label),
        extra: entry.id === 'logistics' && training.published ? <><Check size={14} strokeWidth={2} aria-hidden="true" /><span className="sr-only">{t('coachMatches:srShared')}</span></> : undefined }))}>
      {cancelled ? <Cancelled plan={plan} /> : <>
        <PageHeaderPanel value="logistics">
          <div className="grid gap-4">
            <div className="pt-4">
              <StatusPill tone={training.published ? 'done' : 'fact'} on="page">{training.published ? t('coachMatches:sharedBadge') : t('coachHome:stateDraft')}</StatusPill>
              <EventLogistics row={training} />
            </div>
            <div><Link to={`/coach/schedule?event=${training.id}`} className={linkClass}>{t('coachTraining:openInSchedule')}</Link></div>
          </div>
        </PageHeaderPanel>
        {/* Mounted under every tab, so what's typed in the plan lives on while Logistics is open. */}
        <PageHeaderPanel value="plan" shown={tab === 'plan'}>
          {plan && training.published && tasksOn && <PlanGotIt training={training} plan={plan} />}
          <Planner key={fresh} training={training} saved={plan} open={open} logistics={{ open: startedLocked(training) ? null : () => show('logistics'), publish: draft.publish }} />
        </PageHeaderPanel>
        <PageHeaderPanel value="after">
          <div className="grid gap-6 laptop:gap-8 pt-4">
            {registers.error && <LoadAlert title={t('coachTraining:couldntCheckRegister')} onRetry={() => void registers.refetch()} retrying={registers.isFetching} />}
            <WhosHere training={training} plan={plan} onPlan={part => openPlan(part ?? null)} onSaved={() => setFresh(n => n + 1)} />
            {over && <AfterNotes training={training} planned={!!plan} onReview={() => openPlan()} />}
          </div>
        </PageHeaderPanel>
      </>}
    </PageHeader>
    <RegisterSheet training={training} sheet={log ? 'log' : null} sessionId={sessionId} onClose={() => setLog(false)} />
  </>
}

/** TRAK-670 board 2 (Tarek's mockup, 1 Dec; Kostas, 2 Dec): a saved plan on a published training asks the squad for
 *  Got it (TRAK-601), so the tab says who it was shared with and when it was saved, and lists who said Got it.
 *  TRAK-688 (fix 10): a change keeps every Got it, so the list never starts over and needs no note. */
function PlanGotIt({ training, plan }: { training: Row; plan: Plan }) {
  const { t } = useTranslation()
  const day = shortDay(plan.updatedAt)
  return <section aria-label={t('coachTasks:whoSaidGotIt')} className="mt-4 mb-5 grid gap-1 rounded-2xl border border-line bg-surface px-5 pt-4 pb-2 laptop:px-6">
    <p className="text-caption text-ink-3">{training.squad ? t('coachTasks:sharedWith', { squad: training.squad, day }) : t('coachTasks:sharedWithSquad', { day })}</p>
    <WhoAnswered about={training.id} label={t('coachTasks:whoSaidGotIt')} name={shownTitle(training)} />
  </section>
}

/** Notes, once the training is over: the question and the note, or what was answered. */
function AfterNotes({ training, planned, onReview }: { training: Row; planned: boolean; onReview: () => void }) {
  const { t } = useTranslation()
  const notes = useNotes()
  const saved = notes.data?.get(training.id)
  const answer = againLabel(saved?.again)
  if (notes.isPending || (saved && !answer && !saved.note)) return null
  return <section aria-labelledby="notes" className="arc grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <h2 id="notes" className={SECTION_LABEL}>{t('coachTraining:loopNotes')}</h2>
    {saved ? <p className="flex flex-wrap items-center gap-2 text-caption text-ink-2">
      {answer && <StatusPill tone="fact" size="sm">{t('coachTraining:runItAgain', { answer: shown(TRAINING_WORD, answer) })}</StatusPill>}
      {saved.note && <span className="break-words">“{saved.note}”</span>}
    </p>
      : <NotesForm training={training} planned={planned} onReview={onReview} onClosed={() => {}} />}
  </section>
}

/** A cancelled training: no tabs, as a cancelled match; what was planned, read only. */
function Cancelled({ plan }: { plan: Plan | null }) {
  const { t } = useTranslation()
  const practices = fromSaved(plan?.practices ?? [])
  return <div className="grid gap-4 pt-4">
    <p className="text-body text-ink-2">{t('coachTraining:cancelledCantChange')}</p>
    {practices.length > 0 && <ol aria-label={t('coachMatches:thePlan')} className="arc grid divide-y divide-line rounded-2xl border border-line bg-surface px-5 laptop:px-6">
      {practices.map((practice, i) => <li key={i} className="py-3 text-body text-ink">{t('coachHome:minutes', { count: practice.minutes })}: {practice.name}</li>)}
    </ol>}
  </div>
}

/** The details a practice has, in the mockup's order: "20 × 30 m · 4v4 + 2". */
const detailsLine = (practice: Practice) => DRILL_DETAILS.map(d => practice[d.key].trim()).filter(Boolean).join(', ')

/* ── View ─────────────────────────────────────────────────────────────────── */

export function PitchViewRoute() {
  const { t } = useTranslation()
  return <WithTraining outline={<PitchViewOutline label={t('coachTraining:loadingTraining')} />}>{(training, plan) => <PitchView training={training} plan={plan} />}</WithTraining>
}

/** The plan at the pitch side, on a phone: big type, one practice per row, when each starts and how long it runs. */
function PitchView({ training, plan }: { training: Training; plan: Plan | null }) {
  const practices = fromSaved(plan?.practices ?? [])
  const { t } = useTranslation()
  const { day, time } = gameWhen(training)
  const starts = practiceStarts(time || null, practices)
  // TRAK-642 (Kostas, 28 Nov): each part shows its drill's picture: the club's own for a club drill, Trak's pitch for a
  // Library drill, fitted to the squad at the level saved. The picture and the name open the drill's page.
  const club = useClubDrills().data ?? []
  const clubOf = (p: Practice) => p.source === 'club' && p.club_drill ? club.find(d => d.id === p.club_drill) : undefined
  const pictures = useClubPictures(practices.map(p => clubOf(p)?.pictures[0] ?? ''))
  const size = useSquadSize(training.squad)
  const players = squadPlayers(size.data ?? 0)
  // TRAK-642: a note under the title: where the training sits around a match ("4 days before …"), and the plan's note.
  const near = matchNote(training, useNearMatches().data ?? [])
  const note = [near && t(near.when === 'before' ? 'coachTraining:viewMatchBefore' : 'coachTraining:viewMatchAfter', { count: near.count, opponent: near.opponent }),
    plan?.note?.trim()].filter(Boolean).join('. ')
  // TRAK-429: the coach pages' width, its title where theirs is.
  return <div className="grid gap-5 pt-5">
    {/* TRAK-334: opened from Training home's View plan, the trail goes back there; from the training's page, to that,
        which is also where it sits when opened from a link. TRAK-572: no coach avatar beside it, as on the training's page. */}
    <CoachTrail current={t('coachTraining:view')} parents={[{ label: day, href: `${TRAINING_PATH}/${training.id}` }]} />
    <header className="grid gap-1">
      <p className="text-caption font-medium text-ink-2">{t('coachTraining:view')}</p>
      <h1 className={INNER_TITLE}>{dayAtTime(day, time)}</h1>
      <p className="text-body text-ink-2 break-words">{[shownTitle(training), venueName(training.venue)].filter(Boolean).join(', ')}</p>
      {note && <p className="text-body text-ink-2 break-words">{t('coachTraining:viewNote', { text: note })}</p>}
    </header>
    {practices.length === 0 ? <p className="text-heading text-ink-2">{t('coachTraining:nothingPlannedYet')} <Link to={planPath(training.id)} className={linkClass}>{t('coachTraining:planIt')}</Link></p>
      : <ol aria-label={t('coachTraining:ariaPracticesToRun')} className="grid gap-3">
        {practices.map((practice, i) => {
          const own = clubOf(practice)
          const lib = practice.source === 'trak' ? libraryDrill(practice.trak_drill ?? undefined) : undefined
          const href = own ? clubDrillPath(own.id) : lib ? drillPath(lib.id) : null
          const isClub = practice.source === 'club'
          // A club drill's line is its time and players, in the staff's wording.
          const details = isClub ? [practice.time_label, practice.numbers?.trim()].filter(Boolean).join(', ') : detailsLine(practice)
          const picture = own ? <ClubPicture src={own.pictures[0] ? pictures.data?.[own.pictures[0]] : undefined} />
            : lib && size.isSuccess ? <DrillPitch drill={lib} players={players} level={practice.trak_level ?? 3} variant="card" /> : null
          return <li key={i} className="flex flex-wrap gap-4 rounded-2xl border border-line bg-surface p-4 tablet:flex-nowrap tablet:p-5">
            <div className="w-16 flex-none text-center">
              {starts[i] && <p className="text-body font-medium text-brand">{starts[i]}</p>}
              <p className="text-title font-medium leading-none text-ink">{practice.minutes}</p>
              <p className="text-meta text-ink-3">{t('coachTraining:minShort')}</p>
            </div>
            <div className="grid min-w-0 flex-1 content-start gap-1.5">
              {/* TRAK-341: the part it fills, when it isn't named after the drill. */}
              {practice.part && practice.part !== practice.name && <p className="text-body font-medium text-brand break-words">{partName(practice.part)}</p>}
              {href ? <Link to={href} className="text-card font-medium leading-snug text-ink break-words hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{practice.name}</Link>
                : <p className="text-card font-medium leading-snug text-ink break-words">{practice.name}</p>}
              {practice.tell.trim() && <p className="text-heading leading-snug text-ink break-words">“{practice.tell.trim()}”</p>}
              {details && <p className="text-heading text-ink-2 break-words">{details}</p>}
              {isClub && <StatusPill tone="fact" size="sm">{t('coachTraining:clubChip')}</StatusPill>}
            </div>
            {picture && href && <Link to={href} aria-hidden tabIndex={-1}
              className="block w-full flex-none self-center overflow-hidden rounded-xl border border-line tablet:w-[220px]">{picture}</Link>}
          </li>
        })}
      </ol>}
  </div>
}
