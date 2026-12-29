import { X } from 'lucide-react'
import { YourJob } from '@/components/player/EventPopUpLook'
import { LineUpCard } from '@/components/player/LineUpCard'
import { IconButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { eventHeading } from '@/lib/player-events'
import { sampleLineUp, sampleMatch } from './sample'

/** The match's Game plan, opened over Home: the line-up with the player's own place, then their job and the coach's note. */
export function PlanScene() {
  const { t } = useTranslation()
  return <div className="grid gap-5 px-4 pb-6 pt-6">
    <div className="flex items-center justify-between gap-3">
      <p className="m-0 min-w-0 text-heading font-medium leading-tight text-ink">{eventHeading(sampleMatch())}</p>
      <IconButton kind="outlined" label={t('coachSchedule:close')}><X size={18} aria-hidden="true" /></IconButton>
    </div>
    <LineUpCard lineUp={sampleLineUp()} look phone />
    <YourJob plan={{ role: 'starter', updated: false, player: { goals: [], job: t('jobs:mid2'), note: t('reflection:previewNote') } }}
      coachName={t('reflection:previewCoach')} />
  </div>
}
