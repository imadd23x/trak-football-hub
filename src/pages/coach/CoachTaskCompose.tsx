import { useState } from 'react'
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
import { TaskCard } from '@/components/trak/TaskCard'
import type { MyTask } from '@/lib/tasks'

/* Coach–player P18 (Makis's PR list of 23 Nov): from "+", the coach sends a task by hand to the whole squad or one
   player on it, asking for Got it, Done or Ready for review by a day. create_task (TRAK-578) checks the rest and turns
   the day into the academy's midnight; the player sees it in My tasks (TRAK-579). A player waiting for consent isn't
   offered, since the database would refuse them. Nothing here or anywhere counts who answered.
   TRAK-669 (rename 2/6): the contract's name and place, src/pages/coach/CoachTaskCompose.tsx (was components/coach/
   SendTask.tsx). It has no route of its own: it is "+" › Send a task's face in QuickAdd (on a laptop since TRAK-793).
   Makis's P18 (Kostas, 1 Dec): once there are words, the task is previewed as the player will see it in My tasks, from
   the same TaskCard, in a box like theirs. Nothing in it can be pressed.
   TRAK-793 (Kostas, 10 Dec): also the New task card on Tasks (CoachSentTasks.tsx), as AnnouncementForm is on
   Announcements; there it stays after Send, so Send empties it. */

/** The task as the player's My tasks will show it: due by the end of the day picked, on this phone's clock. */
function previewOf(title: string, kind: string, day: string, coachName: string | null): MyTask {
  const after = day ? new Date(`${day}T00:00:00`) : null
  after?.setDate(after.getDate() + 1)
  return { task_id: 'preview', title, source_type: 'manual', source_id: null, answer_kind: kind, due_at: after?.toISOString() ?? null,
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone, answered: false, outdated: false, updated: false, coach_name: coachName,
    sent_at: new Date().toISOString() }
}

const SQUAD = 'squad'
/** TRAK-879 (Imad, 17 Dec): Squad and They answer fill the row in equal parts, as the line-up's switches do. On a phone
 *  "Ready for review" is wider than a third of the row, so it goes on two lines rather than being cut. */
const FILL = '[&>div]:w-full [&_button]:flex-1 [&_button]:px-2 [&_button]:whitespace-normal [&_button]:leading-tight'
const field = 'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-[16px] text-ink placeholder-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-primary'

export function CoachTaskCompose({ className, onSent }: { className?: string; onSent: () => void }) {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const roster = useSquadRoster({ everySquad: true })
  const picked = useCoachSquad(user?.id).squad
  const [squadPick, setSquadPick] = useState<string>()
  const squad = squadPick ?? picked ?? roster.squads[0] ?? ''
  const [to, setTo] = useState(SQUAD)
  const [kind, setKind] = useState('got_it')
  const [what, setWhat] = useState('')
  const [day, setDay] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const players = roster.players.filter(p => p.status === 'active' && p.age_group?.trim() === squad && !roster.consentPending.has(p.id))
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setError(null) }

  const send = async () => {
    if (!what.trim()) { setError(t('coachTasks:needWhat')); return }
    if (!day) { setError(t('coachTasks:needDay')); return }
    setSending(true)
    const { error: failed } = await supabase.rpc('create_task', {
      p_squad: squad, p_squad_player_id: to === SQUAD ? null : to, p_answer_kind: kind, p_title: what.trim(), p_due_on: day,
    })
    setSending(false)
    if (failed) { setError(t('coachTasks:couldntSend')); return }
    toast.success(t('coachTasks:sentTo', { who: to === SQUAD ? squad : players.find(p => p.id === to)?.player_name ?? '' }))
    setTo(SQUAD); setKind('got_it'); setWhat(''); setDay('')
    onSent()
  }

  return (
    <div className={className}>
      {roster.squads.length >= 2 && <div className="arc-trak-field grid gap-1.5">
        <span aria-hidden="true">{t('nav:squad')}</span>
        <SegmentedControl label={t('nav:squad')} className={FILL} value={squad} onValueChange={change(v => { setSquadPick(v); setTo(SQUAD) })}
          options={roster.squads.map(s => ({ value: s, label: s }))} />
      </div>}
      {/* The small field label as the other fields have it; Select's own label stays for screen readers. */}
      <div className="arc-trak-field grid gap-1.5 [&>div>label]:sr-only">
        <span aria-hidden="true">{t('coachTasks:to')}</span>
        <Select label={t('coachTasks:to')} value={to} onValueChange={change(setTo)}
          options={[{ value: SQUAD, label: t('coachTasks:wholeSquad') }, ...players.map(p => ({ value: p.id, label: p.player_name }))]} />
      </div>
      <div className="arc-trak-field grid gap-1.5">
        <span aria-hidden="true">{t('coachTasks:answer')}</span>
        <SegmentedControl label={t('coachTasks:answer')} className={FILL} value={kind} onValueChange={change(setKind)} options={[
          { value: 'got_it', label: t('coachTasks:gotIt') }, { value: 'done', label: t('coachTasks:done') },
          { value: 'ready_for_review', label: t('coachTasks:readyForReview') }]} />
      </div>
      <input aria-label={t('coachTasks:what')} value={what} maxLength={80} onChange={e => change(setWhat)(e.target.value)}
        placeholder={t('coachTasks:whatExample')} className={field} />
      <DatePicker label={t('coachTasks:due')} className="arc-trak-field" value={(day && dayAsDate(day)) || undefined} minDate={dayAsDate(localTodayISO())}
        onChange={d => change(setDay)(d ? dateAsDay(d) : '')} placeholder={t('coachSchedule:pickDate')}
        format={{ weekday: 'short', day: 'numeric', month: 'short' }} locale={currentLanguage() === 'en' ? 'en-GB' : currentLanguage()} reel={reelWords()} />
      {what.trim() && <div className="arc-trak-field grid gap-1.5">
        <span>{t('coachTasks:preview')}</span>
        {/* As the player's My tasks box; inert, so its button is only a picture of theirs. */}
        <div ref={el => el?.setAttribute('inert', '')} data-testid="task-preview" className="overflow-hidden"
          style={{ border: '1px solid var(--border, rgb(var(--t-line)))', borderRadius: 'var(--radius-surface, 1rem)', background: 'var(--surface, rgb(var(--t-surface)))' }}>
          <TaskCard task={previewOf(what.trim(), kind, day, profile?.full_name ?? null)} offline={false} onAnswer={() => {}} line={false} />
        </div>
      </div>}
      {error && <p role="alert" className="text-[12px] text-danger">{error}</p>}
      <Button size="md" className="w-full" loading={sending} onClick={() => void send()}>{t('coachTasks:send')}</Button>
    </div>
  )
}
