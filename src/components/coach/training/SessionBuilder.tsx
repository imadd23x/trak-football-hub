import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Check, ChevronRight, Minus, Plus, Repeat, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { i18n, useTranslation } from '@/lib/i18n'
import { useAuth } from '@/contexts/AuthContext'
import { useCoachSquad } from '@/lib/coach-squad'
import { squadName } from '@/lib/coach-week'
import { localParts, phoneEventTime } from '@/lib/event-time'
import { trainingMinutes } from '@/lib/training/sessions'
import { planPath } from '@/lib/training/plans'
import { refusalText } from '@/lib/refusal-words'
import { TRAINING_WORD, partName } from '@/lib/training/words'
import { shown as shownWord } from '@/lib/squad/trait-words'
import { OVER_FILL, PRACTICE_KIND_COLOURS } from '@/lib/fixed-colours'
import { venueName } from '@/lib/venue-link'
import { START_LEVEL, kindName, shownDrill } from '@/lib/training/library'
import { SLOTS, fill, filled, fitsFour, nextEmpty, plannedMinutes, toSlots, withMinutes, type Choice, type Slots } from '@/lib/training/build'
import { drillKey, libraryOf, partsFromSaved, shownPlanDrill, totalMinutes, type Part } from '@/lib/training/parts'
import { gameWhen } from '@/components/coach/games/useGames'
import { useClubDrills, useClubPictures, useDrafts, useDropDraft, usePlan, useSaveDraft, useSavePlan, useTrainings, type Draft, type Training } from './useTraining'
import { DrillPitch } from './library/DrillPitch'
import { ClubPicture } from './club/ClubDrillCard'
import { Button } from '@/components/arc/button/button'
import { BADGE } from '@/components/coach/pitch-ready'
import { Bone } from '@/components/coach/Outline'
import { LoadError } from '@/components/trak'

/* TRAK-929 (Coach reimagined Drills 1/3, 19 Dec mockup): the Drills tab's "Build a session". Closed, a pine panel with
   the next training: its day, time and plan word. Open, the builder for it: four parts (lib/training/build.ts), each
   filled from the drills listed under it, with Undo on every add, swap and remove, saved through the planner's own
   save (save_training_plan). Until saved, every change is the training's draft, as the planner keeps one. A plan from
   the planner that doesn't fit the four parts is shown as it is, with Open in the planner, and nothing here writes it. */

/** The next training of the squad picked at the top (any squad's on All squads), and the plan it has: its draft first,
 *  else its saved plan, as the planner opens it. */
export function useNextPlan() {
  const { user } = useAuth()
  const coachSquad = useCoachSquad(user?.id)
  const trainings = useTrainings()
  const drafts = useDrafts()
  const [now] = useState(() => Date.now())
  const known = coachSquad.ready || coachSquad.failed
  const training = known ? (trainings.data ?? []).filter(t => Date.parse(t.starts_at) > now && (coachSquad.everySquad || coachSquad.eventInSquad(t.squad)))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0] : undefined
  const plan = usePlan(training?.id)
  const reads = training ? [trainings, drafts, plan] : [trainings, drafts]
  const draft = training ? drafts.data?.get(training.id) : undefined
  const saved = plan.data ?? null
  const parts = draft?.parts.length ? draft.parts : saved?.practices.length ? partsFromSaved(saved.practices) : []
  const pending = !known || reads.some(r => r.isPending)
  return {
    everySquad: coachSquad.everySquad,
    pending,
    error: reads.some(r => r.error),
    retry: () => reads.forEach(r => void r.refetch()),
    retrying: reads.some(r => r.isFetching),
    next: training && !pending ? { training, parts, note: draft?.note ?? saved?.note ?? '', planned: !!saved, draft: !!draft?.parts.length, fits: fitsFour(parts) } : null,
  }
}
export type NextPlan = NonNullable<ReturnType<typeof useNextPlan>['next']>

