import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Target } from 'lucide-react'
import { CHECK_IN, MOMENT_REPLAY } from '@/components/player/SelfReflectionCard'
import { CARD_EDGE, SectionLabel } from '@/components/trak/standard'
import { useAuth } from '@/contexts/AuthContext'
import { nearDay, useFocusTrainings } from '@/lib/check-in'
import { useTranslation } from '@/lib/i18n'
import { keptTried } from '@/lib/joining-kept'
import { momentOf } from '@/lib/match-moments'
import { ideaWord, type Focus } from '@/lib/self-reflection'

/** TRAK-1053 (Player onboarding 9/11, index TRAK-1044): the idea the player chose when they joined, on Home until their
 *  coach gives them an objective: its name, the line to take to training, and its match moment again. An idea without a
 *  moment has its name only.
 *  TRAK-1054: before the next training it says to come back; once that has ended, it asks if they got to try it. */
export function MyFocus({ focus }: { focus: Focus }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const moment = momentOf(focus.idea)
  const { over, ahead } = useFocusTrainings(focus).data ?? { over: null, ahead: null }
  const tried = keptTried(user!.id, focus.squadPlayerId)
  const day = nearDay(tried === 'yes' ? over : ahead)
  return <section aria-labelledby="home-focus" className="arc grid gap-3">
    <SectionLabel id="home-focus">{t('reflection:homeFocus')}</SectionLabel>
    <div className={`divide-y divide-line overflow-hidden ${CARD_EDGE}`}>
      <div className="grid gap-2 p-5 laptop:p-6">
        <p className="m-0 flex items-start gap-2.5 text-card font-semibold leading-tight text-ink">
          <Target size={22} aria-hidden="true" className="mt-0.5 flex-none" />{ideaWord(focus.idea)}
        </p>
        {moment && <p className="m-0 text-pretty text-body leading-snug text-ink-2">{t(`moments:${moment}.cue`)}</p>}
        {!tried && !over && ahead && <p className="m-0 text-pretty text-caption text-ink-3">{t('reflection:comeBackAfter')}</p>}
      </div>
      {tried ? <Row to={CHECK_IN}><span className="flex items-center gap-2 font-semibold text-success"><CheckCircle2 size={16} aria-hidden="true" className="flex-none" />
        {tried === 'yes' ? day ? t('reflection:triedOn', { day }) : t('reflection:tried') : day ? t('reflection:keepTryingOn', { day }) : t('reflection:keepTrying')}</span></Row>
        : over && <Row to={CHECK_IN}>{t('reflection:didYouTry')}</Row>}
      {moment && <Row to={MOMENT_REPLAY}>{t('reflection:replayMoment')}</Row>}
    </div>
  </section>
}

const Row = ({ to, children }: { to: string; children: ReactNode }) =>
  <Link to={to} className="flex min-h-[52px] items-center justify-between gap-3 px-5 text-body font-medium text-ink hover:bg-raised focus-visible:bg-raised laptop:px-6">
    {children}<ArrowRight size={18} aria-hidden="true" className="flex-none" />
  </Link>
