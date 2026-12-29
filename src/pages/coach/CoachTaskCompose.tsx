import { useState } from 'react'
import { BookOpen } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/arc/button/button'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Select } from '@/components/arc/select/select'
import { DatePicker } from '@/components/arc/date-picker/date-picker'
import { reelWords } from '@/lib/date-reel-words'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { useCoachSquad } from '@/lib/coach-squad'
import { localTodayISO } from '@/lib/event-time'
import { dateAsDay, dayAsDate } from '@/lib/coach-events'
import { currentLanguage, useTranslation } from '@/lib/i18n'
import { TaskCard, TopicHomeworkRow } from '@/components/trak/TaskCard'
import type { MyTask } from '@/lib/tasks'
import { refusalText } from '@/lib/refusal-words'
import { RadioGroup } from '@/components/arc/radio-group/radio-group'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { TextButton } from '@/components/trak/standard'
import { useTopicIdeas } from '@/components/coach/useTopicIdeas'
import { AllTopicsSheet, TopicReader } from '@/components/coach/TopicSheets'
import { AREA_WORD } from '@/lib/rating-areas'
import { AREA_BAND, topicById, type Topic } from '@/lib/library/curriculum'

/* Coach–player P18 (Makis's PR list of 23 Nov): from "+", the coach sends a task by hand to the whole squad or one
   player on it, asking for Got it, Done or Ready for review by a day. create_task (TRAK-578) checks the rest and turns
   the day into the academy's midnight; the player sees it in My tasks (TRAK-579). A player waiting for consent isn't
   offered, since the database would refuse them. Nothing here or anywhere counts who answered.
   TRAK-669 (rename 2/6): the contract's name and place, src/pages/coach/CoachTaskCompose.tsx (was components/coach/
   SendTask.tsx). It has no route of its own: it is "+" › Send a task's face in QuickAdd (on a laptop since TRAK-793).
   Makis's P18 (Kostas, 1 Dec): once there are words, the task is previewed as the player will see it in My tasks, from
   the same TaskCard, in a box like theirs. Nothing in it can be pressed.
   TRAK-793 (Kostas, 10 Dec): also the New task card on Tasks (CoachSentTasks.tsx), as AnnouncementForm is on
   Announcements; there it stays after Send, so Send empties it.
   TRAK-893 (B1, mockup 18 Dec): it also sends Play It Right homework, one part of the code to the squad or one
   player (Off the field to the squad only), sent with the next five make-the-call moments of that part (4b). The
   database refuses a third homework in a week and says so. The Squad average card opens it on Play It Right (`start`).
   TRAK-1003 (Play It Right, new look 11/15): Play It Right sends one of the new topics, where it sent a part: the
   squad's week, or the three that fit the player's objective (useTopicIdeas), with a line on why it helps that the
   coach can change. One whose day hasn't passed can't go out again. All topics offers every other topic they can be
   sent, and the coach can read the chosen one whole first (TopicSheets.tsx). Its preview is the player's homework row.
   TRAK-1064 (Kostas, 29 Dec): it is a task unless the coach says otherwise. The What row is gone; Send homework, at the
   right of What to do, puts the topics where the words and They answer were, and Write a task, in the same place, goes
   back to the words as they were left. */

/** The task as the player's My tasks will show it: due by the end of the day picked, on this phone's clock. */
function previewOf(title: string, kind: string, day: string, coachName: string | null, source = 'manual'): MyTask {
  const after = day ? new Date(`${day}T00:00:00`) : null
  after?.setDate(after.getDate() + 1)
  return { task_id: 'preview', title, source_type: source, source_id: null, answer_kind: kind, due_at: after?.toISOString() ?? null,
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone, answered: false, outdated: false, updated: false, coach_name: coachName,
    sent_at: new Date().toISOString() }
}

const SQUAD = 'squad'
const TASK = 'task'
const PIR = 'play_it_right'
/** TRAK-879 (Imad, 17 Dec): Squad and They answer fill the row in equal parts, as the line-up's switches do. On a phone
 *  "Ready for review" is wider than a third of the row, so it goes on two lines rather than being cut. */
const FILL = '[&>div]:w-full [&_button]:flex-1 [&_button]:px-2 [&_button]:whitespace-normal [&_button]:leading-tight'
const field = 'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-body text-ink placeholder-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-primary'
const WHY_MAX = 90

/** One topic as homework: every round of it, and the line on why it helps when there is one. */
const sendTopic = (squad: string, player: string | null, topic: Topic, why: string, day: string) => supabase.rpc('send_play_it_right_topic', {
  p_squad: squad, p_squad_player_id: player, p_topic: topic.id, p_topic_name: topic.english ?? topic.name, p_due_on: day,
  p_round_ids: topic.rounds.map(round => round.id), ...(why ? { p_why_line: why } : {}),
})