/** "Tuesday": the training's weekday, in the language showing. */
const weekday = (training: Training) =>
  new Intl.DateTimeFormat(i18n.language, { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(`${phoneEventTime(training).date}T12:00:00Z`))

/** No plan, Draft or Plan ready: the words Sessions and Home use. */
const planWord = (next: NextPlan) => shownWord(TRAINING_WORD, next.planned ? 'Plan ready' : next.draft ? 'Draft' : 'No plan')

const PANEL = 'grid gap-5 rounded-[20px] bg-brand p-5 text-on-brand laptop:gap-[22px] laptop:px-7 laptop:py-[26px]'
const ON_PINE_SOFT = 'text-on-brand/70'
const OVER = 'rounded-md px-2 py-0.5 text-sm font-medium'

/** The page closed: "Build a session", with the next training. */
export function BuildStart({ plan, onOpen }: { plan: ReturnType<typeof useNextPlan>; onOpen: () => void }) {
  const { t } = useTranslation()
  const next = plan.next
  const length = next ? trainingMinutes(next.training) : null
  const minutes = next ? totalMinutes(next.parts) : 0
  return <section aria-labelledby="build-session" className={PANEL}>
    <h2 id="build-session" className="text-[21px] font-semibold leading-tight">{t('coachTraining:buildSession')}</h2>
    <div className="grid gap-3 laptop:grid-cols-2">
      {plan.error ? <div className="rounded-2xl bg-surface p-4 text-ink"><LoadError what={t('coachTraining:yourTrainingsWhat')} onRetry={plan.retry} retrying={plan.retrying} /></div>
        : plan.pending ? <Bone className="h-[82px] rounded-2xl opacity-20" />
        : next ? <button type="button" onClick={onOpen}
          className="flex items-center gap-3.5 rounded-2xl border border-on-brand/15 bg-on-brand/[.07] px-4 py-4 text-left transition-colors hover:bg-on-brand/[.13] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand laptop:px-[18px]">
          <span className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-on-brand/10"><CalendarDays aria-hidden size={22} /></span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className={`flex flex-wrap items-center gap-2 text-[13.5px] ${ON_PINE_SOFT}`}>{t('coachTraining:nextTraining')}
              {plan.everySquad && next.training.squad && <TrainingSquad squad={next.training.squad} />}</span>
            <span className="text-lg font-semibold">{gameWhen(next.training).day}</span>
            <span className={`text-sm ${ON_PINE_SOFT}`}>{[gameWhen(next.training).time, planWord(next),
              minutes ? length ? t('coachTraining:minutesOf', { total: minutes, length }) : t('coachHome:minutes', { count: minutes }) : null].filter(Boolean).join(' · ')}</span>
          </span>
          <ChevronRight aria-hidden size={20} className="flex-none" />
        </button>
        : <div className={`grid gap-0.5 rounded-2xl border border-on-brand/15 bg-on-brand/[.07] px-4 py-4 ${ON_PINE_SOFT}`}>
          <span className="text-[13.5px]">{t('coachTraining:nextTraining')}</span>
          <span className="text-lg font-semibold">{t('coachTraining:noneComingUp')}</span>
        </div>}
    </div>
  </section>
}

/** The builder's state: the four parts, the one being filled, and whether it is saved as it stands. */
export function useBuilder(next: NextPlan, players: number) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const client = useQueryClient()
  const id = next.training.id
  const [state, setState] = useState(() => {
    const slots = next.fits ? toSlots(next.parts) : SLOTS.map(() => null)
    return { slots, at: Math.max(0, nextEmpty(slots, -1)), saved: next.planned && !next.draft }
  })
  const savePlan = useSavePlan(id)
  const saveDraft = useSaveDraft(id)
  const dropDraft = useDropDraft(id)

  // Every change is the training's draft, as the planner keeps one (TRAK-404): in the coach's lists at once, written a
  // moment after the coach stops, and on leaving the page. Emptied, the draft goes.
  const latest = useRef(state.slots)
  latest.current = state.slots
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const write = useRef(() => {})
  write.current = () => {
    timer.current = undefined
    const parts = filled(latest.current)
    if (parts.length) saveDraft.mutate({ step: parts.length, parts, note: next.note })
    else dropDraft.mutate()
  }
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); write.current() } }, [])
  const keep = (slots: Slots) => {
    const parts = filled(slots)
    client.setQueryData<Map<string, Draft>>(['coach', user?.id, 'training-drafts'], old => {
      const drafts = new Map(old)
      if (parts.length) drafts.set(id, { step: parts.length, parts, note: next.note, updatedAt: new Date().toISOString() })
      else drafts.delete(id)
      return drafts
    })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => write.current(), 600)
  }

  const change = (slots: Slots, at: number, said?: string) => {
    const before = state
    setState({ slots, at, saved: false })
    keep(slots)
    if (said) toast(said, { action: { label: t('coachTraining:undo'), onClick: () => { setState({ ...before, saved: false }); keep(before.slots) } } })
  }
  const current = state.slots[state.at]
  const nameOf = (part: Part) => part.drill ? shownPlanDrill(part.drill).name : partName(part.name)

  return {
    ...state,
    players,
    current,
    saving: savePlan.isPending,
    /** Whether a drill (by its key, lib/training/parts drillKey) is already in the session. */
    has: (key: string) => state.slots.some(p => !!p?.drill && drillKey(p.drill) === key),
    pick: (i: number) => setState(s => ({ ...s, at: i })),
    add: (choice: Choice, name: string) => {
      const slots = fill(state.slots, state.at, choice)
      change(slots, current ? state.at : nextEmpty(slots, state.at), t(current ? 'coachTraining:buildSwapped' : 'coachTraining:buildAdded', { name }))
    },
    remove: () => current && change(state.slots.map((p, i) => i === state.at ? null : p), state.at, t('coachTraining:removed', { name: nameOf(current) })),
    minutes: (by: number) => change(withMinutes(state.slots, state.at, by), state.at),
    save: () => {
      const parts = filled(state.slots)
      if (!parts.length || savePlan.isPending) return
      // The plan replaces the draft (save_training_plan drops it), so a draft still waiting isn't written after it.
      clearTimeout(timer.current); timer.current = undefined
      const empty = SLOTS.filter((_, i) => !state.slots[i]).map(s => kindName(s.kind))
      savePlan.mutate({ parts, note: next.note }, {
        onSuccess: () => {
          setState(s => ({ ...s, saved: true }))
          toast.success([t('coachTraining:savedTo', { day: weekday(next.training) }), empty.length ? t('coachTraining:stillEmpty', { parts: empty.join(', ') }) : ''].filter(Boolean).join(' '))
        },
        onError: error => toast.error('code' in error && error.code === 'P0001' ? `${refusalText(error.message)}.` : t('coachTraining:planSaveFailed')),
      })
    },
  }
}
export type Builder = ReturnType<typeof useBuilder>

