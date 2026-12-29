import { YourJob } from '@/components/player/EventPopUpLook'
import { LineUpCard } from '@/components/player/LineUpCard'
import { useTranslation } from '@/lib/i18n'
import { eventHeading } from '@/lib/player-events'
import { sampleLineUp, sampleMatch } from './sample'
import { SheetTop } from './SheetTop'

/** The match's Game plan, opened over Home: the line-up with the player's own place, then their job and the coach's note. */
export function PlanScene() {
  const { t } = useTranslation()
  return <div className="grid gap-5 px-4 pb-6 pt-6">
    <SheetTop title={eventHeading(sampleMatch())} />
    <LineUpCard lineUp={sampleLineUp()} look phone />
    <YourJob plan={{ role: 'starter', updated: false, player: { goals: [], job: t('jobs:mid2'), note: t('reflection:previewNote') } }}
      coachName={t('reflection:previewCoach')} />
  </div>
}
