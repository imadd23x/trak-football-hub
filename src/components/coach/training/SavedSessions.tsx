import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useTranslation } from '@/lib/i18n'
import { useAuth } from '@/contexts/AuthContext'
import { PRACTICE_KIND_COLOURS } from '@/lib/fixed-colours'
import { kindOfPart } from '@/lib/training/build'
import { shownPlanDrill, totalMinutes } from '@/lib/training/parts'
import { TRAINING_WORD } from '@/lib/training/words'
import { shown as shownWord } from '@/lib/squad/trait-words'
import { refusalText } from '@/lib/refusal-words'
import { shownTitle } from '@/lib/event-title'
import { squadName } from '@/lib/coach-week'
import { gameWhen } from '@/components/coach/games/useGames'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { LoadError } from '@/components/trak'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { useComingUp } from './library/AddToTraining'
import { putPlanBack, putSessionBack, useDeleteSession, useSavedSessions, useUseSession, type SavedSession } from './useTraining'
import { weekday } from './SessionBuilder'

/* TRAK-930 (Coach reimagined Drills 2/3, 19 Dec mockup): the coach's saved sessions on the Drills tab, like saved
   workouts. Each card: its name with a pencil (build it again) and a bin (Undo brings it back), a strip of its parts in
   the kinds' colours as long as their minutes, each drill, the total, and Use. Use puts it on a training coming up. A
   training that has a plan or a draft says so first, and nothing is replaced until "Replace <day>'s plan". Undo puts a
   saved plan back; a training with none gets no Undo (a plan can't be removed). Hidden while the coach has none. */

export function SavedSessions({ onEdit, onUsed, onUndone }: {
  onEdit: (session: SavedSession) => void
  /** After Use: the training it went on. */
  onUsed: (eventId: string) => void
  /** After Use's Undo: the training put back. */
  onUndone: (eventId: string) => void
}) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const client = useQueryClient()
  const sessions = useSavedSessions()
  const remove = useDeleteSession()
  const [using, setUsing] = useState<SavedSession | null>(null)
  const list = sessions.data ?? []
  if (!sessions.error && !list.length) return null

  const bin = (session: SavedSession) => remove.mutateAsync(session).then(
    () => toast(t('coachTraining:sessionDeleted', { name: session.name }), { action: { label: t('coachTraining:undo'),
      onClick: () => void putSessionBack(client, user?.id, session).catch(() => toast.error(t('coachTraining:planSaveFailed'))) } }),
    () => toast.error(t('coachTraining:sessionDeleteFailed')))

  return <section aria-labelledby="saved-sessions" className="grid gap-4">
    <h2 id="saved-sessions" className="flex items-baseline gap-2 text-[21px] font-semibold text-ink">
      {t('coachTraining:savedSessions')}<span className="font-kit text-[23px] text-ink-3">{list.length}</span></h2>
    {sessions.error ? <LoadError what={t('coachTraining:savedSessions')} onRetry={() => void sessions.refetch()} retrying={sessions.isFetching} />
      : <ul className="grid gap-4 tablet:grid-cols-2 laptop:grid-cols-3">
        {list.map(session => <li key={session.id}><SessionCard session={session} onEdit={() => onEdit(session)} onDelete={() => void bin(session)} onUse={() => setUsing(session)} /></li>)}
      </ul>}
    <UseSheet session={using} onClose={() => setUsing(null)} onUsed={onUsed} onUndone={onUndone} />
  </section>
}