/** The builder, open: the training, the minutes planned, Save to <day>, and the four parts. */
export function BuilderPanel({ next, b, everySquad, onPick, onClose }: { next: NextPlan; b: Builder; everySquad: boolean; onPick: (i: number) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { training } = next
  const length = trainingMinutes(training)
  const start = gameWhen(training).time
  const end = length && training.ends_at ? localParts(training.ends_at).time : null
  const total = next.fits ? plannedMinutes(b.slots) : totalMinutes(next.parts)
  const over = length ? total - length : 0
  const where = [start && end ? `${start} – ${end}` : start, venueName(training.venue)].filter(Boolean).join(' · ')

  return <section aria-label={t('coachTraining:nextTraining')} className={PANEL}>
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="order-1 min-w-0 flex-1">
        <h2 className="text-[21px] font-semibold leading-tight">{gameWhen(training).day}</h2>
        <p className={`mt-0.5 flex flex-wrap items-center gap-2 text-sm ${ON_PINE_SOFT}`}>
          {everySquad && training.squad && <TrainingSquad squad={training.squad} />}{where}</p>
      </div>
      <p aria-live="polite" className={`order-3 flex w-full flex-wrap items-baseline gap-2 text-sm laptop:order-2 laptop:w-auto ${ON_PINE_SOFT}`}>
        <span className="font-kit text-[46px] leading-none text-on-brand">{total}</span>
        {length ? t('coachTraining:ofPlanned', { count: length }) : t('coachTraining:minPlanned', { count: total })}
        {over > 0 && <span className={`self-center ${OVER}`} style={OVER_FILL}>{t('coachTraining:overBy', { count: over })}</span>}
      </p>
      {next.fits && <span className="order-4 w-full laptop:order-3 laptop:w-auto">
        {b.saved ? <button type="button" disabled className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-on-brand/15 px-5 text-[15px] font-medium laptop:w-auto">
          <Check aria-hidden size={17} strokeWidth={2.4} />{t('coachTraining:savedWord')}</button>
          : <Button className="w-full laptop:w-auto" loading={b.saving} disabled={!filled(b.slots).length} onClick={b.save}>{t('coachTraining:saveTo', { day: weekday(training) })}</Button>}
      </span>}
      <button type="button" aria-label={t('coachTraining:closeBuilder')} onClick={onClose}
        className="order-2 grid h-11 w-11 flex-none place-items-center rounded-full hover:bg-on-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand laptop:order-4">
        <X aria-hidden size={20} /></button>
    </div>

    {next.fits ? <>
      <ol aria-label={t('coachTraining:sessionParts')} className="grid gap-2 laptop:grid-cols-4 laptop:gap-[30px]">
        {SLOTS.map((slot, i) => <li key={slot.kind} className="min-w-0">
          <SlotButton kind={slot.kind} minutes={b.slots[i]?.minutes ?? slot.minutes} part={b.slots[i]} on={i === b.at} players={b.players} onPick={() => onPick(i)} />
        </li>)}
      </ol>
      {b.current?.drill && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] bg-on-brand/[.08] py-2 pl-[18px] pr-2">
        <b className="min-w-0 basis-full font-semibold laptop:mr-auto laptop:basis-auto">{shownPlanDrill(b.current.drill).name}</b>
        <span className="flex items-center gap-1" role="group" aria-label={t('coachTraining:howLong')}>
          <button type="button" aria-label={t('coachTraining:fiveLess')} disabled={b.current.minutes <= 5} onClick={() => b.minutes(-5)} className={ROUND}><Minus aria-hidden size={18} /></button>
          <span className="min-w-16 text-center font-semibold tabular-nums">{t('coachHome:minutes', { count: b.current.minutes })}</span>
          <button type="button" aria-label={t('coachTraining:fiveMore')} disabled={b.current.minutes >= 60} onClick={() => b.minutes(5)} className={ROUND}><Plus aria-hidden size={18} /></button>
        </span>
        <button type="button" aria-label={t('coachTraining:removeNamed', { name: shownPlanDrill(b.current.drill).name })} onClick={b.remove}
          className="ml-auto grid h-11 w-11 laptop:ml-0 place-items-center rounded-full hover:bg-on-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand"><Trash2 aria-hidden size={18} /></button>
      </div>}
    </> : <>
      {/* Never squeezed into four parts: the planner's plan as it is, and the way to it. */}
      <ol aria-label={t('coachTraining:sessionParts')} className="grid gap-2">
        {next.parts.map(p => <li key={p.key} className="flex items-center gap-3 rounded-xl bg-on-brand/[.08] px-4 py-3">
          <span className="grid min-w-0 flex-1">
            <span className="font-semibold">{partName(p.name)}</span>
            <span className={`text-sm ${ON_PINE_SOFT}`}>{p.drill ? shownPlanDrill(p.drill).name : t('coachTraining:noDrillYet')}</span>
          </span>
          <span className="flex-none text-sm tabular-nums">{t('coachHome:minutes', { count: p.minutes })}</span>
        </li>)}
      </ol>
      <div><Link to={planPath(training.id)} className="inline-flex h-11 items-center justify-center rounded-full bg-you px-5 text-[15px] font-medium text-on-you hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand">
        {t('coachTraining:openInPlanner')}</Link></div>
    </>}
  </section>
}

