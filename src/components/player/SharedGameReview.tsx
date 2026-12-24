import { useReview } from '@/lib/games/reviews'
import { useMarkOpened, useScrollTo } from '@/lib/games/news'
import type { PlayerEvent } from '@/lib/player-events'
import { GameReviewSection } from './GameReviewSection'
import { TextButton } from '@/components/trak/standard'

/** TRAK-289: After the game on an event page, read as the child or a guardian. Nothing until the coach publishes. */
export function SharedGameReview({ event, childId, childName, as }: {
  event: PlayerEvent; childId: string; childName: string; as: 'player' | 'parent'
}) {
  const query = useReview(event, childId, as === 'player')
  // TRAK-441: shown here, so no longer new in For you or the bell.
  useMarkOpened(childId, 'review', event.id, !!query.data)
  useScrollTo('review', !!query.data)
  if (query.isError) {
    return <p className="text-meta text-ink-2">Couldn’t load the coach’s evaluation.{' '}
      <TextButton onClick={() => void query.refetch()}>Try again</TextButton>
    </p>
  }
  if (!query.data) return null
  return <div id="review" className="scroll-mt-4"><GameReviewSection review={query.data} as={as} childName={childName} /></div>
}
