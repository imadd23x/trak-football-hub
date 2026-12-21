import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Pencil } from 'lucide-react'
import { Alert } from '@/components/arc/alert/alert'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import {
  phaseLabel, removedSeasonObjectivesKey, seasonObjectivesKey, seasonPlanKey, shortDate,
  writeSeasonObjectives, type ObjectiveDraft, type RemovedSeasonObjective, type SeasonObjective, type SeasonPlan,
} from '@/lib/season-plan'
import { shownObjective } from '@/lib/objective-words'
import type { ObjectiveMeasure } from '@/lib/season-objective-measure'
import { useTranslation } from '@/lib/i18n'
import { SeasonObjectivesEditor, type EditableObjective } from './SeasonObjectivesEditor'

/* TRAK-845 (Coach fixes 6/6, Imad 15 Dec): the season objectives on View plan. Pressing one edits it in place, its
   words becoming fields with Cancel and Save; Edit objectives opens all of them in one pop-up (a sheet on a phone, a
   centred card on a laptop), where one is added or removed. Either way the change waits under "Not shared yet" until
   the coach shares it, and a removed one stays in the plan's history with its dates (TRAK-356). */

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

/* TRAK-924 (Coach reimagined 3/6, Imad 19 Dec): the objectives as cards to read, no longer pressed to edit in place: the
   section's pencil opens all of them in the pop-up. Each card has its grey tag, its title, what it looks like, and a
   block per match that measured it, filled when it Worked, with "5 of 7 worked". No coloured dots, no status words. */
export function SeasonObjectivesPart({ coachId, squad, plan, saved, removed, measures }: {
  coachId: string
  squad: string
  plan: SeasonPlan
  saved: SeasonObjective[]
  removed: RemovedSeasonObjective[]
  /** Each objective's measure from the squad's matches; null while it loads, or without Matches. */
  measures: Map<string, ObjectiveMeasure> | null
}) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const editAll = useRef<HTMLButtonElement>(null)

  return <section aria-labelledby="plan-objectives" className="grid gap-3">
    <div className="flex items-center justify-between gap-3">
      <h2 id="plan-objectives" className="text-lg font-medium text-ink">{t('seasonPlan:seasonObjectives')}</h2>
      <button ref={editAll} type="button" aria-haspopup="dialog" aria-label={t('seasonPlan:editObjectives')} onClick={() => setAll(true)}
        className="grid size-[42px] shrink-0 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <Pencil size={18} aria-hidden="true" />
      </button>
    </div>
    {saved.length === 0
      ? <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-ink-2 laptop:p-6">{t('seasonPlan:noSeasonObjectivesYet')}</p>
      : <ol className="grid gap-4 laptop:grid-cols-3">{saved.map(o => {
        const m = measures?.get(o.id)
        return <li key={o.id} className="flex flex-col gap-2.5 rounded-2xl border border-line bg-surface p-5">
          {o.phase && phaseLabel(o.phase) && <span className="inline-flex h-[26px] items-center self-start whitespace-nowrap rounded-full bg-raised px-2.5 text-[13px] font-semibold text-ink">{phaseLabel(o.phase)}</span>}
          <h3 className="text-lg font-semibold leading-snug text-ink">{shownObjective(o.title)}</h3>
          {o.looks_like && <p className="text-sm text-ink-2">{shownObjective(o.looks_like)}</p>}
          {measures && <div className="mt-auto flex items-center gap-3 border-t border-line/60 pt-3.5">
            {m?.matches ? <>
              <span aria-hidden="true" className="flex min-w-0 flex-wrap gap-1">{Array.from({ length: m.matches }, (_, i) =>
                <i key={i} className={`size-3 rounded-[3px] ${i < m.worked ? 'bg-brand' : 'bg-line'}`} />)}</span>
              <span className="inline-flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[13.5px] text-ink-2">
                <b className="font-kit text-[21px] font-normal leading-none text-ink">{t('seasonPlan:objWorked', { worked: m.worked, count: m.matches })}</b>{t('seasonPlan:objWorkedWord')}
              </span>
            </> : <span className="text-sm text-ink-3">{t('seasonPlan:noMatchYet')}</span>}
          </div>}
        </li>
      })}</ol>}
    {removed.length > 0 && <div className="grid gap-1">
      <h3 className="text-sm font-medium text-ink-2">{t('seasonPlan:removed')}</h3>
      <ul className="grid gap-1">{removed.map(o => (
        <li key={o.id} className="text-sm text-ink-2"><span className="text-ink">{shownObjective(o.title)}</span>{t('seasonPlan:addedRemoved', { added: shortDate(o.created_at), removed: shortDate(o.retired_at) })}</li>))}
      </ul>
    </div>}
    {all && <AllObjectives coachId={coachId} squad={squad} plan={plan} saved={saved} returnFocusTo={editAll} onClose={() => setAll(false)} />}
  </section>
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
  // TRAK-948: no "Your changes wait…" subtitle; the plan page already marks the changes Not shared yet.
  return <BottomSheet className="arc" narrow open onOpenChange={open => { if (!open) onClose() }} title={t('seasonPlan:seasonObjectives')}
    initialDetent={1} returnFocusTo={returnFocusTo}>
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
