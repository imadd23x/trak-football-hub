import { useEffect, useRef, useState } from 'react'
import { Arriving, Bone, BoneText } from '@/components/trak/Outline'
import { PlanEditOutline, PlayerObjectivesOutline, PositionsOutline, ShareOutline } from '@/components/coach/season-plan/StepOutlines'
import { Navigate, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { useCoachSquad } from '@/lib/coach-squad'
import {
  dateToIso, isoToDate, lastShared, loadSeasonObjectives, loadSeasonPlan, planSquad, seasonObjectivesKey, seasonPlanKey, shortDate,
  useSeasonPlan, writeSeasonObjectives, type SeasonObjective, type SeasonPlan,
} from '@/lib/season-plan'
import { NavBar, WIDE_COLUMN } from '@/components/trak'
import { CoachTrail } from '@/components/coach/CoachTrail'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { Stepper } from '@/components/arc/stepper/stepper'
import { PositionsStep } from '@/components/coach/season-plan/PositionsStep'
import { ObjectivesStep } from '@/components/coach/season-plan/ObjectivesStep'
import { ShareStep } from '@/components/coach/season-plan/ShareStep'
import { JoiningCount } from '@/components/coach/season-plan/ReflectionParts'
import { useFeature } from '@/components/trak/parked'
import { PlanView, SeasonPlanOutline } from '@/components/coach/season-plan/PlanView'
import { isPart, PLAN_PARTS, PlanEdit } from '@/components/coach/season-plan/PlanEdit'
import { SeasonObjectivesEditor } from '@/components/coach/season-plan/SeasonObjectivesEditor'
import { EvaluationRhythm } from '@/components/coach/season-plan/EvaluationRhythm'
import { firstDateLine, rhythmOf, type EvalEvery } from '@/lib/evaluation'
import { localTodayISO } from '@/lib/event-time'
import { PageTop } from '@/components/coach/PageTop'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { useTranslation } from '@/lib/i18n'
import { OnlyYou } from '@/components/coach/games/OnlyYou'
import { LoadAlert } from '@/components/trak/LoadError'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-350 (Season plan 2/18, spec TRAK-348): the season plan's set-up, step 1. The season's dates and up to three
   season objectives (the mockup's six, or the coach's own), each editable and deletable. It saves as a draft only the
   coach sees, with or without objectives; a failed save keeps everything typed and says so, as Game plan's does. No
   Focus and no Fill in for me (Tarek, 3 Nov). The stepper shows only steps that exist: TRAK-352 adds Positions,
   TRAK-354 Player objectives, TRAK-356 Share. Step 1 stays mounted while another step shows, so moving between steps
   never loses what was typed. TRAK-356: once the plan is shared, the set-up never comes back. The page is View plan,
   each part with its Edit on one screen; a set-up step's address shows View plan instead. TRAK-364: step 1 also asks
   how often to evaluate each player, and on which day; the first date shows. */

const STEPS = [
  { id: 'season', label: 'seasonPlan:stepSeason' }, { id: 'positions', label: 'seasonPlan:stepPositions' },
  { id: 'objectives', label: 'seasonPlan:stepObjectives' }, { id: 'share', label: 'seasonPlan:stepShare' },
] as const
const STEP_PATHS = ['/coach/season-plan', '/coach/season-plan/positions', '/coach/season-plan/objectives', '/coach/season-plan/share']
// The problems are kept as their words' keys, so a language change while one shows still reads right.
const SAVE_FAILED = 'seasonPlan:saveFailed'
const NO_TITLE = 'seasonPlan:noTitle'
const END_BEFORE_START = 'seasonPlan:endBeforeStart'
type Problem = typeof SAVE_FAILED | typeof NO_TITLE | typeof END_BEFORE_START

type Objective = { key: string; id?: string; title: string; looksLike: string; phase: string | null }
type Form = { startsOn: string; endsOn: string; evalEvery: EvalEvery; objectives: Objective[] }

const toForm = (plan: SeasonPlan | null, saved: SeasonObjective[]): Form => ({
  startsOn: plan?.starts_on ?? '',
  endsOn: plan?.ends_on ?? '',
  evalEvery: rhythmOf(plan ?? {}).every,
  objectives: saved.map(o => ({ key: o.id, id: o.id, title: o.title, looksLike: o.looks_like, phase: o.phase })),
})
/** What a form built from the saved plan shows, to tell when the saved plan has moved on. */
const savedKey = (plan: SeasonPlan | null, saved: SeasonObjective[]) =>
  JSON.stringify([plan?.id, plan?.starts_on, plan?.ends_on, plan?.eval_every, saved.map(o => [o.id, o.title, o.looks_like, o.phase])])

/** The steps' own row while the plan is read. */
const StepperBones = () => <div className="grid gap-3"><span className="flex items-center justify-between">{[0, 1, 2, 3].map(i => <Bone key={i} className="size-7 rounded-full" />)}</span>
  <BoneText className="w-28 text-caption" /></div>

export default function CoachSeasonPlan() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const coachSquad = useCoachSquad(user?.id)
  const squad = planSquad(coachSquad)
  // TRAK-598: on a laptop the side menu's picker names the squad, so the line under the title gives only the state.
  const sideMenu = useSideMenuScreen()
  const season = useSeasonPlan(user?.id, squad)
  const objectives = useQuery({
    queryKey: seasonObjectivesKey(user?.id, season.plan?.id),
    queryFn: () => loadSeasonObjectives(season.plan!.id),
    enabled: !!season.plan,
  })
  const loaded = !!squad && !season.isPending && !season.error && (!season.plan || objectives.isSuccess)
  // TRAK-990: before the coach's squads are known there's no squad yet, which isn't All: the page waits, as for its plan.
  const failed = !squad ? coachSquad.failed : !!season.error || !!objectives.error
  const loading = squad ? !loaded && !failed : !coachSquad.ready && !coachSquad.failed
  const onPositions = !!useMatch('/coach/season-plan/positions'), onObjectives = !!useMatch('/coach/season-plan/objectives')
  const onShare = !!useMatch('/coach/season-plan/share')
  const editing = useMatch('/coach/season-plan/edit/:part')?.params.part ?? null
  const step = onPositions ? 1 : onObjectives ? 2 : onShare ? 3 : 0
  const goTo = (index: number) => navigate(STEP_PATHS[index])
  const shared = season.plan?.shared_at ? season.plan : null
  const idp = useFeature('idp')
  const sharedOn = shared ? lastShared(shared) : null

  return (
    <div className="min-h-screen bg-ground pb-24">
      <div className={WIDE_COLUMN}>
        {/* An edit screen has its own heading, and Cancel as its way out (TRAK-422: under the same trail, 20 px down). */}
        {/* View plan draws its own header (TRAK-845: Share only when there is something new to share). */}
        {shared && user && loaded && !editing && step === 0 ? null
          : editing && (shared || loading) ? <CoachTrail className="mt-5" current={isPart(editing) ? t(PLAN_PARTS[editing]) : t('nav:seasonPlan')}
            steps={[{ label: t('nav:seasonPlan'), href: '/coach/season-plan' }]} />
          // TRAK-378: on a phone the avatar opens the side menu, where the squad picker is (TRAK-376).
          : <PageTop menu title={t('nav:seasonPlan')} trail={<CoachTrail current={t('nav:seasonPlan')} />}
            // TRAK-884: the shared pill's place while the plan loads (on a phone it's under the title).
            pill={loading && step === 0 && <Bone className="h-[26px] w-36 rounded-full" />}
            below={loading ? step !== 0 && <span className="-mt-1"><BoneText className="w-32 text-caption" /></span> : squad && !failed && <p className="-mt-1 flex items-center gap-2 text-caption text-ink-3">
              <span>{sideMenu ? '' : `${squad}, `}{sharedOn ? t('seasonPlan:sharedOn', { day: shortDate(sharedOn) }) : season.plan ? t('seasonPlan:draft') : t('seasonPlan:notStarted')}</span>
              {!sharedOn && season.plan && <OnlyYou small />}</p>} />}
        {failed ? <LoadAlert title={t('seasonPlan:couldntLoadPlan')} onRetry={() => { if (!squad) coachSquad.retry(); else { season.retry(); void objectives.refetch() } }} />
          // TRAK-990: an edit screen waits for all it shows, so its report days and its choices don't come late.
          : editing && (loading || (shared && user)) ? <div className="pt-4"><Arriving key={editing} waiting={loading} outline={<PlanEditOutline label={t('seasonPlan:loadingPlan')} part={editing} />}>
            {!loading && shared && user && squad && <PlanEdit part={editing} coachId={user.id} squad={squad} plan={shared} />}</Arriving></div>
          : loading ? (step === 0 ? <SeasonPlanOutline label={t('seasonPlan:loadingPlan')} className="pt-6 laptop:pt-8" />
            : <div className="grid gap-5"><StepperBones />{step === 1 ? <PositionsOutline label={t('seasonPlan:loadingPlan')} asking={false} />
              : step === 2 ? <PlayerObjectivesOutline label={t('seasonPlan:loadingPlan')} /> : <ShareOutline label={t('seasonPlan:loadingPlan')} />}</div>)
          : !squad ? <p className="text-caption text-ink-2">{t('seasonPlan:pickOneSquad')}</p>
          : shared && user ? (step !== 0 ? <Navigate to={{ pathname: '/coach/season-plan', search: location.search }} replace />
            : <PlanView coachId={user.id} squad={squad} plan={shared} seasonObjectives={objectives.data ?? []} />)
          : editing ? <Navigate to="/coach/season-plan" replace />
          : <div className="arc grid gap-5">
            {/* TRAK-833 (IDP 23/27): who has told the coach about their game, with Remind, over every step. */}
            {idp && user && <JoiningCount coachId={user.id} squad={squad} />}
            <Stepper steps={STEPS.map(s => ({ id: s.id, label: t(s.label) }))} current={step} label={t('seasonPlan:stepsLabel')} onStepSelect={goTo} jumpAhead />
            {/* Keyed by squad, not plan: the first save creates the plan, and "Saved" must survive it. */}
            <div className={step === 0 ? undefined : 'hidden'}>
              <SetUp key={squad} squad={squad} plan={season.plan} saved={objectives.data ?? []} onNext={() => goTo(1)} />
            </div>
            {step === 1 && user && <PositionsStep coachId={user.id} squad={squad} plan={season.plan} onBack={() => goTo(0)} onNext={() => goTo(2)} />}
            {step === 2 && user && <ObjectivesStep coachId={user.id} seasonObjectives={objectives.data ?? []}
              onBack={() => goTo(1)} onPositions={() => goTo(1)} onNext={() => goTo(3)} />}
            {step === 3 && user && <ShareStep coachId={user.id} squad={squad} plan={season.plan} seasonObjectives={objectives.data ?? []}
              onBack={() => goTo(2)} onSeason={() => goTo(0)} onShared={() => navigate('/coach/season-plan', { replace: true })} />}
          </div>}
      </div>
      <NavBar role="coach" activeTab={location.pathname} onNavigate={navigate} />
    </div>
  )
}

