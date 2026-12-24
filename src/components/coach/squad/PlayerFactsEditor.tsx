import { useState, type FormEvent, type RefObject } from 'react'
import { toast } from 'sonner'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { NATIONALITIES } from '@/lib/constants'
import { PLAYER_TRAIT_GROUPS, toggleTrait, type PreferredFoot } from '@/lib/player-traits'
import { useSavePlayerFacts, type PlayerFacts } from './usePlayerFacts'
import { useTranslation } from '@/lib/i18n'
import { TRAIT_GROUP_WORD, TRAIT_WORD, shown } from '@/lib/squad/trait-words'
import { OnlyYou } from '@/components/coach/games/OnlyYou'

const FEET = [
  { value: null, label: 'coachSchedule:notSet' }, { value: 'left', label: 'coachSquad:footLeft' }, { value: 'right', label: 'coachSquad:footRight' }, { value: 'both', label: 'coachSquad:footBoth' },
] as const satisfies readonly { value: PreferredFoot | null; label: string }[]
const pill = (on: boolean) =>
  `min-h-10 rounded-full border px-3.5 text-caption transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'border-brand bg-brand text-on-brand' : 'border-line bg-surface text-ink'}`

/** TRAK-263 (Imad, 22 Oct): the coach sets a player's foot, nationality and traits, from fixed lists only, so nothing
 *  free-text is written about a player. Picking one of an opposite pair unpicks the other. Only the coach sees it.
 *  TRAK-565: the page opens it (About's pencil on a phone, the card's menu on a laptop). */
export function PlayerFactsEditor({ playerId, name, coachId, facts, open, onOpenChange, returnFocusTo }: {
  playerId: string; name: string; coachId: string; facts: PlayerFacts; open: boolean; onOpenChange: (open: boolean) => void
  /** TRAK-650: the pencil that opened it, which gets focus back on close. */
  returnFocusTo?: RefObject<HTMLElement | null>
}) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  // TRAK-566: opens at 92%, as the page's other sheets do, so the page behind doesn't show through the top half.
  return <BottomSheet className="arc" open={open} onOpenChange={onOpenChange} title={t('coachSquad:profileTitle', { name: first })} aside={<OnlyYou />} initialDetent={1}
    returnFocusTo={returnFocusTo}>
    {/* The sheet mounts its content only while open, so each opening starts from the saved facts. */}
    <FactsForm playerId={playerId} coachId={coachId} facts={facts} first={first} onSaved={() => onOpenChange(false)} />
  </BottomSheet>
}

function FactsForm({ playerId, coachId, facts, first, onSaved }: { playerId: string; coachId: string; facts: PlayerFacts; first: string; onSaved: () => void }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(facts)
  const save = useSavePlayerFacts(coachId)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate({ id: playerId, foot: draft.foot, nationality: draft.nationality, traits: draft.traits }, {
      onSuccess: () => { toast.success(t('coachSquad:savedProfile', { name: first })); onSaved() },
      onError: () => toast.error(t('coachSquad:couldntSave')),
    })
  }

  return <form onSubmit={submit} className="grid gap-6 pb-4">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-caption font-medium text-ink">{t('coachSquad:preferredFoot')}</legend>
        <div className="flex flex-wrap gap-2">
          {FEET.map(foot => <button key={foot.label} type="button" aria-pressed={draft.foot === foot.value} className={pill(draft.foot === foot.value)}
            onClick={() => setDraft(d => ({ ...d, foot: foot.value }))}>{t(foot.label)}</button>)}
        </div>
      </fieldset>

      <label className="grid gap-2">
        <span className="text-caption font-medium text-ink">{t('coachSquad:nationality')}</span>
        <select value={draft.nationality ?? ''} onChange={e => setDraft(d => ({ ...d, nationality: e.target.value || null }))}
          className="min-h-11 rounded-xl border border-line bg-surface px-3 text-body text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <option value="">{t('coachSchedule:notSet')}</option>
          {NATIONALITIES.map(nation => <option key={nation} value={nation}>{nation}</option>)}
        </select>
      </label>

      <fieldset className="grid gap-4">
        <legend className="mb-1 text-caption font-medium text-ink">{t('coachSquad:traits')} <span className="font-normal text-ink-3">{t('coachSquad:pickedCount', { count: draft.traits.length })}</span></legend>
        {PLAYER_TRAIT_GROUPS.map(({ group, traits }) => <div key={group} role="group" aria-label={shown(TRAIT_GROUP_WORD, group)} className="grid gap-2">
          <p className="text-caption text-ink-3">{shown(TRAIT_GROUP_WORD, group)}</p>
          <div className="flex flex-wrap gap-2">
            {traits.map(trait => <button key={trait} type="button" aria-pressed={draft.traits.includes(trait)} className={pill(draft.traits.includes(trait))}
              onClick={() => setDraft(d => ({ ...d, traits: toggleTrait(d.traits, trait) }))}>{shown(TRAIT_WORD, trait)}</button>)}
          </div>
        </div>)}
      </fieldset>

      <Button type="submit" disabled={save.isPending}>{save.isPending ? t('coachSchedule:savingDots') : t('common:save')}</Button>
    </form>
}
