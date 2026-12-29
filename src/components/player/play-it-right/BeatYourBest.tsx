import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { Bone } from '@/components/trak/Outline'
import { BestOutline } from '@/components/player/PlayerOutlines'
import { CARD, CARD_EDGE, FOCUS, SectionLabel } from '@/components/trak/standard'
import { bestRound, maySee, type Curriculum, type Topic } from '@/lib/library/curriculum'
import { useBests } from '@/lib/play-it-right-best'
import { ageOf, practicePath, unreadOf, type TopicPlayer } from '@/lib/play-it-right-player'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* TRAK-1019 (Play It Right, new look 9/15, index TRAK-1011): the practices with a number to beat, to play on their own.
   Their own best and nobody else's: no coach, no parent and no other player sees one. */

/** The part's heading, over what it shows once their bests are known: "no number yet" is never said of one not read. */
function Bests({ outline, children }: { outline: ReactNode; children: (bests: Record<string, number>) => ReactNode }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const bests = useBests(user?.id)
  return <section aria-labelledby="pir-best" className="grid gap-3">
    <SectionLabel id="pir-best">{t('playItRight:beatYourBest')}</SectionLabel>
    {bests.data ? children(bests.data)
      : unreadOf(bests) ? <LoadError what={t('playItRight:yourBests')} onRetry={() => void bests.refetch()} retrying={bests.isFetching} /> : outline}
  </section>
}

/** 5 px inside the card, so a tile's corner follows it (16 − 1 − 5 = 10, --radius-menu-item's sum). */
const TILES = `m-0 grid list-none grid-cols-2 gap-[5px] p-[5px] laptop:grid-cols-4 ${CARD_EDGE}`
const TILE = 'h-full min-h-[92px] rounded-[var(--radius-menu-item)]'

/** Play It Right: a tile for every such practice this player may see, the ones with a best first. */
export function BestTiles({ topics, player }: { topics: Curriculum; player: TopicPlayer }) {
  const { t } = useTranslation()
  const me = ageOf(player)
  const practices = topics.topics.flatMap(topic => {
    const round = maySee(topic, me) && bestRound(topic)
    return round ? [{ topic, round }] : []
  })
  return <Bests outline={<div className={TILES}>{practices.map(({ topic }) => <Bone key={topic.id} className={TILE} />)}</div>}>{bests =>
    <ul className={TILES}>
      {[...practices].sort((a, b) => Number(b.round.id in bests) - Number(a.round.id in bests)).map(({ topic, round }) => {
        const best = bests[round.id]
        return <li key={topic.id}>
          <Link to={practicePath(topic.id)} aria-label={t(best === undefined ? 'playItRight:noBestYet' : 'playItRight:bestIs', { name: topic.name, best, count: round.count })}
            className={cn(TILE, FOCUS, 'grid content-center justify-items-center gap-1 bg-raised px-3 py-3 text-center hover:bg-line-soft')}>
            <span data-figure="" className={cn('font-kit kit-card leading-none tabular-nums', best === undefined ? 'text-ink-3' : 'text-ink')}>{best ?? '–'}</span>
            <span className="text-caption text-ink-2">{topic.name}</span>
          </Link>
        </li>
      })}
    </ul>}
  </Bests>
}

/** A topic's page: their best at its practice, and the practice on its own. Nothing where there is no number to beat. */
export function BestCard({ topic }: { topic: Topic }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const round = bestRound(topic)
  if (!round) return null
  return <Bests outline={<BestOutline />}>{({ [round.id]: best }) =>
    <div className={`${CARD} flex items-center gap-4`}>
      <span data-figure="" className={cn('font-kit kit-card leading-none tabular-nums', best === undefined ? 'text-ink-3' : 'text-ink')}>{best ?? '–'}</span>
      <span className="min-w-0 flex-1 text-body text-ink-2">{t('playItRight:inOneMinute', { count: round.count })}</span>
      <Button variant="secondary" onClick={() => navigate(practicePath(topic.id))}>{t(best === undefined ? 'playItRight:start' : 'playItRight:beatIt')}</Button>
    </div>}
  </Bests>
}
