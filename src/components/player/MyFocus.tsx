import { Link } from 'react-router-dom'
import { ArrowRight, Target } from 'lucide-react'
import { MOMENT_REPLAY } from '@/components/player/SelfReflectionCard'
import { CARD_EDGE, SectionLabel } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { momentOf } from '@/lib/match-moments'
import { ideaWord } from '@/lib/self-reflection'

/** TRAK-1053 (Player onboarding 9/11, index TRAK-1044): the idea the player chose when they joined, on Home until their
 *  coach gives them an objective: its name, the line to take to training, and its match moment again. An idea without a
 *  moment has its name only. */
export function MyFocus({ idea }: { idea: string }) {
  const { t } = useTranslation()
  const moment = momentOf(idea)
  return <section aria-labelledby="home-focus" className="arc grid gap-3">
    <SectionLabel id="home-focus">{t('reflection:homeFocus')}</SectionLabel>
    <div className={`divide-y divide-line overflow-hidden ${CARD_EDGE}`}>
      <div className="grid gap-2 p-5 laptop:p-6">
        <p className="m-0 flex items-start gap-2.5 text-card font-semibold leading-tight text-ink">
          <Target size={22} aria-hidden="true" className="mt-0.5 flex-none" />{ideaWord(idea)}
        </p>
        {moment && <p className="m-0 text-pretty text-body leading-snug text-ink-2">{t(`moments:${moment}.cue`)}</p>}
      </div>
      {moment && <Link to={MOMENT_REPLAY} className="flex min-h-[52px] items-center justify-between gap-3 px-5 text-body font-medium text-ink hover:bg-raised focus-visible:bg-raised laptop:px-6">
        {t('reflection:replayMoment')}<ArrowRight size={18} aria-hidden="true" className="flex-none" />
      </Link>}
    </div>
  </section>
}
