import { useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/arc/button/button'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import { Select } from '@/components/arc/select/select'
import { useSquadRoster } from '@/components/coach/squad/useSquadRoster'
import { useCoachSquad } from '@/lib/coach-squad'
import { AWARD_ICON, useAwardsBlocked, type AwardDraft, type AwardType } from '@/lib/player-awards'
import { LoadError } from '@/components/trak'
import { useTranslation } from '@/lib/i18n'

/* TRAK-745 (Awards 2/5, index TRAK-743): Create › Give an award, where the academy's awards switch is on. The coach
   selects a player in one of their squads and an award, and may say why and add a note to the family (TRAK-769: the
   parents' Home shows the note, the player's screens don't). Player of the
   match isn't offered: it is given on a played match's Evaluation tab (Imad, 5 Dec). The database checks the rest
   (TRAK-744); a player it would refuse (no consent, or no yes to awards from their family, TRAK-767) isn't offered. */
const FROM_CREATE = (Object.keys(AWARD_ICON) as AwardType[]).filter(type => type !== 'player_of_match')
const field = 'w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-body text-ink placeholder-ink-3 outline-none focus-visible:ring-2 focus-visible:ring-primary'

/** TRAK-1028: what is filled in is the caller's, so it outlives the form when a turned tablet moves it into the pop-up. */
export function GiveAwardForm({ className, draft, onDraft, onGiven }: { className?: string; draft: AwardDraft; onDraft: (draft: AwardDraft) => void; onGiven: () => void }) {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const roster = useSquadRoster({ everySquad: true })
  const picked = useCoachSquad(user?.id).squad
  const { player, type, why, note } = draft
  const squad = draft.squad ?? picked ?? roster.squads[0] ?? ''
  const [error, setError] = useState<string | null>(null)
  const [giving, setGiving] = useState(false)

  const check = useAwardsBlocked(user?.id, roster.players.map(p => p.id))
  const blocked = check.data
  const players = blocked ? roster.players.filter(p => p.status === 'active' && p.age_group?.trim() === squad && !blocked.has(p.id)) : []
  const change = (part: Partial<AwardDraft>) => { onDraft({ ...draft, ...part }); setError(null) }

  const give = async () => {
    if (!player) { setError(t('coachTasks:needPlayer')); return }
    if (!user || giving) return
    setGiving(true)
    const { error: failed } = await supabase.from('recognition_awards').insert({
      coach_user_id: user.id, coach_name_snapshot: profile?.full_name ?? null, squad_player_id: player, award_type: type,
      awarded_for: why.trim() || null, note: note.trim() || null,
    })
    setGiving(false)
    if (failed) { setError(t('coachTasks:couldntGiveAward')); return }
    toast.success(t('coachTasks:awardGiven'))
    onGiven()
  }

  if (check.isError) return <LoadError onRetry={() => void check.refetch()} retrying={check.isFetching} />

  return (
    <div className={className}>
      {roster.squads.length >= 2 && <div className="arc-trak-field grid gap-1.5">
        <span aria-hidden="true">{t('nav:squad')}</span>
        <SegmentedControl label={t('nav:squad')} value={squad} onValueChange={v => change({ squad: v, player: '' })}
          options={roster.squads.map(s => ({ value: s, label: s }))} />
      </div>}
      {/* The small field label as Send a task has it; Select's own label stays for screen readers. */}
      <div className="arc-trak-field grid gap-1.5 [&>div>label]:sr-only">
        <span aria-hidden="true">{t('coachTasks:player')}</span>
        <Select label={t('coachTasks:player')} value={player} onValueChange={v => change({ player: v })} placeholder={t('coachTasks:selectPlayer')}
          options={players.map(p => ({ value: p.id, label: p.player_name }))} />
      </div>
      <div className="arc-trak-field grid gap-1.5 [&>div>label]:sr-only">
        <span aria-hidden="true">{t('common:award')}</span>
        <Select label={t('common:award')} value={type} onValueChange={v => change({ type: v as AwardType })}
          options={FROM_CREATE.map(value => ({ value, label: t(`common:award_${value}`) }))} />
      </div>
      <input aria-label={t('coachTasks:awardWhy')} value={why} maxLength={80} onChange={e => change({ why: e.target.value })}
        placeholder={t('coachTasks:awardWhyExample')} className={field} />
      <input aria-label={t('coachTasks:awardNote')} value={note} maxLength={150} onChange={e => change({ note: e.target.value })}
        placeholder={t('coachTasks:awardNote')} className={field} />
      {error && <p role="alert" className="text-note text-danger">{error}</p>}
      <Button size="md" className="w-full" loading={giving} onClick={() => void give()}>{t('coachTasks:giveAward')}</Button>
    </div>
  )
}
