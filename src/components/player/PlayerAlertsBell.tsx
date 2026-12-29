import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useMyAnnouncements, type Announcement } from '@/lib/announcements'
import { AnswerButton } from '@/components/trak/AnswerButton'
import { answerWord, dueLabel, fromCoach, tasksToShow, useAnswerTask, useMyTasks, type MyTask } from '@/lib/tasks'
import { AlertsBell, type BellAlert } from '@/components/trak/AlertsBell'
import { LoadError } from '@/components/trak/LoadError'
import { assessmentAlertTitle, eventAlert } from '@/lib/parent-data'
import { changesSinceSeen, noteEventSnapshots, noteFirstSeen, readFirstSeen, type PlayerEvent } from '@/lib/player-events'
import { newsAlert, useFamilyNews, type NewsItem } from '@/lib/games/news'
import { reportAlert, useFamilyReports, type FamilyReport } from '@/lib/player-report'
import { format, parseISO } from 'date-fns'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { listLine } from '@/lib/list-line'
import { useMySeason } from '@/lib/my-season'
import { reflectionDay } from '@/lib/self-reflection'
import { JOINING, SELF_REFLECTION } from '@/components/player/SelfReflectionCard'
import { useSeenMarks } from '@/lib/seen-marks'
import { useFamilyFeature } from '@/components/trak/parked'
import { useAwardName, usePlayerAwards, type PlayerAward } from '@/lib/player-awards'

/* TRAK-163 (Imad, 12 Oct): players get the parent's bell for their squad's
   events: new, changed (with the new time) and cancelled, counted since the
   bell last closed on this device. The events are the ones Home already
   loaded, so the bell can't disagree with the screen under it. TRAK-171 adds
   the current assessment only after its saved message is confirmed published. */
export interface PublishedAssessmentAlert {
  id: string
  userId: string
  publishedAt: string
  /** TRAK-202: the coach who wrote it, for "New assessment from Coach <name>". */
  coachName?: string
  /** False for an evaluation published without a note. */
  hasMessage?: boolean
}

type BellProps = {
  userId: string
  events: PlayerEvent[]
  /** TRAK-436: his game plans shared or changed and the coach's reviews (useFamilyNews). */
  news?: NewsItem[]
  assessment?: PublishedAssessmentAlert | null
  assessmentLoadFailed?: boolean
  onRetry?: () => void
  /** TRAK-530: his latest sent report, in the new look in place of the assessment. */
  report?: FamilyReport
  /** TRAK-603: his squads' announcements, his My tasks (for their Got it), how to answer one (or, with undo, take it
   *  back), and Retry after a failed read. */
  announcements?: { list: Announcement[]; tasks: MyTask[]; gotIt: (taskId: string, undo?: boolean) => void; retry?: () => void }
  /** TRAK-707 (Player frame 13/14): in the player frame, an alert opens its place there (R6): an event or a training
   *  plan its pop-up in Events, a report its pop-up in Development, a task from "+" Home. A task's
   *  answer is AnswerButton, as in My tasks, so it waits while the device is offline (R7; Kostas, 3 Dec). */
  frame?: boolean
  /** TRAK-748 (Awards 5/5): his awards, in the frame where the academy's awards switch is on. Each opens My card's Awards. */
  awards?: PlayerAward[]
  /** TRAK-819: the report day Home asks the self-reflection for, if any; the coach's Remind for it opens it. */
  askDay?: string | null
}

/** Home's bell: reads his game plans and reviews itself, so their arrival re-renders the bell, not Home under it.
 *  TRAK-530: in the new look, his latest report in place of the assessment (no family screen opens one any more).
 *  TRAK-603: and his squads' announcements, with My tasks' read and answer, so the two never disagree. */
export function PlayerHomeBell({ look = false, ...props }: Omit<BellProps, 'news' | 'report' | 'announcements' | 'awards' | 'askDay'> & { look?: boolean }) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  const news = useFamilyNews(props.userId, true).all
  // TRAK-748: his awards, in the frame only, where the academy's awards switch is on (My card reads the same list).
  const awardsOn = useFamilyFeature('awards')
  const awards = usePlayerAwards(props.frame && awardsOn ? props.userId : undefined).data
  const reports = useFamilyReports(look ? props.userId : undefined, true)
  const askDay = reflectionDay(useMySeason(undefined, !!props.frame).data)
  const read = useMyAnnouncements(props.userId)
  const tasks = useMyTasks().data
  const answer = useAnswerTask()
  const announcements = {
    list: read.data ?? [], tasks: tasks ?? [],
    gotIt: (taskId: string, undo = false) => answer.mutate({ taskId, undo }, { onError: () => toast(t('common:taskDidntSave')) }),
    retry: read.isError ? () => void read.refetch() : undefined,
  }
  return look ? <PlayerAlertsBell {...props} assessment={null} assessmentLoadFailed={false} news={news} report={reports.data?.[0]} announcements={announcements} awards={awards} askDay={askDay} />
    : <PlayerAlertsBell {...props} news={news} announcements={announcements} awards={awards} askDay={askDay} />
}