function SetUp({ squad, plan, saved, onNext }: { squad: string; plan: SeasonPlan | null; saved: SeasonObjective[]; onNext: () => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const client = useQueryClient()
  const [form, setForm] = useState<Form>(() => toForm(plan, saved))
  const [savedNow, setSavedNow] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  // Every change counts, so a save that lands after more typing doesn't say "Saved" for what it never sent.
  const version = useRef(0)
  const nextKey = useRef(0)
  // Until the coach types, the form follows what's saved: a plan whose objectives arrive late never shows as empty
  // (CI, 3 Nov). Once the coach has typed, only a save replaces the form.
  const shownFrom = useRef(savedKey(plan, saved))
  useEffect(() => {
    const next = savedKey(plan, saved)
    if (version.current !== 0 || next === shownFrom.current) return
    shownFrom.current = next
    setForm(toForm(plan, saved))
  }, [plan, saved])
  const change = (next: Form) => {
    version.current += 1
    setForm(next)
    setSavedNow(false)
    setProblem(null)
  }
  const add = (title: string, looksLike: string, phase: string | null) => {
    const key = `new-${(nextKey.current += 1)}`
    change({ ...form, objectives: [...form.objectives, { key, title, looksLike, phase }] })
    if (!title) setFocusKey(key)
  }
  const datesProblem = form.startsOn && form.endsOn && form.endsOn <= form.startsOn ? END_BEFORE_START : null

  const save = useMutation({
    mutationFn: async (sent: { form: Form; version: number }) => {
      const dates = { starts_on: sent.form.startsOn || null, ends_on: sent.form.endsOn || null, eval_every: sent.form.evalEvery }
      let planId = plan?.id
      if (planId) {
        const { error } = await supabase.from('season_plans').update(dates).eq('id', planId)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('season_plans').insert({ squad, ...dates }).select('id').single()
        if (error) throw error
        planId = data.id
      }
      await writeSeasonObjectives(planId!, saved, sent.form.objectives, !!plan?.shared_at)
      return { plan: await loadSeasonPlan(user!.id, squad), objectives: await loadSeasonObjectives(planId!) }
    },
    onSuccess: (result, sent) => {
      client.setQueryData(seasonObjectivesKey(user?.id, result.plan?.id), result.objectives)
      client.setQueryData(seasonPlanKey(user?.id, squad), result.plan)
      if (sent.version !== version.current) return
      setForm(toForm(result.plan, result.objectives))
      setSavedNow(true)
    },
    onError: () => setProblem(SAVE_FAILED),
  })
  const submit = (then?: () => void) => {
    if (datesProblem) return setProblem(datesProblem)
    if (form.objectives.some(o => !o.title.trim())) return setProblem(NO_TITLE)
    save.mutate({ form, version: version.current }, { onSuccess: () => then?.() })
  }
  // Next saves first when anything is unsaved, so leaving from a later step never drops this one's typing.
  const next = () => (version.current === 0 || savedNow ? onNext() : submit(onNext))

  return (
    <div className="arc grid gap-5">
      <div className="grid items-start gap-5 laptop:grid-cols-2">
        <section aria-labelledby="season-dates" className={`grid gap-4 ${CARD}`}>
          <h2 id="season-dates" className={SECTION_LABEL}>{t('seasonPlan:yourSeason')}</h2>
          {/* TRAK-503: side by side only while each gets 13rem, the room a whole date and its arrow need. The card is
              half the step on a laptop, so the card's width decides, not the screen's. */}
          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
            <DatePicker label={t('seasonPlan:starts')} value={isoToDate(form.startsOn)} onChange={date => change({ ...form, startsOn: dateToIso(date) })} />
            <DatePicker label={t('seasonPlan:ends')} value={isoToDate(form.endsOn)} onChange={date => change({ ...form, endsOn: dateToIso(date) })}
              minDate={isoToDate(form.startsOn)} />
          </div>
          {datesProblem && <p role="alert" className="text-caption text-danger">{t(datesProblem)}</p>}
          <EvaluationRhythm every={form.evalEvery} startsOn={form.startsOn || null} endsOn={form.endsOn || null}
            onChange={every => change({ ...form, evalEvery: every })}
            line={firstDateLine({ startsOn: form.startsOn || null, endsOn: form.endsOn || null, every: form.evalEvery, today: localTodayISO() })} />
        </section>

        <SeasonObjectivesEditor objectives={form.objectives} focusKey={focusKey} removeWord="Delete"
          onChange={objectives => change({ ...form, objectives })} onAdd={add} />
      </div>

      {problem && <Alert tone={problem === SAVE_FAILED ? 'danger' : 'warning'} title={t(problem)} />}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" loading={save.isPending} onClick={() => submit()}>{savedNow ? t('seasonPlan:saved') : t('seasonPlan:saveDraft')}</Button>
        <Button className="pine-buttons" disabled={save.isPending} onClick={next}>{t('seasonPlan:nextPositions')}</Button>
      </div>
    </div>
  )
}
