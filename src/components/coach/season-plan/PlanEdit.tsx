import { useRef, useState, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronLeft } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import {
  dateToIso, isoToDate, removedSeasonObjectivesKey, seasonObjectivesKey, seasonPlanKey, writeSeasonObjectives,
  type SeasonObjective, type SeasonPlan,
} from '@/lib/season-plan'
import { DEFAULT_WATCH_RULE, effectiveRule, isWatchRule, rulesFor, type WatchRule } from '@/lib/watch-first'
import { SeasonObjectivesEditor, type EditableObjective } from './SeasonObjectivesEditor'
import { trainsIn, useSetWatchRule, useTrainingSquads } from './useWatching'
import { EvaluationRhythm } from './EvaluationRhythm'
import { useSquadEvaluations } from './useEvaluation'
import { evaluationDates, evaluationDue, nextDateLine, rhythmOf, type EvalEvery } from '@/lib/evaluation'
import { i18n, useTranslation } from '@/lib/i18n'

/* TRAK-356 (Season plan 8/18, spec TRAK-348): one part of a shared plan, edited on one screen (Tarek, 1 Nov). Cancel
   leaves it as it was; Save keeps the change, which waits under "Not shared yet" until the coach shares the changes.
   Removing a season objective here retires it: it stays in the plan's history, with its dates. The watching reminder
   (TRAK-355) is the coach's alone, so it never waits to be shared. TRAK-364: the evaluation's rhythm, which waits
   under "Not shared yet" as the evaluation dates, as the season's dates do. */

const PLAN_PARTS = { schedule: 'seasonPlan:part_schedule', objectives: 'seasonPlan:part_objectives', reminder: 'seasonPlan:part_reminder' } as const
type Part = keyof typeof PLAN_PARTS
const isPart = (part: string): part is Part => part in PLAN_PARTS
// The two screens Edit schedule replaced (24 Nov) keep their addresses.
const OLD_PARTS: Record<string, Part> = { dates: 'schedule', evaluation: 'schedule' }

const PLAN = '/coach/season-plan'
// Read when shown, so they follow the language showing.
const saveFailed = () => i18n.t('seasonPlan:editSaveFailed')
const savedShareLater = () => i18n.t('seasonPlan:savedShareLater')

export function PlanEdit({ part, coachId, squad, plan, seasonObjectives }: {
  part: string
  coachId: string
  squad: string
  plan: SeasonPlan
  seasonObjectives: SeasonObjective[]
}) {
  if (OLD_PARTS[part]) return <Navigate to={`${PLAN}/edit/${OLD_PARTS[part]}`} replace />
  if (!isPart(part)) return <Navigate to={PLAN} replace />
  return part === 'schedule' ? <ScheduleEdit coachId={coachId} squad={squad} plan={plan} />
    : part === 'reminder' ? <ReminderEdit coachId={coachId} squad={squad} plan={plan} />
    : <ObjectivesEdit coachId={coachId} squad={squad} plan={plan} saved={seasonObjectives} />
}

function EditScreen({ part, problem, saving, canSave, onSave, children }: {
  part: Part; problem: string | null; saving: boolean; canSave: boolean; onSave: () => void; children: ReactNode
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const back = () => navigate(PLAN)
  return (
    <div className="arc grid gap-5">
      <button type="button" onClick={back}
        className="inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-[15px] font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <ChevronLeft size={16} aria-hidden="true" />{t('nav:seasonPlan')}
      </button>
      {/* TRAK-423: no grey "Edit" over the title; the page already says what it is. */}
      <header className="grid gap-1">
        <h1 className="text-[22px] font-medium tracking-[-0.01em] text-ink">{t(PLAN_PARTS[part])}</h1>
        <p className="text-sm text-ink-3">{part === 'reminder' ? t('seasonPlan:onlyYouSee') : t('seasonPlan:changesWait')}</p>
      </header>
      {children}
      {problem && <Alert tone={problem === saveFailed() ? 'danger' : 'warning'} title={problem} />}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={back}>{t('seasonPlan:cancel')}</Button>
        <Button loading={saving} disabled={!canSave} onClick={onSave}>{t('seasonPlan:save')}</Button>
      </div>
    </div>
  )
}

/** 24 Nov (pitch-ready page): the season's dates and how often reports go out, on one screen behind Edit schedule.
 *  Each waits under "Not shared yet" as before: the database marks dates and evaluation separately. */
function ScheduleEdit({ coachId, squad, plan }: { coachId: string; squad: string; plan: SeasonPlan }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const client = useQueryClient()
  const [startsOn, setStartsOn] = useState(plan.starts_on ?? '')
  const [endsOn, setEndsOn] = useState(plan.ends_on ?? '')
  const saved = rhythmOf(plan)
  const [rhythm, setRhythm] = useState<{ every: EvalEvery; day: number }>(saved)
  const [problem, setProblem] = useState<string | null>(null)
  const evaluation = useSquadEvaluations(coachId, [squad])
  const mine = evaluation.list.find(e => e.squad === squad)
  const datesChanged = startsOn !== (plan.starts_on ?? '') || endsOn !== (plan.ends_on ?? '')
  const rhythmChanged = rhythm.every !== saved.every || rhythm.day !== saved.day
  // Share needed both dates, so a shared plan keeps them.
  const bad = !startsOn || !endsOn ? t('seasonPlan:keepBothDates') : endsOn <= startsOn ? t('seasonPlan:endBeforeStart') : null
  // As Home will work it out once saved: from the day the plan was shared, after the last evaluation, the academy's day.
  const line = mine ? nextDateLine(evaluationDue({
    dates: evaluationDates({ startsOn: startsOn || null, endsOn: endsOn || null, every: rhythm.every, day: rhythm.day }),
    sharedOn: mine.sharedOn, lastDueOn: mine.lastDueOn, today: evaluation.today,
  }), evaluation.today) : evaluation.failed ? t('seasonPlan:couldntWorkOutNext') : t('seasonPlan:workingOutNext')
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('season_plans').update({
        ...(datesChanged ? { starts_on: startsOn, ends_on: endsOn } : {}),
        ...(rhythmChanged ? { eval_every: rhythm.every, eval_day: rhythm.day } : {}),
      }).eq('id', plan.id)
      if (error) throw error
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: seasonPlanKey(coachId, squad) })
      toast.success(savedShareLater())
      navigate(PLAN)
    },
    onError: () => setProblem(saveFailed()),
  })
  const edit = (set: (iso: string) => void) => (date: Date | undefined) => { set(dateToIso(date)); setProblem(null) }

  return (
    <EditScreen part="schedule" problem={problem} saving={save.isPending} canSave={(datesChanged || rhythmChanged) && !bad} onSave={() => save.mutate()}>
      <section aria-label={t('seasonPlan:yourSeason')} className="grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
          <DatePicker label={t('seasonPlan:starts')} value={isoToDate(startsOn)} onChange={edit(setStartsOn)} />
          <DatePicker label={t('seasonPlan:ends')} value={isoToDate(endsOn)} onChange={edit(setEndsOn)} minDate={isoToDate(startsOn)} />
        </div>
        {datesChanged && bad && <p role="alert" className="text-sm text-danger">{bad}</p>}
      </section>
      <section aria-label={t('seasonPlan:reports')} className="grid gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <EvaluationRhythm every={rhythm.every} day={rhythm.day} line={line} onChange={next => { setRhythm(next); setProblem(null) }} />
      </section>
    </EditScreen>
  )
}

