import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useState } from 'react'
import { toast } from 'sonner'
import { LoadError } from '@/components/trak/LoadError'
import { useTranslation } from '@/lib/i18n'
import { answerWord, useAnswerTask, useMyTasks, type MyTask } from '@/lib/tasks'
import { offlineLine, useOnline } from '@/lib/online'
import { useSaysOffline } from '@/components/player/OfflineBanner'
import { AnswerButton } from '@/components/trak/AnswerButton'
import { planTask, usePlayerPlan, workingOn } from '@/lib/player-plans'
import { DrillCard } from '@/components/trak/DrillCard'
import type { PlayerEvent } from '@/lib/player-events'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'
import { CARD } from '@/components/trak/standard/SectionCard'

/* TRAK-601 (coach–player P13, Makis's list of 23 Nov; Imad, 27 Nov: drills and set-up): a training's plan as its squad's
   players read it. One Got it for the whole plan, at the top: Updated and asked again after the coach saves a change,
   Undo until the training starts. "What we're working on" is the plan's parts. Each practice: its part and minutes, the
   drill, its picture when it's one of Trak's, the set-up and its details. Nothing for a training without a plan, or
   where the academy has tasks off.
   TRAK-676 (Makis's rules for every player screen): Got it and Undo are named after the plan for a screen reader, wait
   with the offline line while the phone is offline, and each answer is said to a screen reader, as on My tasks. */

export function TrainingPlan({ event }: { event: PlayerEvent }) {
  const { t } = useTranslation()
  const plan = usePlayerPlan(event.kind === 'training' ? event.id : null)
  const task = planTask(useMyTasks().data, event.id)
  const online = useOnline()
  // TRAK-697: in the player frame the page's one banner says it.
  const saysOffline = useSaysOffline()
  const [said, setSaid] = useState('')
  if (event.kind !== 'training') return null
  if (plan.isError) return <LoadError what={t('common:theTrainingPlan')} onRetry={() => plan.refetch()} retrying={plan.isFetching} />
  if (!plan.data?.length) return null
  return <section aria-labelledby="training-plan" className={`arc grid gap-4 ${CARD}`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="training-plan" className={SECTION_LABEL}>{t('common:trainingPlan')}</h2>
      {task && <GotIt task={task} offline={!online} onSaid={setSaid} />}
    </div>
    {task && !online && saysOffline && <p className="text-caption text-ink-2">{offlineLine()}</p>}
    <div className="grid gap-1">
      <h3 className="text-caption text-ink-3">{t('common:workingOn')}</h3>
      <p className="text-body font-medium text-ink">{workingOn(plan.data)}</p>
    </div>
    {/* TRAK-672: each drill is DrillCard (src/components/trak/, Makis's contract). */}
    <ol className="grid gap-4">{plan.data.map(practice => <DrillCard key={practice.position} practice={practice} />)}</ol>
    <p role="status" aria-live="polite" className="sr-only">{said}</p>
  </section>
}

/** The event sheet's line: what the training works on, when it has a plan. */
export function PlanInSheet({ event }: { event: PlayerEvent }) {
  const { t } = useTranslation()
  const plan = usePlayerPlan(event.kind === 'training' ? event.id : null)
  if (event.kind !== 'training' || !plan.data?.length) return null
  return <div className="grid gap-1 text-caption">
    <p className="text-ink-3">{t('common:workingOn')}</p>
    <p className="font-medium text-ink">{workingOn(plan.data)}</p>
  </div>
}

function GotIt({ task, offline, onSaid }: { task: MyTask; offline: boolean; onSaid: (words: string) => void }) {
  const { t } = useTranslation()
  const answer = useAnswerTask()
  const send = (undo: boolean) => {
    const what = `${answerWord('got_it')}: ${task.title}`
    onSaid(undo ? t('common:taskTakenBack', { what }) : what)
    answer.mutate({ taskId: task.task_id, undo }, { onError: () => { onSaid(''); toast(t('common:taskDidntSave')) } })
  }
  return <span className="flex items-center gap-3">
    {/* TRAK-688 (fix 10, Kostas 2 Dec): changed drills say Updated; the player's Got it stays and isn't asked again. */}
    {(task.outdated || task.updated) && <StatusPill tone="watch" size="sm">{t('common:updated')}</StatusPill>}
    {/* TRAK-669: the task's one answer is AnswerButton (TRAK-697), as on My tasks. TRAK-676: named after the plan. */}
    <AnswerButton primary label={answerWord('got_it')} name={task.title} answered={task.answered} outdated={task.outdated} disabled={offline}
      undoUntil={task.due_at} onAnswer={() => send(false)} onUndo={() => send(true)} />
  </span>
}
