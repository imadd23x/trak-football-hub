import { useParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, LoadError } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { Arriving } from '@/components/trak/Outline'
import { MatchesOutline } from '@/components/player/PlayerOutlines'
import { Section } from '@/components/player/Section'
import { DetailOverList } from '@/components/player/DetailOverList'
import { matchTitle, usePlayerMatches } from '@/lib/player-matches'
import { useTranslation } from '@/lib/i18n'
import { MatchMonths, NextMatch } from '@/components/player/MatchList'
import { MatchDetailLook } from '@/components/player/MatchOpened'
import { useOwnSlots } from '@/lib/games/shared-plans'

/* TRAK-702 (Player frame 9/14, index TRAK-690): the player's Matches. TRAK-1091: the next match as Home's photo card,
   then a card to each month (MatchList). A match opens over the list at /player/matches/<event id> (TRAK-696), in
   MatchDetailLook (TRAK-1094). The player's own data only (matches_for_player); no minutes (TRAK-692). */

const LIST = '/player/matches'
export default function PlayerFrameMatches() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id } = useParams()
  const matches = usePlayerMatches(user?.id)
  // Read with the list, so that the pitch is there when a match opens.
  useOwnSlots(user?.id)
  const shown = id ? matches.data?.find(m => m.event_id === id) : undefined
  if (!user) return null

  return <MobileShell>
    <Arriving outline={<MatchesOutline />}><div className="arc grid gap-6 pb-4 laptop:gap-8">
      <NextMatch me={user.id} matches={matches.data} />
      <Section read={matches} what={t('common:yourMatchesWhat')} empty={t('coachMatches:noMatchesYet')} lines={4}>
        {data => <MatchMonths matches={data} me={user.id} list={LIST} />}
      </Section>
    </div></Arriving>
    <DetailOverList list={LIST} title={shown ? matchTitle(shown) : t('common:yourMatches')}>
      {shown ? <MatchDetailLook match={shown} me={user.id} matches={matches.data} />
        : matches.isError ? <LoadError what={t('common:yourMatchesWhat')} onRetry={() => { void matches.refetch() }} retrying={matches.isFetching} />
          : matches.data === undefined ? <Skeleton loading lines={4} label={t('coachSquad:fmMatchesLoading')}>{null}</Skeleton>
            : <p className="m-0 pb-6 text-body text-ink-2">{t('common:matchNotFound')}</p>}
    </DetailOverList>
  </MobileShell>
}