function ObjectivesEdit({ coachId, squad, plan, saved }: { coachId: string; squad: string; plan: SeasonPlan; saved: SeasonObjective[] }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const client = useQueryClient()
  const [list, setList] = useState<EditableObjective[]>(() => saved.map(o => ({ key: o.id, id: o.id, title: o.title, looksLike: o.looks_like, phase: o.phase })))
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const nextKey = useRef(0)
  const changed = JSON.stringify(list.map(o => [o.id, o.title.trim(), o.looksLike.trim(), o.phase])) !== JSON.stringify(saved.map(o => [o.id, o.title, o.looks_like, o.phase]))
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: seasonObjectivesKey(coachId, plan.id) }),
    client.invalidateQueries({ queryKey: removedSeasonObjectivesKey(coachId, plan.id) }),
    client.invalidateQueries({ queryKey: seasonPlanKey(coachId, squad) }),
  ])
  const save = useMutation({
    mutationFn: () => writeSeasonObjectives(plan.id, saved, list, true),
    onSuccess: async () => {
      await refresh()
      toast.success(savedShareLater())
      navigate(PLAN)
    },
    // Part of it may have gone through: what's saved is read again, and what's typed stays.
    onError: () => { setProblem(saveFailed()); void refresh() },
  })
  const change = (next: EditableObjective[]) => { setList(next); setProblem(null) }
  const add = (title: string, looksLike: string, phase: string | null) => {
    const key = `new-${(nextKey.current += 1)}`
    change([...list, { key, title, looksLike, phase }])
    if (!title) setFocusKey(key)
  }
  const submit = () => (list.some(o => !o.title.trim()) ? setProblem(t('seasonPlan:titleOrRemove')) : save.mutate())

  return (
    <EditScreen part="objectives" problem={problem} saving={save.isPending} canSave={changed} onSave={submit}>
      <SeasonObjectivesEditor objectives={list} focusKey={focusKey} removeWord="Remove" onChange={change} onAdd={add} />
    </EditScreen>
  )
}

const chip = (on: boolean) =>
  `min-h-10 rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink'}`

function ReminderEdit({ coachId, squad, plan }: { coachId: string; squad: string; plan: SeasonPlan }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const training = useTrainingSquads(coachId)
  const set = useSetWatchRule(coachId, squad)
  const hasTrainings = trainsIn(training.data, squad)
  // What the squad follows now: a trainings rule counts as weeks where the squad has no trainings (TRAK-355).
  const saved = effectiveRule(isWatchRule(plan.watch_rule) ? plan.watch_rule : DEFAULT_WATCH_RULE, hasTrainings)
  const [rule, setRule] = useState<WatchRule | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const current = rule ?? saved
  const save = () => set.mutate({ planId: plan.id, rule: current }, {
    onSuccess: () => { toast.success(t('seasonPlan:savedDot')); navigate(PLAN) },
    onError: () => setProblem(saveFailed()),
  })

  return (
    <EditScreen part="reminder" problem={problem} saving={set.isPending} canSave={!training.isPending && current !== saved} onSave={save}>
      <section aria-label={t('seasonPlan:part_reminder')} className="grid gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
        <div role="group" aria-labelledby="reminder-edit" className="grid gap-2">
          <span id="reminder-edit" className="text-sm font-medium text-ink">{t('seasonPlan:remindMeAfter')}</span>
          <div className="flex flex-wrap gap-2">
            {rulesFor(hasTrainings).map(option => <button key={option.value} type="button" aria-pressed={current === option.value} className={chip(current === option.value)}
              onClick={() => { setRule(option.value); setProblem(null) }}>{option.label}</button>)}
          </div>
        </div>
        <p className="text-sm text-ink-3">{hasTrainings ? t('seasonPlan:trainingsCountOwn') : ''}{t('seasonPlan:fourWeeksAtLatest')}</p>
      </section>
    </EditScreen>
  )
}
