import { useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { toast } from 'sonner'
import { Alert } from '@/components/arc/alert/alert'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { isPosition } from '@/lib/positions'
import { useTranslation } from '@/lib/i18n'
import { sameObjective, shownObjective } from '@/lib/objective-words'
import {
  MAX_PLAYER_OBJECTIVES, PLAYER_OBJECTIVE_MAX, addOwnObjective, libraryFor, togglePlayerObjective, type ObjectivePick,
} from '@/lib/player-objectives'
import { usePlayerObjectives, useSavePlayerObjectives } from './usePlayerObjectives'
import { RowButton } from '@/components/trak/standard'

/* TRAK-354 (Season plan 6/18, spec TRAK-348): a player's objectives, picked in one bottom sheet (as TRAK-353's
   panel, Tarek 5 Nov), opened from a name in step 3 and from the player's page. Up to two: the six for their position,
   those supporting the squad's season objectives first, or the coach's own. A third is refused with the reason. One
   Save writes the list; Players see them once the plan is shared (TRAK-356, TRAK-366). TRAK-512 (Imad, 20 Nov): no
   helper lines; a card's second line only when it backs a season objective; Create your own shows an "e.g.". TRAK-833:
   in step 3, what the player chose on joining comes first, named as theirs. */

/** The season plan page's quick-tap presets (24 Nov): one tap adds it as the coach's own. */
// TRAK-407: in the language showing; one picked is saved as shown, the coach's own from then on.
const QUICK = [0, 1, 2, 3] as const

const same = (a: ObjectivePick[], b: ObjectivePick[]) =>
  JSON.stringify(a.map(o => [o.title, o.seasonObjectiveId]).sort()) === JSON.stringify(b.map(o => [o.title, o.seasonObjectiveId]).sort())
const card = (on: boolean) =>
  `grid min-h-16 content-start gap-1 rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-brand bg-brand/10' : 'border-line bg-surface'}`

export type ObjectivesPlayer = { id: string; name: string; position: string | null }

export function PlayerObjectivesSheet({ coachId, player, seasonObjectives, choice, open, onOpenChange, saveLabel, saveNeedsChange = false, quiet = false, onSaved, returnFocusTo }: {
  coachId: string
  player: ObjectivesPlayer
  /** The squad's season objectives, so a library objective can say which one it supports. */
  seasonObjectives: { id: string; title: string }[]
  /** TRAK-833: what the player chose to work on when they joined. */
  choice?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  saveLabel?: string
  /** The player's page: Save waits for a change. In step 3, Save · next moves on either way. */
  saveNeedsChange?: boolean
  /** In step 3 the next player opening says it saved; elsewhere a toast does. */
  quiet?: boolean
  onSaved: () => void
  /** TRAK-679: opened by state on the player's page, so focus goes back to its pencil on close. */
  returnFocusTo?: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation()
  const objectives = usePlayerObjectives(coachId, open)
  const first = player.name.split(' ')[0]
  return <BottomSheet className="arc" open={open} onOpenChange={onOpenChange} title={t('seasonPlan:playersObjectives', { name: first })} initialDetent={1} returnFocusTo={returnFocusTo}>
    {objectives.isError ? <LoadError what={t('seasonPlan:playersObjectivesWhat', { name: first })} onRetry={() => { void objectives.refetch() }} />
      : !objectives.data ? <LoadingSkeleton label={t('seasonPlan:loadingPlayersObjectives', { name: first })} lines={3} />
      // Keyed by player, so Save · next starts the next one fresh.
      : <Picker key={player.id} coachId={coachId} player={player} first={first} seasonObjectives={seasonObjectives} choice={choice}
        saved={objectives.of(player.id).map(({ title, source, seasonObjectiveId }) => ({ title, source, seasonObjectiveId }))}
        saveLabel={saveLabel ?? t('seasonPlan:save')} saveNeedsChange={saveNeedsChange} quiet={quiet} onSaved={onSaved} onCancel={() => onOpenChange(false)} />}
  </BottomSheet>
}

function Picker({ coachId, player, first, seasonObjectives, choice, saved, saveLabel, saveNeedsChange, quiet, onSaved, onCancel }: {
  coachId: string; player: ObjectivesPlayer; first: string; seasonObjectives: { id: string; title: string }[]; choice?: string; saved: ObjectivePick[]
  saveLabel: string; saveNeedsChange: boolean; quiet: boolean; onSaved: () => void; onCancel: () => void
}) {
  const { t } = useTranslation()
  const [picked, setPicked] = useState<ObjectivePick[]>(saved)
  const [refused, setRefused] = useState(false)
  const [own, setOwn] = useState('')
  const [failed, setFailed] = useState(false)
  const save = useSavePlayerObjectives(coachId)
  const changed = !same(picked, saved)

  // No position, no objectives: there is no library to pick from (spec TRAK-348).
  if (!isPosition(player.position)) return <div className="grid gap-4 pb-4">
    <p className="text-caption text-ink-2">{t('seasonPlan:positionFirst', { name: first })}</p>
    <span className="justify-self-start"><Button variant="secondary" onClick={onCancel}>{t('seasonPlan:close')}</Button></span>
  </div>

  // TRAK-833: the player's choice first, one of the six or their own words.
  const six = libraryFor(player.position, seasonObjectives)
  const theirs = choice ? six.find(l => sameObjective(l.title, choice)) ?? { title: choice, seasonObjectiveId: null, supports: null } : undefined
  const library = theirs ? [theirs, ...six.filter(l => l !== theirs)] : six
  // Anything picked that isn't one of those shown: the coach's own. TRAK-784: one of the six saved in another
  // language is that one, ticked.
  const yours = picked.filter(o => !library.some(l => sameObjective(l.title, o.title)))
  const quick = QUICK.map(i => ({ label: t(`seasonPlan:quick${i}Label`), title: t(`objectives:quick${i}Title`) }))
  const pickedTitle = (title: string) => picked.some(o => sameObjective(o.title, title))
  const toggle = (pick: ObjectivePick) => { const next = togglePlayerObjective(picked, pick); setPicked(next.picked); setRefused(next.refused) }
  const addOwn = () => { const next = addOwnObjective(picked, own, library); setPicked(next.picked); setRefused(next.refused); if (!next.refused) setOwn('') }
  const addQuick = (title: string) => { const next = addOwnObjective(picked, title, library); setPicked(next.picked); setRefused(next.refused) }
  const onOwnKey = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === 'Enter') { event.preventDefault(); addOwn() } }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!changed) { onSaved(); return }
    setFailed(false)
    save.mutate({ id: player.id, picked }, {
      onSuccess: () => { if (!quiet) toast.success(t('seasonPlan:savedPlayersObjectives', { name: first })); onSaved() },
      onError: () => setFailed(true),
    })
  }

  return <form onSubmit={submit} className="grid gap-5 pb-4">
    <div className="grid gap-2">
      <h3 className="text-body font-medium text-ink">{t('seasonPlan:selectForPlayer', { name: first })}</h3>
      <p className="text-caption text-ink-3">{t('seasonPlan:selectedOf', { count: picked.length, max: MAX_PLAYER_OBJECTIVES })}</p>
    </div>
    <div role="group" aria-label={t('seasonPlan:objectivesFor', { name: first })} className="grid gap-2 laptop:grid-cols-2">
      {library.map(o => {
        const on = pickedTitle(o.title)
        return <RowButton key={o.title} aria-pressed={on} className={card(on)}
          onClick={() => toggle({ title: o.title, source: six.includes(o) ? 'library' : 'own', seasonObjectiveId: o.seasonObjectiveId })}>
          <span className="text-caption font-medium text-ink">{shownObjective(o.title)}</span>
          {(o === theirs || o.supports) && <span className="text-note text-ink-3">
            {[o === theirs && t('seasonPlan:playersChoice', { name: first }), o.supports && t('seasonPlan:supports', { what: o.supports })].filter(Boolean).join(', ')}
          </span>}
        </RowButton>
      })}
      {yours.map(o => <RowButton key={o.title} aria-pressed="true" className={card(true)} onClick={() => toggle(o)}>
        <span className="text-caption font-medium text-ink">{shownObjective(o.title)}</span>
      </RowButton>)}
    </div>
    <p role="status" className="min-h-5 text-caption text-ink-2">{refused ? t('seasonPlan:upToTwo') : ''}</p>

    <div className="grid gap-2">
      <label htmlFor={`own-objective-${player.id}`} className="text-caption font-medium text-ink">{t('seasonPlan:createYourOwn')}</label>
      <div className="flex flex-wrap gap-2">
        <input id={`own-objective-${player.id}`} value={own} maxLength={PLAYER_OBJECTIVE_MAX} onChange={e => setOwn(e.target.value)} onKeyDown={onOwnKey}
          placeholder={t('seasonPlan:ownPlaceholder')}
          className="min-h-11 min-w-0 flex-1 basis-60 rounded-xl border border-line bg-surface px-3 text-body text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        <Button type="button" variant="secondary" onClick={addOwn} disabled={!own.trim()}>{t('seasonPlan:create')}</Button>
      </div>
      <div role="group" aria-label={t('seasonPlan:quickPresets')} className="flex flex-wrap gap-2">
        {quick.filter(q => !pickedTitle(q.title)).map(q => (
          <Button key={q.title} type="button" variant="secondary" size="sm" title={q.title} onClick={() => addQuick(q.title)}>+ {q.label}</Button>))}
      </div>
    </div>

    {failed && <Alert tone="danger" title={t('seasonPlan:couldntSaveShort')} />}
    <div className="flex flex-wrap items-center justify-end gap-3">
      <Button type="button" variant="ghost" onClick={onCancel}>{t('seasonPlan:cancel')}</Button>
      <Button type="submit" disabled={saveNeedsChange && !changed} loading={save.isPending}>{saveLabel}</Button>
    </div>
  </form>
}
