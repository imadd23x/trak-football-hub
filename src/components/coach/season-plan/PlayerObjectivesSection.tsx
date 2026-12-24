import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { isPosition } from '@/lib/positions'
import { loadSeasonObjectives, seasonObjectivesKey, useSeasonPlan } from '@/lib/season-plan'
import { PlayerObjectivesSheet } from './PlayerObjectivesSheet'
import { usePlayerObjectives } from './usePlayerObjectives'
import { EditIcon } from '@/components/trak/IconAction'
import { SECTION_TITLE } from '@/components/coach/pitch-ready'
import { useTranslation } from '@/lib/i18n'
import { dateTag } from '@/lib/season-plan'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-354 (Season plan 6/18): a player's objectives on their own page, with one edit for both, under the same rules
   as step 3. Each says since when (TRAK-567: not which season objective it supports). No position, no
   objectives: the page says so and points at Positions. Shown only where the season plan is on. TRAK-356: once the plan
   is shared, a removed objective stays here, with when it was given and removed, and the set-up's Positions step is
   gone, so the line points at the position above. */

const since = (iso: string) => new Date(iso).toLocaleDateString(dateTag(), { day: 'numeric', month: 'short' })

export function PlayerObjectivesSection({ coachId, id, name, position, squad }: {
  coachId: string; id: string; name: string; position: string | null; squad: string | null
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  // TRAK-679: on the pencil or the words, whichever shows once a save swaps them.
  const opener = useRef<HTMLButtonElement>(null)
  const first = name.split(' ')[0]
  const objectives = usePlayerObjectives(coachId)
  const season = useSeasonPlan(coachId, squad)
  const seasonObjectives = useQuery({
    queryKey: seasonObjectivesKey(coachId, season.plan?.id),
    queryFn: () => loadSeasonObjectives(season.plan!.id),
    enabled: !!season.plan,
  })
  const plan = (seasonObjectives.data ?? []).map(o => ({ id: o.id, title: o.title }))
  const held = objectives.of(id)
  const gone = objectives.removedOf(id)
  const shared = !!season.plan?.shared_at
  const placed = isPosition(position)
  const action = !placed ? null : held.length > 1 ? t('seasonPlan:editPlayersObjectives', { name: first }) : held.length ? t('seasonPlan:editPlayersObjective', { name: first })
    : t('seasonPlan:givePlayerObjective', { name: first })

  return <section aria-labelledby={`objectives-${id}`} className="grid gap-2">
    <div className="flex items-baseline justify-between gap-3">
      {/* TRAK-451: the player's page's bold title. */}
      <h4 id={`objectives-${id}`} className={SECTION_TITLE}>{held.length > 1 ? t('seasonPlan:objectivesTitle') : t('seasonPlan:objectiveTitle')}</h4>
      {/* TRAK-455: once there are objectives, editing them is a pencil; giving the first one keeps its words. */}
      {action && (held.length ? <EditIcon ref={opener} label={action} haspopup onClick={() => setEditing(true)} />
        : <button ref={opener} type="button" onClick={() => setEditing(true)} aria-haspopup="dialog"
          className="min-h-11 rounded-md text-body font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{action}</button>)}
    </div>
    {objectives.isError || seasonObjectives.isError ? <LoadError what={t('seasonPlan:playersObjectivesWhat', { name: first })} onRetry={() => { void objectives.refetch(); void seasonObjectives.refetch() }} />
      : objectives.isPending ? <LoadingSkeleton label={t('seasonPlan:loadingPlayersObjectives', { name: first })} lines={2} />
      : !placed ? shared ? <p className="text-caption text-ink-2">{t('seasonPlan:positionAboveFirst', { name: first })}</p>
      : <div className="grid justify-items-start gap-1">
        <p className="text-caption text-ink-2">{t('seasonPlan:positionFirst', { name: first })}</p>
        <button type="button" onClick={() => navigate('/coach/season-plan/positions')}
          className="min-h-11 rounded-md text-body font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{t('seasonPlan:goToPositions')}</button>
      </div>
      : held.length === 0 && gone.length === 0 ? <p className="text-caption text-ink-2">{t('seasonPlan:noObjectiveYetDot')}</p>
      : <>{held.length === 0 ? <p className="text-caption text-ink-2">{t('seasonPlan:noObjectiveYetDot')}</p> : <ul className="m-0 grid list-none gap-3 p-0">
        {held.map(o => (
          <li key={o.id} className="grid gap-1 border-t border-line pt-2.5">
            <span className="text-heading font-extrabold text-ink">{shownObjective(o.title)}</span>
            {/* TRAK-567 (phone review, 23 Nov): no "Supports: <season objective>" here any more, only since when. */}
            <span className="text-caption text-ink-3">{t('seasonPlan:sinceDay', { day: since(o.since) })}</span>
          </li>
        ))}
      </ul>}
      {gone.length > 0 && <div className="grid gap-1 border-t border-line pt-2.5">
        <h5 className="text-caption font-medium text-ink-2">{t('seasonPlan:removed')}</h5>
        <ul className="m-0 grid list-none gap-1 p-0">{gone.map(o => (
          <li key={o.id} className="text-caption text-ink-3"><span className="text-ink-2">{shownObjective(o.title)}</span>{t('seasonPlan:givenRemoved', { given: since(o.since), removed: since(o.removed) })}</li>))}
        </ul>
      </div>}</>}
    {placed && <PlayerObjectivesSheet coachId={coachId} player={{ id, name, position }} seasonObjectives={plan} open={editing} onOpenChange={setEditing}
      saveNeedsChange onSaved={() => setEditing(false)} returnFocusTo={opener} />}
  </section>
}