function SessionCard({ session, onEdit, onDelete, onUse }: { session: SavedSession; onEdit: () => void; onDelete: () => void; onUse: () => void }) {
  const { t } = useTranslation()
  // A part outside the four (none from the builder) is grey.
  const dot = (part: SavedSession['parts'][number]) => { const kind = kindOfPart(part); return kind ? { style: { background: PRACTICE_KIND_COLOURS[kind] } } : { className: 'bg-ink-3' } }
  const parts = session.parts.filter(p => p.drill)
  return <article aria-labelledby={`session-${session.id}`} className="flex h-full flex-col gap-4 rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <div className="-my-2 -mr-2 flex items-center gap-1">
      <h3 id={`session-${session.id}`} className="mr-auto min-w-0 break-words text-lg font-semibold text-ink">{session.name}</h3>
      <button type="button" onClick={onEdit} aria-label={t('coachTraining:editSession', { name: session.name })} className={ICON}><Pencil aria-hidden size={17} /></button>
      <button type="button" onClick={onDelete} aria-label={t('coachTraining:deleteSession', { name: session.name })} className={ICON}><Trash2 aria-hidden size={17} /></button>
    </div>
    <span aria-hidden className="flex h-1.5 gap-1">
      {parts.map(p => { const { style, className = '' } = dot(p) as { style?: { background: string }; className?: string }
        return <i key={p.key} className={`rounded-full ${className}`} style={{ flexGrow: p.minutes, ...style }} /> })}
    </span>
    <ul className="grid gap-1.5 text-[15px]">
      {parts.map(p => <li key={p.key} className="flex items-baseline gap-2">
        <span aria-hidden className={`h-2 w-2 flex-none self-center rounded-full ${dot(p).className ?? ''}`} style={dot(p).style} />
        <span className="min-w-0 flex-1 text-ink">{shownPlanDrill(p.drill!).name}</span>
        <span className="flex-none tabular-nums text-ink-3">{t('coachHome:minutes', { count: p.minutes })}</span>
      </li>)}
    </ul>
    <div className="mt-auto flex items-center justify-between gap-3">
      <span className="flex items-baseline gap-1.5 text-ink-3"><span className="font-kit text-[30px] leading-none text-ink">{totalMinutes(parts)}</span>{t('coachTraining:minWord')}</span>
      <Button size="sm" variant="secondary" onClick={onUse} aria-label={t('coachTraining:useNamed', { name: session.name })}>{t('coachTraining:useSession')}</Button>
    </div>
  </article>
}

const ICON = 'grid h-10 w-10 flex-none place-items-center rounded-full text-ink-2 hover:bg-raised hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** Use "<name>": for which training coming up (of the squad picked at the top, or all). */
function UseSheet({ session, onClose, onUsed, onUndone }: { session: SavedSession | null; onClose: () => void; onUsed: (eventId: string) => void; onUndone: (eventId: string) => void }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const client = useQueryClient()
  const coming = useComingUp(() => false)
  const use = useUseSession()
  const [picked, setPicked] = useState<string | null>(null)
  const row = coming.rows.find(r => r.training.id === picked) ?? coming.rows[0]
  const day = row ? weekday(row.training) : ''
  const has = !!row && row.status !== 'none'
  const name = session?.name ?? ''

  const go = () => {
    if (!session || !row || use.isPending) return
    use.mutateAsync({ session, eventId: row.training.id }).then(replaced => {
      onClose()
      setPicked(null)
      toast.success(t('coachTraining:nowPlan', { name, day }), replaced.plan ? { action: { label: t('coachTraining:undo'),
        onClick: () => void putPlanBack(client, user?.id, replaced).then(() => onUndone(replaced.eventId), () => toast.error(t('coachTraining:planSaveFailed'))) } } : undefined)
      onUsed(replaced.eventId)
    }, error => toast.error('code' in error && error.code === 'P0001' ? `${refusalText(error.message)}.` : t('coachTraining:planSaveFailed')))
  }

  return <BottomSheet className="arc" open={!!session} onOpenChange={open => { if (!open) { onClose(); setPicked(null) } }} narrow detents={[0.92]}
    title={t('coachTraining:useNamed', { name })}>
    <div className="grid gap-4 pb-4">
      <p className="text-[15px] font-medium text-ink">{t('coachTraining:whichTraining')}</p>
      {coming.error ? <LoadError what={t('coachTraining:libYourTrainingsWhat')} onRetry={coming.retry} retrying={coming.retrying} />
        : coming.pending ? <LoadingSkeleton label={t('coachTraining:loadingTrainings')} rows={2} />
        : !coming.rows.length ? <p className="rounded-xl bg-raised px-4 py-3 text-[15px] text-ink-2">{t('coachTraining:noneComingUp')}</p>
        : <RadioCards layout="list" aria-label={t('coachTraining:whichTraining')} value={row?.training.id ?? null} onValueChange={setPicked}
          options={coming.rows.map(({ training, status, planned }) => ({
            value: training.id,
            label: gameWhen(training).day,
            description: [coming.everySquad && training.squad ? squadName(training.squad) : null, gameWhen(training).time, shownTitle(training)].filter(Boolean).join(', '),
            meta: shownWord(TRAINING_WORD, planned ? 'Plan ready' : status === 'draft' ? 'Draft' : 'No plan'),
          }))} />}
      {has && <p className="rounded-xl bg-attention px-4 py-3 text-[15px] font-medium text-on-attention">{t('coachTraining:hasPlan', { day, name })}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => { onClose(); setPicked(null) }}>{t('coachSchedule:cancel')}</Button>
        {row && <Button loading={use.isPending} onClick={go}>{t(has ? 'coachTraining:replacePlan' : 'coachTraining:useFor', { day })}</Button>}
      </div>
    </div>
  </BottomSheet>
}
