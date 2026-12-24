import { planBadge, useSharedPlan } from '@/lib/games/shared-plans'
import { useMarkOpened, useScrollTo } from '@/lib/games/news'
import type { PlayerEvent } from '@/lib/player-events'
import { GamePlanSection } from './GamePlanSection'
import { LineUpCard } from './LineUpCard'
import { TextButton } from '@/components/trak/standard'

/** TRAK-286: the Game plan on an event page, read as the child or a guardian. Nothing until it's shared with them. */
export function SharedGamePlan({ event, childId, childName, as, jobFirst }: {
  event: PlayerEvent; childId: string; childName: string; as: 'player' | 'parent'; jobFirst?: boolean
}) {
  const query = useSharedPlan(event, childId, as === 'player')
  // TRAK-441: shown here, so no longer new in For you or the bell.
  useMarkOpened(childId, 'plan', event.id, !!query.data)
  useScrollTo('game-plan', !!query.data)
  if (query.isError) {
    return <p className="text-meta text-ink-2">Couldn’t load the game plan.{' '}
      <TextButton onClick={() => void query.refetch()}>Try again</TextButton>
    </p>
  }
  if (!query.data) return null
  return <div id="game-plan" className="grid scroll-mt-4 gap-4"><GamePlanSection plan={query.data.plan} as={as} coachName={query.data.coachName} childName={childName}
    updated={planBadge(query.data.plan.updated, event) === 'updated'} jobFirst={jobFirst} />
    {/* TRAK-441 (Imad, 12 Nov): the player sees the whole line-up. A parent's page has none. */}
    {query.data.lineUp && <LineUpCard lineUp={query.data.lineUp} />}
  </div>
}
