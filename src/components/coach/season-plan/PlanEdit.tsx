import { useState, type ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronLeft } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { dateToIso, isoToDate, seasonPlanKey, type SeasonPlan } from '@/lib/season-plan'
import { DEFAULT_WATCH_RULE, effectiveRule, isWatchRule, rulesFor, type WatchRule } from '@/lib/watch-first'
import { trainsIn, useSetWatchRule, useTrainingSquads } from './useWatching'
import { EvaluationRhythm, ReportDaysList } from './EvaluationRhythm'
import { useSquadEvaluations } from './useEvaluation'
import { evaluationDates, evaluationDue, nextDateLine, rhythmOf, type EvalEvery } from '@/lib/evaluation'
import { i18n, useTranslation } from '@/lib/i18n'
import { OnlyYou } from '@/components/coach/games/OnlyYou'

/* TRAK-356 (Season plan 8/18, spec TRAK-348): one part of a shared plan, edited on one screen (Tarek, 1 Nov). Cancel
   leaves it as it was; Save keeps the change, which waits under "Not shared yet" until the coach shares the changes.
   Removing a season objective here retires it: it stays in the plan's history, with its dates. The watching reminder
   (TRAK-355) is the coach's alone, so it never waits to be shared. TRAK-364: the evaluation's rhythm, which waits
   under "Not shared yet" as the evaluation dates, as the season's dates do. TRAK-845: the season objectives are edited
   on View plan itself (one in place, or all in a pop-up); their old address goes back to the plan. */

const PLAN_PARTS = { schedule: 'seasonPlan:part_schedule', reminder: 'seasonPlan:part_reminder' } as const
type Part = keyof typeof PLAN_PARTS
const isPart = (part: string): part is Part => part in PLAN_PARTS
// The two screens Edit schedule replaced (24 Nov) keep their addresses.
const OLD_PARTS: Record<string, Part> = { dates: 'schedule', evaluation: 'schedule' }

const PLAN = '/coach/season-plan'
// Read when shown, so they follow the language showing.
const saveFailed = () => i18n.t('seasonPlan:editSaveFailed')
const savedShareLater = () => i18n.t('seasonPlan:savedShareLater')

export function PlanEdit({ part, coachId, squad, plan }: { part: string; coachId: string; squad: string; plan: SeasonPlan }) {
  if (OLD_PARTS[part]) return <Navigate to={`${PLAN}/edit/${OLD_PARTS[part]}`} replace />
  if (!isPart(part)) return <Navigate to={PLAN} replace />
  return part === 'schedule' ? <ScheduleEdit coachId={coachId} squad={squad} plan={plan} /> : <ReminderEdit coachId={coachId} squad={squad} plan={plan} />
}

