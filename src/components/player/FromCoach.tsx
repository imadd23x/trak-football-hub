import { useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Check, ChevronRight, ClipboardList, Megaphone, TrafficCone, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/arc/button/button'
import { HomeworkDone, homeworkLink, useRunningHomework } from '@/components/player/Homework'
import { PixelArt } from '@/components/player/play-it-right/PixelArt'
import { CARD_EDGE, FOCUS, SectionLabel } from '@/components/trak/standard'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { HomeworkTitle } from '@/components/trak/TaskCard'
import { useMyAnnouncements } from '@/lib/announcements'
import { wasOpened } from '@/lib/games/news'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { listLine } from '@/lib/list-line'
import type { MyHomework } from '@/lib/my-homework'
import { useOnline } from '@/lib/online'
import type { Topic } from '@/lib/library/curriculum'
import { lessonPath, topicPath, useHomeworkTopic } from '@/lib/play-it-right-player'
import { newerThanReport, useLatestAssessment } from '@/lib/player-assessment'
import { matchTitle, usePlayerMatches, type PlayerMatch } from '@/lib/player-matches'
import { useFamilyReports } from '@/lib/player-report'
import { useSeenMarks } from '@/lib/seen-marks'
import { answerWord, dueLabel, dueMs, fromCoach, taskGroup, tasksToShow, useAnswerTask, useMyTasks, type MyTask } from '@/lib/tasks'
import { doneThisWeek, homeworkName } from '@/lib/training/library/homework'
import { cn } from '@/lib/utils'

/* TRAK-1087 (design locked by Imad, 29 Dec: "Notice board"; index TRAK-1067): what the coach sent, on Home, as a notice
   board. His message whole on top; To do, a row per task and per homework; then what he wrote about the player: the
   Coach's Evaluation, a new assessment, a new report. A part with nothing in it isn't drawn. Each part's look is drawn
   from what it is given, so the welcome's preview shows invented ones in it (TRAK-1051). */

const day = (iso: string, pattern = 'EEE d MMM') => format(parseISO(iso), pattern, { locale: dateLocale() })
/** A photo card's day, large: without its weekday, so what it is still fits beside it on a phone. */
export const photoDay = (iso: string) => day(iso, 'd MMM')
const answered = (task: MyTask) => task.answered && !task.outdated

/** The coach's message, whole however long, on the brand's colour. A short one is larger where there's room. */
export function Notice({ words, foot, children }: { words: string; foot: string; children: ReactNode }) {
  return <article className="grid gap-5 rounded-2xl bg-brand p-5 text-on-brand laptop:p-6">
    <div className="flex items-start gap-4">
      <Megaphone size={36} strokeWidth={1.75} aria-hidden="true" className="flex-none" />
      <p className={cn('m-0 min-w-0 whitespace-pre-line break-words text-card font-medium', words.length <= 160 && 'tablet:text-title')}>{words}</p>
    </div>
    <div className="flex items-center justify-between gap-3"><span className="text-caption opacity-80">{foot}</span>{children}</div>
  </article>
}

export const TO_DO = `m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`

/** The heading over To do, with how many are done. */
export function ToDoLabel({ id, done, total }: { id?: string; done: number; total: number }) {
  const { t } = useTranslation()
  return <SectionLabel id={id} action={<span className="text-caption text-ink-2">{t('common:doneOf', { done, total })}</span>}>{t('common:toDo')}</SectionLabel>
}

/** One thing to do: its picture, its name, its last day or its week, the coach's own line, and its button. A button too
 *  long to sit beside the name goes under it. */
export function ToDoRow({ picture, name, line, said, done, children }: {
  /** A homework topic's art; the others have a tile with their icon. */
  picture: ReactNode; name: ReactNode; line?: ReactNode; said?: string | null; done?: boolean; children?: ReactNode
}) {
  return <div className="flex flex-wrap items-center gap-4 p-4 tablet:px-5">
    <span aria-hidden="true" className="relative grid size-16 flex-none place-items-center overflow-hidden rounded-xl bg-you text-on-you">{picture}</span>
    <div className="grid min-w-0 flex-1 basis-28 gap-0.5">
      <p className={cn('m-0 break-words text-heading font-medium leading-snug', done ? 'text-ink-3 line-through' : 'text-ink')}>{name}</p>
      {line && <p className="m-0 text-caption text-ink-2">{line}</p>}
      {said && <q className="mt-1.5 block break-words border-l-[3px] border-you pl-2.5 text-body text-ink-2">{said}</q>}
    </div>
    {children && <div className="ml-auto flex flex-none items-center">{children}</div>}
  </div>
}

/** What a tile shows: the kind of thing, or a tick once it's done. */
export function Mark({ icon: Icon, done }: { icon: LucideIcon; done?: boolean }) {
  return done ? <Check size={36} strokeWidth={3} /> : <Icon size={34} strokeWidth={1.75} />
}

/** Something the coach wrote about the player, on the stadium's photo: the score or the day, and what it is. With `to`
 *  the whole card opens it. */
export function PhotoCard({ figure, words, to, heading }: { figure: string; words: string; to?: string; heading?: string }) {
  const look = 'relative isolate flex min-h-24 items-center gap-4 overflow-hidden rounded-2xl p-5 text-ink laptop:px-6'
  const inside = <>
    <img src="/events/stadium.jpg" srcSet="/events/stadium-phone.jpg 720w, /events/stadium.jpg 1280w" sizes="(min-width: 1024px) 42rem, 100vw"
      alt="" aria-hidden="true" className="absolute inset-0 -z-10 size-full object-cover" />
    <span className="relative z-10 flex-none font-kit kit-card leading-none">{figure}</span>
    <span className="relative z-10 min-w-0 flex-1 break-words text-heading font-medium">{words}</span>
    <ChevronRight aria-hidden="true" className="relative z-10 flex-none" />
  </>
  return to ? <Link to={to} data-event-photo="" aria-label={heading && `${heading}: ${figure} ${words}`} className={`${look} ${FOCUS}`}>{inside}</Link>
    : <div data-event-photo="" className={look}>{inside}</div>
}

/** A topic's art in a tile. Drawn at its own size, 94 px high, then made smaller: drawn at the tile's, it shows only the
 *  middle of the scene, with the player often cut off. */
function TopicArt({ topic }: { topic: Topic }) {
  return <span className="absolute left-1/2 top-0 h-[94px] w-[148px] origin-top -translate-x-1/2 scale-[0.69]"><PixelArt move={topic.id} label="" className="h-full" /></span>
}

const LINK = `rounded-md underline-offset-4 hover:underline ${FOCUS}`

/** A task, or a topic of Play It Right as homework: Play plays it, and playing it to its end answers it. */
function TaskRow({ task, childId, offline, onAnswer }: { task: MyTask; childId: string; offline: boolean; onAnswer: (undo: boolean) => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const homework = task.source_type === 'play_it_right'
  const { pending, topic, why } = useHomeworkTopic(childId, homework ? task.task_id : undefined)
  const done = answered(task), word = answerWord(task.answer_kind)
  const due = task.due_at && dueLabel(task.due_at, task.time_zone, Date.now(), 'taskBy')
  return <ToDoRow done={done} said={topic && why}
    picture={topic ? <TopicArt topic={topic} /> : <Mark icon={ClipboardList} done={done} />}
    name={topic ? <Link to={topicPath(topic.id)} className={LINK}>{topic.name}</Link>
      // TRAK-601: a training plan's Got it opens the plan to read first.
      : task.source_type === 'training_plan' && task.source_id ? <Link to={`/player/event/${task.source_id}`} state={{ from: '/player/home' }} className={LINK}>{task.title}</Link>
      : homework ? <HomeworkTitle title={task.title} /> : task.title}
    line={(due || task.outdated || task.updated) && <span className="flex flex-wrap items-center gap-2">
      {/* TRAK-903: due today is the one hint of priority, a yellow box with dark words. */}
      {due && (taskGroup(task) === 'today' ? <span className="rounded-md bg-attention px-1.5 py-0.5 font-medium text-on-attention">{due}</span> : due)}
      {/* TRAK-688: a training plan that changed after the Got it says Updated too, and its Got it stands. */}
      {(task.outdated || task.updated) && <StatusPill tone="watch" size="sm">{t('common:updated')}</StatusPill>}
    </span>}>
    {topic ? done ? <Done>{t('playItRight:done')}</Done>
      : <Button size="sm" aria-label={`${t('playItRight:playTopic')}: ${topic.name}`} onClick={() => navigate(lessonPath(topic.id))}>{t('playItRight:playTopic')}</Button>
      // Until it's known whether it's a topic, no button that would change under the finger. One button, so the keyboard
      // stays on it when Done turns into Undo.
      : !pending && <Button size="sm" variant={done ? 'ghost' : 'primary'} disabled={offline} onClick={() => onAnswer(done)}
        aria-label={`${done ? `${t('common:taskUndo')} ` : ''}${word}: ${task.title}`}>{done ? t('common:taskUndo') : word}</Button>}
  </ToDoRow>
}

/** Done, where there's no Undo: a tick, and the word for a screen reader. */
function Done({ children }: { children: string }) {
  return <><Check size={24} aria-hidden="true" className="text-success" /><span className="sr-only">{children}</span></>
}

/** A drill as homework: how often this week, and Done until the week's number is done. */
function DrillRow({ homework, today }: { homework: MyHomework; today: string }) {
  const { t } = useTranslation()
  const times = homework.per_week, count = doneThisWeek(homework, today), done = count >= times
  return <ToDoRow done={done} picture={<Mark icon={TrafficCone} done={done} />} line={t('common:homeworkWeekLine', { done: count, times })}
    name={<Link to={homeworkLink(homework)} className={LINK}>{homeworkName(homework)}</Link>}>
    {done ? <Done>{t('common:homeworkWeekDone')}</Done> : <HomeworkDone homework={homework} today={today} />}
  </ToDoRow>
}

/** TRAK-737: the newest match's Coach's Evaluation, while unopened, for a player who played and when the coach wrote
 *  one (the pop-up shows the same: the job, what was asked, the note). Opened in the match's pop-up (Matches' New). */
const unopenedEvaluation = (childId: string, latest: PlayerMatch | undefined) =>
  latest?.played && (latest.job?.trim() || latest.against_expectation || latest.note?.trim())
    && !wasOpened(childId, childId, 'review', latest.event_id, new Date(0).toISOString()) ? latest : null

/** What the coach sent that's waiting: his messages, the tasks not answered yet and the homework not done for this week
 *  (TRAK-827), the newest match's Coach's Evaluation while unopened (TRAK-737), a standalone assessment newer than the
 *  latest report until My card has shown it (TRAK-974) and that report while unopened. The questions on joining are
 *  Home's card (TRAK-1049). One answered here keeps its place, with its Undo, until the tasks change or Home opens again. */
export function FromCoach({ childId }: { childId: string }) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  const reports = useFamilyReports(childId, true)
  const assessment = useLatestAssessment(childId)
  const evaluation = unopenedEvaluation(childId, usePlayerMatches(childId).data?.[0])
  const tasks = useMyTasks()
  const messages = useMyAnnouncements(childId).data
  const answer = useAnswerTask()
  const online = useOnline()
  const now = Date.now()
  // TRAK-819: a Remind for the self-reflection is Home's card, not a second row here.
  const all = tasksToShow(tasks.data ?? [], now).filter(task => task.source_type !== 'reflection')
  const { running, today } = useRunningHomework()
  // The tasks and homework waiting when the list last changed; one answered or done since keeps its place.
  const ids = [...all.map(task => task.task_id), ...running.map(h => h.id)].sort().join(',')
  const kept = useRef<{ ids: string; waiting: Set<string> }>()
  if (kept.current?.ids !== ids) kept.current = { ids, waiting: new Set([...all.filter(task => !answered(task)).map(task => task.task_id),
    ...running.filter(h => doneThisWeek(h, today) < h.per_week).map(h => h.id)]) }
  const waiting = all.filter(task => kept.current!.waiting.has(task.task_id))
  const drills = running.filter(h => kept.current!.waiting.has(h.id))
  const notices = waiting.filter(task => task.source_type === 'announcement').sort((a, b) => b.sent_at.localeCompare(a.sent_at))
  // Tasks, then homework, each soonest due first, answered or not.
  const jobs = waiting.filter(task => task.source_type !== 'announcement')
    .sort((a, b) => Number(a.source_type === 'play_it_right') - Number(b.source_type === 'play_it_right') || dueMs(a) - dueMs(b) || 0)
  const latest = reports.data?.[0]
  const fresh = latest && !wasOpened(childId, childId, 'report', latest.evaluation_id, latest.sent_at) ? latest : null
  // TRAK-974: a standalone assessment newer than the latest report, until My card (or its own page) has shown it.
  const shown = newerThanReport(assessment.data, latest?.sent_at)
  const newAssessment = shown && reports.data && !wasOpened(childId, childId, 'evaluation', shown.id, shown.published_at) ? shown : null
  if (![notices, jobs, drills].some(list => list.length) && !evaluation && !newAssessment && !fresh) return null

  const send = (task: MyTask, undo: boolean) => answer.mutate({ taskId: task.task_id, undo }, { onError: () => toast(t('common:taskDidntSave')) })
  const names = [...new Set(notices.map(task => task.coach_name?.trim()).filter(Boolean))]
  const rows = [...jobs.map(task => ({ key: task.task_id, done: answered(task), node: <TaskRow task={task} childId={childId} offline={!online} onAnswer={undo => send(task, undo)} /> })),
    ...drills.map(h => ({ key: h.id, done: doneThisWeek(h, today) >= h.per_week, node: <DrillRow homework={h} today={today} /> }))]
  // TRAK-984: the first row still to do has Home's main button; the rows under it are pine.
  const next = rows.findIndex(row => !row.done)
  return <div data-from-coach="" className="arc grid grid-cols-[minmax(0,1fr)] gap-6">
    {notices.length > 0 && <section aria-labelledby="home-from-coach" className="grid gap-3">
      <SectionLabel id="home-from-coach">{names.length > 1 ? t('common:fromYourCoaches') : fromCoach(names[0])}</SectionLabel>
      {/* The task has the message's first words only; the message itself is the announcement. */}
      {notices.map(task => <Notice key={task.task_id} words={messages?.find(message => message.id === task.source_id)?.body ?? task.title}
        foot={listLine([names.length > 1 && fromCoach(task.coach_name), day(task.sent_at)])}>
        <Button variant="secondary" disabled={!online} aria-pressed={answered(task)} aria-label={`${answerWord(task.answer_kind)}: ${task.title}`} onClick={() => send(task, answered(task))}>
          {answered(task) && <Check size={18} strokeWidth={3} aria-hidden="true" />}{answerWord(task.answer_kind)}
        </Button>
      </Notice>)}
    </section>}
    {rows.length > 0 && <section aria-labelledby="home-to-do" className="grid gap-3">
      <ToDoLabel id="home-to-do" done={rows.filter(row => row.done).length} total={rows.length} />
      <ul className={TO_DO}>{rows.map((row, index) => <li key={row.key} className={index === next ? undefined : 'pine-buttons'}>{row.node}</li>)}</ul>
    </section>}
    {evaluation && <section aria-labelledby="home-evaluation" className="grid gap-3">
      <SectionLabel id="home-evaluation">{t('common:coachsEvaluation')}</SectionLabel>
      <PhotoCard heading={t('common:coachsEvaluation')} figure={`${evaluation.our_score}–${evaluation.their_score}`} words={matchTitle(evaluation)} to={`/player/matches/${encodeURIComponent(evaluation.event_id)}`} />
    </section>}
    {newAssessment && <PhotoCard figure={photoDay(newAssessment.published_at)} words={t('common:yourNewAssessment')} to="/player/card#assessment" />}
    {fresh && <PhotoCard figure={photoDay(fresh.report.report_day)} words={t('common:yourNewReport')} to={`/player/development/reports/${encodeURIComponent(fresh.evaluation_id)}`} />}
  </div>
}

/** TRAK-1020: whether homework from the coach waits in To do. Homework done on this visit keeps its row there, so this
 *  stays true for the visit too, and what sits under it doesn't move. */
export function useHomeworkWaiting() {
  const { running, today } = useRunningHomework()
  const tasks = useMyTasks().data ?? []
  const waiting = running.some(h => doneThisWeek(h, today) < h.per_week)
    || tasksToShow(tasks, Date.now()).some(task => task.source_type === 'play_it_right' && !answered(task))
  const [waited, setWaited] = useState(waiting)
  if (waiting && !waited) setWaited(true)
  return waiting || waited
}