/** On All squads, the training's squad (the page's own squad badge hides beside the sidebar; this one is the training's). */
const TrainingSquad = ({ squad }: { squad: string }) => <span className={BADGE}>{squadName(squad)}</span>

const ROUND = 'grid h-[42px] w-[42px] place-items-center rounded-full bg-on-brand/[.12] hover:bg-on-brand/20 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand'

/** One of the four parts: filled, its picture, kind, drill and minutes; empty, "+" and Empty (Choosing while picked). On a
 *  phone a row, on a laptop a column of four. */
function SlotButton({ kind, minutes, part, on, players, onPick }: { kind: (typeof SLOTS)[number]['kind']; minutes: number; part: Part | null; on: boolean; players: number; onPick: () => void }) {
  const { t } = useTranslation()
  const ring = on ? 'ring-[3px] ring-on-brand ring-offset-2 ring-offset-brand' : ''
  if (!part?.drill) return <button type="button" aria-pressed={on} onClick={onPick}
    className={`flex h-full w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand laptop:min-h-[222px] laptop:flex-col laptop:justify-center laptop:gap-1 laptop:text-center ${on ? 'border-transparent bg-on-brand/15' : 'border-on-brand/15 bg-on-brand/5'} ${ring}`}>
    <span className={`grid h-12 w-12 flex-none place-items-center rounded-full laptop:mb-2 ${on ? 'bg-surface text-ink' : 'bg-on-brand/10'}`}><Plus aria-hidden size={20} /></span>
    <span className="grid min-w-0 flex-1 laptop:flex-none">
      <span className="text-base font-semibold">{kindName(kind)}</span>
      <span className="text-[13.5px] text-on-brand/70">{on ? t('coachTraining:choosing') : t('coachTraining:emptyPart')}</span>
    </span>
    <span className="flex-none text-[13.5px] text-on-brand/70">{t('coachHome:minutes', { count: minutes })}</span>
  </button>
  const lib = libraryOf(part.drill)
  return <button type="button" aria-pressed={on} onClick={onPick}
    className={`flex h-full w-full items-center gap-3 rounded-2xl bg-surface p-2.5 text-left text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-brand laptop:min-h-[222px] laptop:flex-col laptop:items-stretch laptop:p-3 ${ring}`}>
    <span className="block w-24 flex-none overflow-hidden rounded-[10px] laptop:w-full">
      {lib ? <DrillPitch drill={shownDrill(lib)} players={players} level={part.drill.trak_level ?? START_LEVEL} variant="card" />
        : part.drill.source === 'club' ? <SlotClubPicture id={part.drill.club_drill} /> : <span className="block aspect-video bg-raised" />}
    </span>
    <span className="grid min-w-0 flex-1 laptop:flex-none">
      <span className="flex items-center gap-1.5 text-[13px] text-ink-2 laptop:mt-1"><span aria-hidden className="h-2 w-2 flex-none rounded-full" style={{ background: PRACTICE_KIND_COLOURS[kind] }} />{kindName(kind)}</span>
      <span className="text-base font-semibold leading-snug">{shownPlanDrill(part.drill).name}</span>
    </span>
    <span className="flex-none text-sm text-ink-2 laptop:mt-auto laptop:pt-1.5">{t('coachHome:minutes', { count: part.minutes })}</span>
  </button>
}

