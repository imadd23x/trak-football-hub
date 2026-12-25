import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { LoadError } from '@/components/trak/LoadError'
import { TaskCard } from '@/components/trak/TaskCard'
import { HomeworkRow, useRunningHomework } from '@/components/player/Homework'
import { answerWord, taskGroup, tasksToShow, useAnswerTask, useMyTasks, type MyTask, type TaskGroup } from '@/lib/tasks'
import { offlineLine, useOnline } from '@/lib/online'
import { useSaysOffline } from '@/components/player/OfflineBanner'
import { useTranslation } from '@/lib/i18n'
import { RowButton } from '@/components/trak/standard'
import { SECTION_LABEL } from '@/components/trak/standard/SectionLabel'

/* TRAK-579 (coach–player P02, Makis's PR list of 23 Nov): what the coach asked the player to confirm, on Home under
   the week. One card per task with the one answer it asks for; Undo until it's due, then the card goes. A Got it the
   coach has since changed comes back first, marked Updated. Nothing when there's nothing to answer, which is also
   every academy with the tasks switch off (my_tasks returns no rows), so no empty line and no skeleton that vanishes.
   TRAK-669: each card is TaskCard, its button ConfirmButton (src/components/trak/, Makis's contract).
   TRAK-677: in the language showing.
   Kostas, 1 Dec: one box; what's still to answer, soonest due first (the order says the priority, no headings; a task
   due today says so in the warning colour); answered ones fold away under "Answered" at the foot.
   TRAK-827: the homework running this week, after what's still to answer. */

export function MyTasks() {
  const { t } = useTranslation()
  const { data, isError, isFetching, refetch } = useMyTasks()
  const answer = useAnswerTask()
  const online = useOnline()
  // TRAK-697: in the player frame the page's one banner says it.
  const saysOffline = useSaysOffline()
  const [now, setNow] = useState(Date.now)
  const [said, setSaid] = useState('')
  const [answeredOpen, setAnsweredOpen] = useState(false)
  const { running, today } = useRunningHomework()
  const sorted = tasksToShow(data ?? [], now)
  // Kostas, 1 Dec: a task stays in its place and group when it's answered, so the player sees their tick. The order and
  // the groups are set again when a task arrives or leaves, and on the next visit.
  const ids = sorted.map(t => t.task_id).sort().join(',')
  const order = useRef<{ ids: string; rows: { id: string; group: TaskGroup }[] }>()
  if (order.current?.ids !== ids) order.current = { ids, rows: sorted.map(t => ({ id: t.task_id, group: taskGroup(t, now) })) }
  const placed = order.current.rows.flatMap(row => sorted.filter(t => t.task_id === row.id).map(task => ({ task, group: row.group })))
  const shown = placed.map(row => row.task)
  const answeredRows = placed.filter(row => row.group === 'answered').map(row => row.task)

  // Redraw when the soonest one falls due, so it leaves with its Undo (again if the timer fires a little early).
  const next = Math.min(...shown.map(t => (t.due_at ? Date.parse(t.due_at) : Infinity)))
  useEffect(() => {
    if (!Number.isFinite(next)) return
    const timer = setTimeout(() => setNow(Date.now()), Math.min(Math.max(next - Date.now(), 0), 2 ** 31 - 1))
    return () => clearTimeout(timer)
  }, [next, now])

  // Kostas, 1 Dec: one box for all the tasks, like the week above it (its title inside, the same border and corners),
  // each task a row under a thin line, rather than a box per task.
  const box = { border: '1px solid var(--border)', borderRadius: 'var(--radius-surface)', background: 'var(--surface)' }
  const heading = <h2 id="my-tasks" className={SECTION_LABEL}>{t('common:myTasks')}</h2>
  if (!data) {
    return isError
      ? <section aria-labelledby="my-tasks" className="arc pine-buttons"><div className="grid gap-3 p-5" style={box}>{heading}
        <LoadError what={t('common:yourTasks')} onRetry={() => refetch()} retrying={isFetching} /></div></section>
      : null
  }
  if (!shown.length && !running.length) return null

  const send = (task: MyTask, undo: boolean) => {
    const what = `${answerWord(task.answer_kind)}: ${task.title}`
    setSaid(undo ? t('common:taskTakenBack', { what }) : what)
    answer.mutate({ taskId: task.task_id, undo }, {
      onError: () => { setSaid(''); toast(t('common:taskDidntSave')) },
    })
  }
  return (
    <section aria-labelledby="my-tasks" className="arc pine-buttons">
      <div className="overflow-hidden" style={box}>
        <div className="grid gap-1 px-5 pb-4 pt-5">
          {heading}
          {!online && saysOffline && <p className="text-caption text-ink-2">{offlineLine()}</p>}
        </div>
        {placed.filter(row => row.group !== 'answered').map(row =>
          <TaskCard key={row.task.task_id} task={row.task} offline={!online} onAnswer={undo => send(row.task, undo)} />)}
        {running.map(h => <HomeworkRow key={h.id} homework={h} today={today} />)}
        {answeredRows.length > 0 && <div role="group" aria-labelledby="my-tasks-answered">
          <RowButton id="my-tasks-answered" aria-expanded={answeredOpen} onClick={() => setAnsweredOpen(open => !open)}
            className="flex min-h-11 w-full items-center justify-between gap-2 px-5 py-2.5 text-left text-meta font-medium text-ink-3 focus-visible:ring-inset"
            style={{ borderTop: '1px solid var(--border-subtle)' }}>
            {t('common:taskGroupAnswered', { count: answeredRows.length })}
            <ChevronDown size={18} aria-hidden="true" className={answeredOpen ? 'rotate-180' : undefined} />
          </RowButton>
          {answeredOpen && answeredRows.map(task =>
            <TaskCard key={task.task_id} task={task} offline={!online} onAnswer={undo => send(task, undo)} />)}
        </div>}
      </div>
      <p role="status" aria-live="polite" className="sr-only">{said}</p>
    </section>
  )
}