export function CoachTaskCompose({ className, onSent, start }: { className?: string; onSent: () => void; start?: { squad: string } }) {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const roster = useSquadRoster({ everySquad: true })
  const coachSquad = useCoachSquad(user?.id)
  const picked = coachSquad.squad
  // TRAK-884: the coach's squads are known before the roster is, so Squad is in its place from the start.
  const squads = roster.squads.length ? roster.squads : coachSquad.squads
  const [squadPick, setSquadPick] = useState<string | undefined>(start?.squad)
  const squad = squadPick ?? picked ?? squads[0] ?? ''
  const [to, setTo] = useState(SQUAD)
  const [sort, setSort] = useState(start ? PIR : TASK)
  const homework = sort === PIR
  // The coach's own choice and words; until they make one, the first topic not sent yet and its line.
  const [topicPick, setTopicPick] = useState<string>()
  const [whyEdit, setWhyEdit] = useState<string>()
  const [kind, setKind] = useState('got_it')
  const [what, setWhat] = useState('')
  const [day, setDay] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sheet, setSheet] = useState<'all' | 'read'>()

  const players = roster.players.filter(p => p.status === 'active' && p.age_group?.trim() === squad && !roster.consentPending.has(p.id))
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setError(null) }
  /** Someone else to send to: the suggestions are theirs, so the choice and the line start again. */
  const toWhom = (value: string) => { setTo(value); setTopicPick(undefined); setWhyEdit(undefined); setError(null) }
  const topics = useTopicIdeas(user?.id, squad, players, players.find(p => p.id === to) ?? null, homework)
  // One from All topics that isn't suggested joins the suggestions, with its own idea as the line.
  const extra = topics.curriculum && !topics.ideas.some(idea => idea.topic.id === topicPick) ? topicById(topics.curriculum, topicPick) : undefined
  const ideas = extra ? [...topics.ideas, { topic: extra, why: extra.idea }] : topics.ideas
  const chosen = ideas.find(idea => idea.topic.id === topicPick && !topics.sent(idea.topic.id)) ?? ideas.find(idea => !topics.sent(idea.topic.id))
  const why = whyEdit ?? chosen?.why ?? ''
  const area = (topic: Topic) => t(AREA_WORD[AREA_BAND[topic.area]])
  const pickTopic = (id: string) => { setTopicPick(id); setWhyEdit(undefined); setError(null) }

  const send = async () => {
    if (!homework && !what.trim()) { setError(t('coachTasks:needWhat')); return }
    if (homework && !chosen) { setError(t('coachTasks:needTopic')); return }
    if (!day) { setError(t('coachTasks:needDay')); return }
    setSending(true)
    const player = to === SQUAD ? null : to
    const { error: failed } = homework ? await sendTopic(squad, player, chosen!.topic, why.trim(), day) : await supabase.rpc('create_task', {
      p_squad: squad, p_squad_player_id: player, p_answer_kind: kind, p_title: what.trim(), p_due_on: day,
    })
    setSending(false)
    // A homework the database refuses (a third that week) says why; anything else, try again.
    if (failed) { setError(homework && failed.code === '42501' ? refusalText(failed.message) : t('coachTasks:couldntSend')); return }
    toast.success(t('coachTasks:sentTo', { who: to === SQUAD ? squad : players.find(p => p.id === to)?.player_name ?? '' }))
    toWhom(SQUAD); setDay('')
    // A task half written before Send homework is still there.
    if (homework) topics.sentNow()
    else { setKind('got_it'); setWhat('') }
    onSent()
  }

  return (
    <div className={className}>
      {squads.length >= 2 && <div className="arc-trak-field grid gap-1.5">
        <span aria-hidden="true">{t('nav:squad')}</span>
        <SegmentedControl label={t('nav:squad')} className={FILL} value={squad} onValueChange={v => { setSquadPick(v); toWhom(SQUAD) }}
          options={squads.map(s => ({ value: s, label: s }))} />
      </div>}
      {/* The small field label as the other fields have it; Select's own label stays for screen readers. */}
      <div className="arc-trak-field grid gap-1.5 [&>div>label]:sr-only">
        <span aria-hidden="true">{t('coachTasks:to')}</span>
        <Select label={t('coachTasks:to')} value={to} onValueChange={toWhom}
          options={[{ value: SQUAD, label: t('coachTasks:wholeSquad') }, ...players.map(p => ({ value: p.id, label: p.player_name }))]} />
      </div>
      <div className="arc-trak-field grid gap-1.5">
        {/* One row for both, so the button stays under the finger and keeps the keyboard's place when it changes. */}
        <div className="flex items-start justify-between gap-3">
          <span aria-hidden="true">{homework ? topics.label || t('coachTasks:thisWeeksTopics') : t('coachTasks:what')}</span>
          <TextButton onClick={() => change(setSort)(homework ? TASK : PIR)}
            className="-my-3 inline-flex min-h-11 flex-none items-center gap-1.5 whitespace-nowrap text-caption underline decoration-line-strong">
            {homework ? t('coachTasks:writeTask') : <><BookOpen size={16} aria-hidden="true" />{t('coachTasks:sendHomework')}</>}
          </TextButton>
        </div>
        {!homework ? <input aria-label={t('coachTasks:what')} value={what} maxLength={80} onChange={e => change(setWhat)(e.target.value)}
          placeholder={t('coachTasks:whatExample')} className={field} />
        : topics.failed ? <LoadError what={t('coachTasks:theTopics')} onRetry={topics.retry} retrying={topics.retrying} />
        : !topics.ready ? <LoadingSkeleton label={t('common:loading')} lines={1} rows={3} />
        : <>
          {/* One still open for them stays in its place, switched off, and says so. */}
          <RadioGroup label={topics.label} hideLabel value={chosen?.topic.id ?? ''} onValueChange={pickTopic}
            options={ideas.map(({ topic }) => topics.sent(topic.id)
              ? { value: topic.id, label: topic.name, description: t('coachTasks:areaSent', { area: area(topic) }), disabled: true }
              : { value: topic.id, label: topic.name, description: area(topic) })} />
          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="secondary" onClick={() => setSheet('all')}>{t('playItRight:allTopics')}</Button>
            {chosen && <Button size="sm" variant="ghost" onClick={() => setSheet('read')}>{t('coachTasks:readTopic')}</Button>}
          </div>
        </>}
      </div>
      {!homework && <div className="arc-trak-field grid gap-1.5">
        <span aria-hidden="true">{t('coachTasks:answer')}</span>
        <SegmentedControl label={t('coachTasks:answer')} className={FILL} value={kind} onValueChange={change(setKind)} options={[
          { value: 'got_it', label: t('coachTasks:gotIt') }, { value: 'done', label: t('coachTasks:done') },
          { value: 'ready_for_review', label: t('coachTasks:readyForReview') }]} />
      </div>}
      {homework && !topics.failed && topics.ready && <>
        <AllTopicsSheet open={sheet === 'all'} onOpenChange={open => setSheet(open ? 'all' : undefined)} curriculum={topics.curriculum!} reader={topics.reader!}
          onePlayer={to !== SQUAD} sent={topics.sent} chosen={chosen?.topic} onPick={topic => pickTopic(topic.id)} />
        {chosen && <TopicReader topic={chosen.topic} open={sheet === 'read'} onOpenChange={open => setSheet(open ? 'read' : undefined)} />}
        <div className="arc-trak-field grid gap-1.5">
          <span aria-hidden="true">{t('coachTasks:whyItHelps')}</span>
          <input aria-label={t('coachTasks:whyItHelps')} value={why} maxLength={WHY_MAX} onChange={e => change(setWhyEdit)(e.target.value)} className={field} />
        </div>
      </>}
      <DatePicker label={t('coachTasks:due')} className="arc-trak-field" value={(day && dayAsDate(day)) || undefined} minDate={dayAsDate(localTodayISO())}
        onChange={d => change(setDay)(d ? dateAsDay(d) : '')} placeholder={t('coachSchedule:pickDate')}
        format={{ weekday: 'short', day: 'numeric', month: 'short' }} locale={currentLanguage() === 'en' ? 'en-GB' : currentLanguage()} reel={reelWords()} />
      {(homework ? chosen : what.trim()) && <div className="arc-trak-field grid gap-1.5">
        <span>{t('coachTasks:preview')}</span>
        {/* As the player's My tasks box; inert, so its button is only a picture of theirs. */}
        <div ref={el => el?.setAttribute('inert', '')} data-testid="task-preview" className="overflow-hidden"
          style={{ border: '1px solid var(--border, rgb(var(--t-line)))', borderRadius: 'var(--radius-surface, 1rem)', background: 'var(--surface, rgb(var(--t-surface)))' }}>
          {homework
            ? <TopicHomeworkRow task={previewOf(`Play It Right: ${chosen!.topic.name}`, 'done', day, profile?.full_name ?? null, PIR)} topic={chosen!.topic}
              why={why.trim() || null} line={false} />
            : <TaskCard task={previewOf(what.trim(), kind, day, profile?.full_name ?? null)} offline={false} onAnswer={() => {}} line={false} />}
        </div>
      </div>}
      {error && <p role="alert" className="text-note text-danger">{error}</p>}
      <Button size="md" className="w-full" loading={sending} onClick={() => void send()}>{t('coachTasks:send')}</Button>
    </div>
  )
}
