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
import { MatchDetailLook, NextMatch, PlayedRows, SeasonCard } from '@/components/player/MatchesLook'

/* TRAK-702 (Player frame 9/14, index TRAK-690; Imad, 2 Dec): Matches in the player frame, from games.js (gamesPage,
   matchRow, matchModal). This season: matches played of the squad's, jobs done (and how many partly), and the matches
   above what the coach expected. Your matches, newest first: the day, vs or at the opponent, the result and the score;
   New until the player opens a match they played (the "For you" news); their job and both verdicts, or "Didn't play".
   A match opens over the list at /player/matches/<event id> (TRAK-696): the coach's message under "Coach's Evaluation"
   (Imad, 4 Dec), the job with both verdicts, then the result, started or came on, and goals and assists. The player's
   own data only (matches_for_player); no minutes (TRAK-692). Structure only (R1). Switch off: today's Matches tab, and
   a match at /player/event/<id>, are as today. TRAK-730: the look's Matches (MatchesLook), always since TRAK-856. */

const LIST = '/player/matches'
export default function PlayerFrameMatches() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id } = useParams()
  const matches = usePlayerMatches(user?.id)
  const shown = id ? matches.data?.find(m => m.event_id === id) : undefined
  if (!user) return null

  return <MobileShell>
    <Arriving outline={<MatchesOutline />}><div className="arc grid gap-6 pb-4 laptop:gap-8">
      {/* TRAK-730: the season, Next, then Played. Zeros rather than a second "No matches yet". */}
      <Section label={t('common:thisSeason')} read={matches} what={t('common:yourMatchesWhat')} empty="" isEmpty={() => false} lines={2}>
        {data => <SeasonCard matches={data} />}
      </Section>
      <NextMatch me={user.id} />
      <Section label={t('common:playedMatches')} read={matches} what={t('common:yourMatchesWhat')} empty={t('coachMatches:noMatchesYet')} lines={4}>
        {data => <PlayedRows matches={data} me={user.id} list={LIST} />}
      </Section>
    </div></Arriving>
    {/* The look's pop-up says the day and home or away under the score. */}
    <DetailOverList list={LIST} title={shown ? matchTitle(shown) : t('common:yourMatches')}>
      {shown ? <MatchDetailLook match={shown} me={user.id} />
        : matches.isError ? <LoadError what={t('common:yourMatchesWhat')} onRetry={() => { void matches.refetch() }} retrying={matches.isFetching} />
          : matches.data === undefined ? <Skeleton loading lines={4} label={t('coachSquad:fmMatchesLoading')}>{null}</Skeleton>
            : <p className="m-0 pb-6 text-body text-ink-2">{t('common:matchNotFound')}</p>}
    </DetailOverList>
  </MobileShell>
}
