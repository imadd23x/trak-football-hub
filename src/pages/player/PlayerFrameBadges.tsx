import { Navigate } from 'react-router-dom'
import { MobileShell } from '@/components/trak'
import { FamilyPage } from '@/components/trak/FamilyPage'
import { Arriving } from '@/components/trak/Outline'
import { useFamilyFeatureState } from '@/components/trak/parked'
import { SectionCard } from '@/components/trak/standard'
import { AwardBadges, BadgeSheet, Grid, usePlayerBadges } from '@/components/player/Badges'
import { BadgesOutline } from '@/components/player/PlayerOutlines'
import { Section } from '@/components/player/Section'
import { BADGE_SETS, badgesIn, earned, nextUp, type Badge, type BadgeCounts } from '@/lib/badges'
import { useTranslation } from '@/lib/i18n'
import { usePlayerAwards } from '@/lib/player-awards'
import { usePlayerMatches } from '@/lib/player-matches'
import { useSideMenuScreen } from '@/lib/side-menu-screen'

/* TRAK-1092 (Imad, 29 Dec): every badge and award, one step in from My card's row: Next up, Awards, then each set in its
   own card with how many of it the player has. Badges and awards each follow the academy's switch; with both off there
   is no such page. */
export default function PlayerFrameBadges() {
  const { t } = useTranslation()
  const { userId, read, show, sheet } = usePlayerBadges()
  const badges = useFamilyFeatureState('badges')
  const awards = useFamilyFeatureState('awards')
  const awardsRead = usePlayerAwards(awards.on ? userId : undefined)
  const matches = usePlayerMatches(userId).data
  const wide = useSideMenuScreen()
  const counts = read.data
  if (!userId) return null
  if (badges.known && awards.known && !awards.on && counts === null) return <Navigate to="/player/card" replace />

  const from = { label: t('nav:myCard'), href: '/player/card' }
  const howMany = (counts: BadgeCounts, of: readonly Badge[]) => t('badges:of', { n: of.filter(badge => earned(badge, counts)).length, total: of.length })
  return <MobileShell width={wide ? 'wide' : 'page'}>
    <Arriving outline={<BadgesOutline from={from} />}>
      <FamilyPage title={t('badges:title')} from={from}
        status={counts && <span className="text-body text-ink-2">{howMany(counts, badgesIn(counts))}</span>}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {counts !== null && <Section read={{ ...read, data: counts }} what={t('badges:yours')} empty="">
            {counts => <SectionCard titleAs="h2" title={t('badges:nextUp')}><Grid badges={nextUp(counts)} counts={counts} onOpen={show} /></SectionCard>}
          </Section>}
          {awards.on && <AwardBadges read={awardsRead} matches={matches ?? []} />}
          {counts && BADGE_SETS.map(set => ({ set, of: badgesIn(counts).filter(badge => badge.set === set) })).map(({ set, of }) => of.length > 0
            && <SectionCard key={set} titleAs="h2" title={t(`badges:set_${set}`)} action={<span className="text-caption text-ink-2">{howMany(counts, of)}</span>}>
              <Grid badges={of} counts={counts} onOpen={show} />
            </SectionCard>)}
        </div>
        {counts && <BadgeSheet counts={counts} {...sheet} />}
      </FamilyPage>
    </Arriving>
  </MobileShell>
}
