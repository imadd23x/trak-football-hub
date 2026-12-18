import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Pencil } from 'lucide-react'
import { Alert } from '@/components/arc/alert/alert'
import { Badge, type BadgeTone } from '@/components/arc/badge/badge'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/arc/input/input'
import { Textarea } from '@/components/arc/textarea/textarea'
import {
  OBJECTIVE_LINE_MAX, OBJECTIVE_TITLE_MAX, phaseLabel, removedSeasonObjectivesKey, seasonObjectivesKey, seasonPlanKey, shortDate,
  writeSeasonObjectives, type ObjectiveDraft, type RemovedSeasonObjective, type SeasonObjective, type SeasonPlan,
} from '@/lib/season-plan'
import { shownObjective } from '@/lib/objective-words'
import { useTranslation } from '@/lib/i18n'
import { SeasonObjectivesEditor, type EditableObjective } from './SeasonObjectivesEditor'

/* TRAK-845 (Coach fixes 6/6, Imad 15 Dec): the season objectives on View plan. Pressing one edits it in place, its
   words becoming fields with Cancel and Save; Edit objectives opens all of them in one pop-up (a sheet on a phone, a
   centred card on a laptop), where one is added or removed. Either way the change waits under "Not shared yet" until
   the coach shares it, and a removed one stays in the plan's history with its dates (TRAK-356). */

const PHASE_TONE: Record<string, BadgeTone> = { in_possession: 'success', out_of_possession: 'info', transition: 'warning' } // TRAK-872: soft yellow in the light looks
const draftOf = (o: SeasonObjective): ObjectiveDraft => ({ id: o.id, title: o.title, looksLike: o.looks_like, phase: o.phase })

function useWriteObjectives(coachId: string, squad: string, plan: SeasonPlan, saved: SeasonObjective[]) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const refresh = () => Promise.all([
    client.invalidateQueries({ queryKey: seasonObjectivesKey(coachId, plan.id) }),
    client.invalidateQueries({ queryKey: removedSeasonObjectivesKey(coachId, plan.id) }),
    client.invalidateQueries({ queryKey: seasonPlanKey(coachId, squad) }),
  ])
  return useMutation({
    mutationFn: (next: ObjectiveDraft[]) => writeSeasonObjectives(plan.id, saved, next, true),
    onSuccess: async () => { await refresh(); toast.success(t('seasonPlan:savedShareLater')) },
    // Part of it may have gone through: what's saved is read again, and what's typed stays.
    onError: () => { void refresh() },
  })
}

export function SeasonObjectivesPart({ coachId, squad, plan, saved, removed }: {
  coachId: string
  squad: string
  plan: SeasonPlan
  saved: SeasonObjective[]
  removed: RemovedSeasonObjective[]
}) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const editAll = useRef<HTMLButtonElement>(null)

  return <section aria-labelledby="plan-objectives" className="grid gap-3">
    <div className="flex items-center justify-between gap-3">
      <h2 id="plan-objectives" className="text-lg font-medium text-ink">{t('seasonPlan:seasonObjectives')}</h2>
      <Button ref={editAll} size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => { setEditing(null); setAll(true) }}>{t('seasonPlan:editObjectives')}</Button>
    </div>
    {saved.length === 0
      ? <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-2 laptop:p-6">{t('seasonPlan:noSeasonObjectivesYet')}</p>
      : <ol className="grid gap-4 tablet:grid-cols-3">{saved.map((o, index) => editing === o.id
        ? <OneObjective key={o.id} coachId={coachId} squad={squad} plan={plan} saved={saved} objective={o} n={index + 1} onDone={() => setEditing(null)} />
        : <li key={o.id} className="rounded-2xl border border-line bg-surface">
          <button type="button" onClick={() => setEditing(o.id)} aria-label={t('seasonPlan:editWhat', { what: shownObjective(o.title) })}
            className="grid h-full w-full content-start gap-2 rounded-2xl p-5 text-left transition-colors hover:bg-raised/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary laptop:p-6">
            {o.phase && phaseLabel(o.phase) && <Badge size="sm" dot tone={PHASE_TONE[o.phase] ?? 'neutral'} className="justify-self-start">{phaseLabel(o.phase)}</Badge>}
            <span className="flex items-start justify-between gap-3">
              <span className="text-lg font-semibold leading-snug text-ink">{shownObjective(o.title)}</span>
              <Pencil aria-hidden size={16} className="mt-1 shrink-0 text-ink-3" />
            </span>
            {o.looks_like && <span className="text-sm text-ink-2">{shownObjective(o.looks_like)}</span>}
          </button>
        </li>)}
      </ol>}
    {removed.length > 0 && <div className="grid gap-1">
      <h3 className="text-sm font-medium text-ink-2">{t('seasonPlan:removed')}</h3>
      <ul className="grid gap-1">{removed.map(o => (
        <li key={o.id} className="text-sm text-ink-2"><span className="text-ink">{shownObjective(o.title)}</span>{t('seasonPlan:addedRemoved', { added: shortDate(o.created_at), removed: shortDate(o.retired_at) })}</li>))}
      </ul>
    </div>}
    {all && <AllObjectives coachId={coachId} squad={squad} plan={plan} saved={saved} returnFocusTo={editAll} onClose={() => setAll(false)} />}
  </section>
}