function SlotClubPicture({ id }: { id: string | null | undefined }) {
  const drill = useClubDrills().data?.find(d => d.id === id)
  const name = drill?.pictures[0] ?? ''
  const pictures = useClubPictures(name ? [name] : [])
  return <ClubPicture src={name ? pictures.data?.[name] : undefined} />
}

/** Add, Swap in, or In session (greyed) on a card while a part is being filled. */
export function DrillAdd({ b, drillKey: key, name, choice }: { b: Builder; drillKey: string; name: string; choice: () => Choice }) {
  const { t } = useTranslation()
  const there = b.has(key)
  const label = there ? t('coachTraining:inSession') : b.current ? t('coachTraining:swapIn') : t('coachTraining:libAdd')
  return <button type="button" disabled={there} aria-label={`${label}: ${name}`} onClick={() => b.add(choice(), name)}
    className={`mx-3 mb-3 inline-flex h-[42px] items-center justify-center gap-2 rounded-full border text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary tablet:mx-3.5 tablet:mb-3.5 ${there ? 'border-transparent bg-raised text-ink-2' : 'border-line text-ink hover:bg-ground'}`}>
    {there ? <Check aria-hidden size={18} /> : b.current ? <Repeat aria-hidden size={18} /> : <Plus aria-hidden size={18} />}{label}
  </button>
}