function EditScreen({ part, problem, saving, canSave, onSave, children, after }: {
  part: Part; problem: string | null; saving: boolean; canSave: boolean; onSave: () => void; children: ReactNode
  /** Under Cancel and Save (TRAK-881: Edit schedule's report days). */
  after?: ReactNode
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const back = () => navigate(PLAN)
  return (
    // TRAK-852: a small form on the page itself, as Pen draws it: no card round its fields, no wider than a form.
    <div className="arc grid max-w-[42rem] gap-5">
      <button type="button" onClick={back}
        className="inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-body font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <ChevronLeft size={16} aria-hidden="true" />{t('nav:seasonPlan')}
      </button>
      {/* TRAK-423: no grey "Edit" over the title; the page already says what it is. */}
      <header className="grid gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-card font-medium tracking-[-0.01em] text-ink">{t(PLAN_PARTS[part])}</h1>
          {part === 'reminder' && <OnlyYou />}
        </div>
        {part !== 'reminder' && <p className="text-caption text-ink-3">{t('seasonPlan:changesWait')}</p>}
      </header>
      {children}
      {problem && <Alert tone={problem === saveFailed() ? 'danger' : 'warning'} title={problem} />}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" onClick={back}>{t('seasonPlan:cancel')}</Button>
        <Button loading={saving} disabled={!canSave} onClick={onSave}>{t('seasonPlan:save')}</Button>
      </div>
      {after}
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
  const saved = rhythmOf(plan).every
  const [every, setEvery] = useState<EvalEvery>(saved)
  const [problem, setProblem] = useState<string | null>(null)
  const evaluation = useSquadEvaluations(coachId, [squad])
  const mine = evaluation.list.find(e => e.squad === squad)
  const datesChanged = startsOn !== (plan.starts_on ?? '') || endsOn !== (plan.ends_on ?? '')
  const rhythmChanged = every !== saved
  // Share needed both dates, so a shared plan keeps them.
  const bad = !startsOn || !endsOn ? t('seasonPlan:keepBothDates') : endsOn <= startsOn ? t('seasonPlan:endBeforeStart') : null
  // As Home will work it out once saved: from the day the plan was shared, after the last evaluation, the academy's day.
  const due = mine && evaluationDue({
    dates: evaluationDates({ startsOn: startsOn || null, endsOn: endsOn || null, every }),
    sharedOn: mine.sharedOn, lastDueOn: mine.lastDueOn, today: evaluation.today,
  })
  const line = due ? nextDateLine(due, evaluation.today) : evaluation.failed ? t('seasonPlan:couldntWorkOutNext') : t('seasonPlan:workingOutNext')
  // TRAK-881: the report days, as they fall with what is on the screen now, listed under the form.
  const days = evaluationDates({ startsOn: startsOn || null, endsOn: endsOn || null, every })
  const current = due ? due.since ?? due.next : days.find(d => d >= evaluation.today) ?? null
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('season_plans').update({
        ...(datesChanged ? { starts_on: startsOn, ends_on: endsOn } : {}),
        ...(rhythmChanged ? { eval_every: every } : {}),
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
    <EditScreen part="schedule" problem={problem} saving={save.isPending} canSave={(datesChanged || rhythmChanged) && !bad} onSave={() => save.mutate()}
      after={<ReportDaysList days={days} current={current} dueNow={!!due?.dueOn} />}>
      <section aria-label={t('seasonPlan:yourSeason')} className="grid gap-4">
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
          <DatePicker label={t('seasonPlan:starts')} value={isoToDate(startsOn)} onChange={edit(setStartsOn)} />
          <DatePicker label={t('seasonPlan:ends')} value={isoToDate(endsOn)} onChange={edit(setEndsOn)} minDate={isoToDate(startsOn)} />
        </div>
        {datesChanged && bad && <p role="alert" className="text-caption text-danger">{bad}</p>}
      </section>
      <section aria-label={t('seasonPlan:reports')} className="grid gap-4">
        <EvaluationRhythm bare every={every} line={line} startsOn={startsOn || null} endsOn={endsOn || null}
          current={due ? due.since ?? due.next : undefined} onChange={next => { setEvery(next); setProblem(null) }} />
      </section>
    </EditScreen>
  )
}

const chip = (on: boolean) =>
  `min-h-10 rounded-full border px-3.5 text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink'}`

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
      <section aria-label={t('seasonPlan:part_reminder')} className="grid gap-3">
        <div role="group" aria-labelledby="reminder-edit" className="grid gap-2">
          <span id="reminder-edit" className="text-caption font-medium text-ink">{t('seasonPlan:remindMeAfter')}</span>
          <div className="flex flex-wrap gap-2">
            {rulesFor(hasTrainings).map(option => <button key={option.value} type="button" aria-pressed={current === option.value} className={chip(current === option.value)}
              onClick={() => { setRule(option.value); setProblem(null) }}>{option.label}</button>)}
          </div>
        </div>
        <p className="text-caption text-ink-3">{hasTrainings ? t('seasonPlan:trainingsCountOwn') : ''}{t('seasonPlan:fourWeeksAtLatest')}</p>
      </section>
    </EditScreen>
  )
}