/** One objective in place: its words as fields, Cancel and Save. */
function OneObjective({ coachId, squad, plan, saved, objective, n, onDone }: {
  coachId: string; squad: string; plan: SeasonPlan; saved: SeasonObjective[]; objective: SeasonObjective; n: number; onDone: () => void
}) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(objective.title)
  const [looksLike, setLooksLike] = useState(objective.looks_like)
  const save = useWriteObjectives(coachId, squad, plan, saved)
  const changed = title.trim() !== objective.title || looksLike.trim() !== objective.looks_like
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(saved.map(o => (o.id === objective.id ? { ...draftOf(o), title, looksLike } : draftOf(o))), { onSuccess: onDone })
  }
  return <li className="rounded-2xl border border-line bg-surface p-5 laptop:p-6">
    <form onSubmit={submit} aria-label={t('seasonPlan:objectiveN', { n })} className="grid gap-3">
      <Input label={t('seasonPlan:objectiveN', { n })} value={title} maxLength={OBJECTIVE_TITLE_MAX} autoFocus onChange={event => setTitle(event.target.value)} />
      <Textarea label={t('seasonPlan:looksLike')} value={looksLike} maxLength={OBJECTIVE_LINE_MAX} rows={3} onChange={event => setLooksLike(event.target.value)} />
      {save.isError && <Alert tone="danger" title={t('seasonPlan:editSaveFailed')} />}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>{t('seasonPlan:cancel')}</Button>
        <Button type="submit" size="sm" loading={save.isPending} disabled={!changed || !title.trim()}>{t('seasonPlan:save')}</Button>
      </div>
    </form>
  </li>
}

/** Every objective in one pop-up, as the edit page had them (TRAK-356): add, remove, change. */
function AllObjectives({ coachId, squad, plan, saved, returnFocusTo, onClose }: {
  coachId: string; squad: string; plan: SeasonPlan; saved: SeasonObjective[]; returnFocusTo: React.RefObject<HTMLButtonElement>; onClose: () => void
}) {
  const { t } = useTranslation()
  const [list, setList] = useState<EditableObjective[]>(() => saved.map(o => ({ key: o.id, ...draftOf(o) })))
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const nextKey = useRef(0)
  const save = useWriteObjectives(coachId, squad, plan, saved)
  const changed = JSON.stringify(list.map(o => [o.id, o.title.trim(), o.looksLike.trim(), o.phase])) !== JSON.stringify(saved.map(o => [o.id, o.title, o.looks_like, o.phase]))
  const change = (next: EditableObjective[]) => { setList(next); setProblem(null) }
  const add = (title: string, looksLike: string, phase: string | null) => {
    const key = `new-${(nextKey.current += 1)}`
    change([...list, { key, title, looksLike, phase }])
    if (!title) setFocusKey(key)
  }
  const submit = () => (list.some(o => !o.title.trim()) ? setProblem(t('seasonPlan:titleOrRemove'))
    : save.mutate(list, { onSuccess: onClose, onError: () => setProblem(t('seasonPlan:editSaveFailed')) }))

  // TRAK-881 (Imad 17 Dec: "the popover screen is too big"): a 520 px card on a laptop.
  return <BottomSheet className="arc" narrow open onOpenChange={open => { if (!open) onClose() }} title={t('seasonPlan:seasonObjectives')}
    description={t('seasonPlan:changesWait')} initialDetent={1} returnFocusTo={returnFocusTo}>
    <div className="grid gap-5 pb-4">
      <SeasonObjectivesEditor bare objectives={list} focusKey={focusKey} removeWord="Remove" onChange={change} onAdd={add} />
      {problem && <Alert tone={problem === t('seasonPlan:editSaveFailed') ? 'danger' : 'warning'} title={problem} />}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>{t('seasonPlan:cancel')}</Button>
        <Button loading={save.isPending} disabled={!changed} onClick={submit}>{t('seasonPlan:save')}</Button>
      </div>
    </div>
  </BottomSheet>
}