export function PlayerAlertsBell({ userId, events, news = [], assessment, assessmentLoadFailed, onRetry, report, announcements, frame = false, awards, askDay }: BellProps) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  const awardName = useAwardName()
  const navigate = useNavigate()
  const eventAt = (id: string) => frame ? `/player/events/${encodeURIComponent(id)}` : `/player/event/${id}`
  // TRAK-707: in the frame, a task's answer is AnswerButton, Got it and Undo, which waits while the device is offline.
  const answerOf = (task: MyTask) => <AnswerButton label={answerWord(task.answer_kind)} name={task.title} answered={task.answered}
    outdated={task.outdated} undoUntil={task.due_at}
    onAnswer={() => announcements!.gotIt(task.task_id)} onUndo={() => announcements!.gotIt(task.task_id, true)} />
  // Live run, 19 Oct (Tarek): the event page's Back returns where the bell was opened (Home).
  const { pathname } = useLocation()
  const firstSeenKey = `trak:player-alerts-events:${userId}`
  // TRAK-134: the version shown too, so a later change can say what moved.
  useEffect(() => { noteFirstSeen(firstSeenKey, events); noteEventSnapshots(userId, events) }, [firstSeenKey, userId, events])
  // Read before this render's events are recorded as first seen.
  const firstSeen = readFirstSeen(firstSeenKey)
  const alerts: BellAlert[] = events.map(event => {
    // Fix 6: a changed event says what moved ("Time: 18:00 → 19:00").
    const alert = eventAlert(event, firstSeen, changesSinceSeen(userId, event))
    return { ...alert, tone: alert.cancelled ? 'warning' : undefined,
      action: { label: t('family:alOpenEvent'), onSelect: () => navigate(eventAt(alert.targetId), { state: { from: pathname } }) } }
  })
  if (!assessmentLoadFailed && assessment?.userId === userId) alerts.push({
    id: `assessment-${assessment.id}`, title: assessmentAlertTitle(assessment.coachName),
    // TRAK-226: the title already says who and what; this line says what's in it.
    description: assessment.hasMessage === false ? t('family:alRatings') : t('family:alRatingsMessage'), date: assessment.publishedAt,
    action: { label: t('family:alOpenAssessment'), onSelect: () => navigate(`/player/feedback/${assessment.id}`) },
  })
  if (report) {
    const { path, month, ...alert } = reportAlert(report, userId, userId, 'player')
    const at = frame ? `/player/development/reports/${encodeURIComponent(report.evaluation_id)}` : path
    alerts.push({ ...alert, description: t('coachSquad:sentReportName', { month }), action: { label: t('common:openReport'), onSelect: () => navigate(at) } })
  }
  // TRAK-819: the coach's Remind for the self-reflection, with its report day, opens it. TRAK-833: one for the answers
  // on joining names the squad row; it opens those.
  const reflectionTasks = frame ? announcements?.tasks.filter(task => task.source_type === 'reflection') ?? [] : []
  const ask = reflectionTasks.find(task => !task.source_id)
  const joining = reflectionTasks.find(task => task.source_id)
  if (joining) alerts.push({ id: `reflection-${joining.task_id}`, title: fromCoach(joining.coach_name), readOnClose: true, date: joining.sent_at,
    description: listLine([t('reflection:aboutYourGame'), t('reflection:threeQuestions')]),
    action: { label: t('reflection:start'), onSelect: () => navigate(JOINING) } })
  if (ask && askDay) alerts.push({ id: `reflection-${ask.task_id}`, title: fromCoach(ask.coach_name), readOnClose: true, date: ask.sent_at,
    description: listLine([t('reflection:yourReflection'), t('reflection:reportDay', { date: format(parseISO(askDay), 'EEE d MMM', { locale: dateLocale() }) })]),
    action: { label: t('reflection:open'), onSelect: () => navigate(SELF_REFLECTION) } })
  for (const item of news) {
    const { path, action, bellLabel, ...alert } = newsAlert(item, 'player', '')
    // In the frame, a game plan is on its event's pop-up and an evaluation on its match's pop-up in Matches (TRAK-702).
    const at = !frame ? path : item.kind === 'review' ? `/player/matches/${encodeURIComponent(item.eventId)}` : eventAt(item.eventId)
    alerts.push({ ...alert, tone: 'success', action: { label: bellLabel ?? action, name: bellLabel && action, onSelect: () => navigate(at, { state: { from: pathname } }) } })
  }
  // TRAK-603: the squad's announcements. Got it, where the coach asked for it, is the player's My tasks task, so it is
  // one answer in both places. They count as read once the bell has been opened and closed; that never answers.
  // TRAK-677: in the language showing.
  for (const item of announcements?.list ?? []) {
    const task = announcements!.tasks.find(t => t.source_type === 'announcement' && t.source_id === item.id)
    const asks = !!task && (!task.answered || task.outdated)
    alerts.push({
      id: `announcement-${item.id}`, title: fromCoach(item.coach_name), description: item.body, date: item.published_at, readOnClose: true,
      details: (task && (frame || !asks)) || item.link ? <span className="flex flex-wrap items-center gap-3 text-caption">
        {task && frame && answerOf(task)}
        {/* TRAK-678 (Kostas, 1 Dec): answered, it says so in words with no tick, so it doesn't read as the Mark read
            under it; the ask is this alert's own action below. Kostas, 1 Dec: smaller, the bell's own detail size. */}
        {task && !frame && !asks && <span className="text-note text-ink-3">{t('common:taskYouSaid', { answer: answerWord('got_it') })}</span>}
        {item.link && <a href={item.link} target="_blank" rel="noopener noreferrer" className="font-medium text-brand underline underline-offset-4">{t('common:openLink')}</a>}
      </span> : undefined,
      // TRAK-676: named after its task, as on My tasks, so a screen reader says what the Got it answers.
      action: task && asks && !frame ? { label: answerWord('got_it'), name: `${answerWord('got_it')}: ${task.title}`, onSelect: () => announcements!.gotIt(task.task_id) } : undefined,
    })
  }
  // TRAK-685 (fix 5 of the coach → player review): a task the coach sent from "+", and a training plan's Got it, ring the
  // bell too, where a player looks for what's new. One answer in both places, as announcements. A task answers here;
  // a plan opens to be read first. Read once the bell has been opened and closed; that never answers.
  for (const task of tasksToShow(announcements?.tasks ?? [], Date.now())) {
    if (task.source_type !== 'manual' && task.source_type !== 'training_plan') continue
    const asks = !task.answered || task.outdated
    const answer = answerWord(task.answer_kind)
    const plan = task.source_type === 'training_plan' && task.source_id
    alerts.push({
      id: `task-${task.task_id}`, title: fromCoach(task.coach_name), readOnClose: true, date: task.sent_at,
      description: listLine([task.title, task.due_at && dueLabel(task.due_at, task.time_zone)]),
      details: plan ? undefined : frame ? answerOf(task) : !asks ? <span className="text-note text-ink-3">{t('common:taskYouSaid', { answer })}</span> : undefined,
      // In the frame, a task from "+" names no event, so it opens Home, where My tasks is.
      action: plan ? { label: t('common:openPlan'), onSelect: () => navigate(eventAt(plan), { state: { from: pathname } }) }
        : frame ? { label: t('common:myTasks'), onSelect: () => navigate('/player/home') }
        : asks ? { label: answer, name: `${answer}: ${task.title}`, onSelect: () => announcements!.gotIt(task.task_id) } : undefined,
    })
  }
  // TRAK-748: "New award: Player of the match", then who gave it and its match or why; it opens the badge page at its Awards.
  // The award leads (the 4 Dec picture): a bell title is one line, and "Coach … named you …" lost the award on a phone.
  for (const award of frame ? awards ?? [] : []) alerts.push({
    id: `award-${award.id}`, date: award.at, title: t('common:newAward', { award: awardName(award.type) }),
    description: [fromCoach(award.coach), award.match ?? award.why].filter(Boolean).join(': '),
    action: { label: t('common:openAwards'), onSelect: () => navigate('/player/card/badges#awards', { state: { awardId: award.id } }) },
  })
  alerts.sort((a, b) => (Date.parse(b.date ?? '') || 0) - (Date.parse(a.date ?? '') || 0))

  const failed = [
    assessmentLoadFailed && onRetry && <LoadError key="assessment" what={t('family:alAssessmentWhat')} onRetry={onRetry} />,
    announcements?.retry && <LoadError key="announcements" what={t('common:theAnnouncements')} onRetry={announcements.retry} />,
  ].filter(Boolean)
  return (
    <AlertsBell storageKey={`trak:player-alerts-seen:${userId}`} notice={failed.length ? <>{failed}</> : undefined} alerts={alerts} />
  )
}
