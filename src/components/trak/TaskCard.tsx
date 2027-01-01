import { StatusPill } from '@/components/trak/standard/StatusPill'
import { Link, useNavigate } from 'react-router-dom'
import { aboutWord, answerWord, dueLabel, fromCoach, taskGroup, type MyTask } from '@/lib/tasks'
import { useLanguage, useTranslation } from '@/lib/i18n'
import { listLine } from '@/lib/list-line'
import { Button } from '@/components/arc/button/button'
import { topicTitle } from '@/lib/play-it-right-homework'
import { lessonPath, topicPath, useCurriculum, useHomeworkTopic } from '@/lib/play-it-right-player'
import type { Topic } from '@/lib/library/curriculum'
import { useAuth } from '@/contexts/AuthContext'
import { AnswerButton } from './AnswerButton'

/* TRAK-669 (coach–player rename 2/6, Makis's contract): one task on the player's My tasks (TRAK-579), moved here from
   MyTasks.tsx unchanged. Updated when the coach has changed what it's about; its title, who it's from and when it's
   due on the academy's clock; and its one answer (AnswerButton, TRAK-697), with Undo until it's due.
   TRAK-677: in the language showing, and "From Coach, training plan" says what it's about (Makis's rules).
   Kostas, 1 Dec: a row in My tasks' one box, under a thin line: what, who and when, then the answer under them, so
   every line stays whole on a phone.
   TRAK-1003 (Play It Right, new look 11/15): Play It Right homework is TopicHomeworkRow. Homework sent before the topics
   is a plain row, its title as sent: what it opened is gone (TRAK-1007). */

/** TRAK-1006: "Play It Right: First touch", the topic in the reader's language, while its row isn't in yet. Its own piece,
 *  so only homework loads the topics. */
export function HomeworkTitle({ title }: { title: string }) {
  const { language } = useLanguage()
  return <>{topicTitle(title, useCurriculum(language !== 'en').data)}</>
}

const LINK = 'rounded-md underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-brand'
const caption = (task: MyTask) => listLine([fromCoach(task.coach_name), aboutWord(task.source_type), task.due_at && dueLabel(task.due_at, task.time_zone)])

/** TRAK-1003: a topic a coach sent as homework: its name (to its page), the coach's line, who and when, and Play. Playing
 *  it to its end answers it (PlayItRightTopic.tsx), so there is no Done to press; then it says Done. New task's preview
 *  draws the same row, so the coach sees what the player will. */
export function TopicHomeworkRow({ task, topic, why, line = true }: { task: MyTask; topic: Topic; why: string | null; line?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <article className="grid gap-3 px-5 py-4" style={line ? { borderTop: '1px solid var(--border-subtle)' } : undefined}>
    <div className="grid min-w-0 gap-1.5">
      <h3 className="text-body font-medium text-ink"><Link to={topicPath(topic.id)} className={LINK}>{topic.name}</Link></h3>
      {why && <p className="text-body text-ink-2">{why}</p>}
      <p className="text-caption text-ink-3">{caption(task)}</p>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {task.answered
        ? <StatusPill tone="done" size="sm">{t('playItRight:done')}</StatusPill>
        : <Button size="sm" aria-label={`${t('playItRight:playTopic')}: ${topic.name}`} onClick={() => navigate(lessonPath(topic.id))}>{t('playItRight:playTopic')}</Button>}
    </div>
  </article>
}

type Props = {
  task: MyTask; offline: boolean; onAnswer: (undo: boolean) => void
  /** The thin line on top, between rows in My tasks; off for a card on its own (Send a task's preview). */
  line?: boolean
}

/** Homework: its topic's row once that's known (TRAK-1003); until then, and for homework from before the topics, the plain row. */
function HomeworkCard(props: Props) {
  const { user } = useAuth()
  const sent = useHomeworkTopic(user?.id, props.task.task_id)
  return sent.topic ? <TopicHomeworkRow task={props.task} topic={sent.topic} why={sent.why} line={props.line} /> : <Card {...props} pending={sent.pending} />
}

export function TaskCard(props: Props) {
  return props.task.source_type === 'play_it_right' ? <HomeworkCard {...props} /> : <Card {...props} />
}

function Card({ task, offline, onAnswer, line = true, pending = false }: Props & { pending?: boolean }) {
  const { t } = useTranslation()
  const label = answerWord(task.answer_kind)
  const dueToday = !!task.due_at && taskGroup(task) === 'today'
  return (
    <article className="grid gap-3 px-5 py-4" style={line ? { borderTop: '1px solid var(--border-subtle)' } : undefined}>
      <div className="grid min-w-0 gap-1.5">
        {/* TRAK-688: a training plan that changed after the Got it says Updated too, and its Got it stands. */}
        {(task.outdated || task.updated) && <StatusPill tone="watch" size="sm">{t('common:updated')}</StatusPill>}
        {/* TRAK-601: a training plan's Got it opens the plan to read first. */}
        <h3 className="text-body font-medium text-ink">{task.source_type === 'training_plan' && task.source_id
          ? <Link to={`/player/event/${task.source_id}`} state={{ from: '/player/home' }} className={LINK}>{task.title}</Link>
          : task.source_type === 'play_it_right' ? <HomeworkTitle title={task.title} /> : task.title}</h3>
        {/* TRAK-684: the coach's name. Kostas, 1 Dec: due today is the one hint of priority; TRAK-903, a yellow box with dark words. */}
        {dueToday
          ? <p className="text-caption text-ink-3">{listLine([fromCoach(task.coach_name), aboutWord(task.source_type)])}, <span
            className="rounded-md bg-attention px-1.5 py-0.5 font-medium text-on-attention">{dueLabel(task.due_at!, task.time_zone)}</span></p>
          : <p className="text-caption text-ink-3">{caption(task)}</p>}
      </div>
      {/* Until it's known whether it's a topic, no button that would change under the finger. */}
      {!pending && <div>
        {/* TRAK-697: AnswerButton, filled as before (primary); Undo until it's due. */}
        <AnswerButton primary label={label} name={task.title} answered={task.answered} outdated={task.outdated} disabled={offline}
          undoUntil={task.due_at} onAnswer={() => onAnswer(false)} onUndo={() => onAnswer(true)} />
      </div>}
    </article>
  )
}
