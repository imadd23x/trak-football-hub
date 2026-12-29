import type { ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { Bell, ChartLine, Eye } from 'lucide-react'
import { motion } from 'motion/react'
import { Button } from '@/components/arc/button/button'
import { motionTokens } from '@/components/arc/lib/motion-tokens'
import { EventHeroLook, HERO_PILL } from '@/components/player/EventPopUpLook'
import { ObjectiveLook, OPEN_PILL, SeasonCounts, WaitingLabel, WaitingRow } from '@/components/player/HomeLook'
import { HomeworkLook } from '@/components/player/Homework'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { CARD_EDGE, IconButton, SectionLabel } from '@/components/trak/standard'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { fromCoach } from '@/lib/tasks'
import { drillName } from '@/lib/training/library/homework'
import type { Beat, Press } from './beats'
import { OWN, REPORT_DAY, sampleMatch, samplePlayed, SEASON } from './sample'

const ROWS = `m-0 list-none divide-y divide-line overflow-hidden p-0 ${CARD_EDGE}`

/** Home as its player sees it (HomeLook): who they are, the bell, the next match with its Game plan, what the coach sent,
 *  the objectives and the season. `tapped`: the button a thumb is on. */
export function HomeScene({ tapped, did, up }: { tapped?: Beat['see'] } & Pick<Beat, 'did' | 'up'>) {
  const { t } = useTranslation()
  const match = sampleMatch(), player = t('reflection:previewPlayer')
  const away = t('common:inDays', { count: 4 })
  const button = (name: Press, look: string, children: ReactNode) => <span className={`relative ${look}`}>
    {children}{tapped === name && <Thumb />}
  </span>
  return <div className="grid gap-6 px-4 pb-6">
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ShirtBadge shirt={8} name={player} />
          <div className="min-w-0">
            <p className="m-0 truncate text-heading font-semibold text-ink">{player}</p>
            <p className="m-0 truncate text-caption text-ink-2">U16, {t('reflection:previewAcademy')}</p>
          </div>
        </div>
        <IconButton kind="outlined" label={t('events:alerts')}><Bell size={20} aria-hidden="true" /></IconButton>
      </div>
      <EventHeroLook event={match} role="starter" slot={OWN} label={t('common:nextMatch')} when={away.charAt(0).toLocaleUpperCase() + away.slice(1)}
        start={`${format(parseISO(match.date), 'EEE', { locale: dateLocale() })} ${match.time}`}>
        <span data-see="plan">{button('plan', HERO_PILL, t('coachHome:gamePlan'))}</span>
        <Button variant="danger" size="sm" data-cant-make-it="">{t('family:cantMakeIt_you')}</Button>
      </EventHeroLook>
    </div>
    <div data-part="coach" className="grid gap-3">
      <WaitingLabel count={3}>{fromCoach(t('reflection:previewCoach'))}</WaitingLabel>
      <ul className={ROWS}>
        <li data-see="evaluation"><WaitingRow icon={<Eye size={18} />} title={t('common:evaluationIsIn')} line={t('common:howYouDidAgainst', { opponent: samplePlayed().opponent })}>
          {button('evaluation', OPEN_PILL, t('coachHome:open'))}
        </WaitingRow></li>
        <li data-see="homework"><HomeworkLook name={drillName('wall-passes')} done={did ? 2 : 1} times={3}>
          {button('homework', 'inline-flex', <Button size="sm">{t('common:taskDone')}</Button>)}
        </HomeworkLook></li>
        <li data-see="report"><WaitingRow icon={<ChartLine size={18} />} title={t('common:yourNewReport')} line={format(parseISO(REPORT_DAY), 'EEE d MMM', { locale: dateLocale() })}>
          {button('report', OPEN_PILL, t('coachHome:open'))}
        </WaitingRow></li>
      </ul>
    </div>
    <div data-part="working" className="grid gap-3">
      <SectionLabel action={<More>{t('nav:development')}</More>}>{t('common:workingOnNow')}</SectionLabel>
      <ul data-see="objectives" className={ROWS}>
        <li className="grid gap-3 px-5 py-4 [&_[aria-hidden]>div]:transition-colors [&_[aria-hidden]>div]:duration-300">
          <ObjectiveLook title={t('objectives:libMidfielder1')} now={up ? 'on_track' : 'some_progress'} before={up ? 'some_progress' : null} />
        </li>
        <li className="grid gap-3 px-5 py-4"><ObjectiveLook title={t('objectives:libMidfielder3')} now="some_progress" before={null} /></li>
      </ul>
    </div>
    <div data-part="season" className="grid gap-3">
      <SectionLabel action={<More>{t('nav:stats')}</More>}>{t('common:yourSeasonNow')}</SectionLabel>
      <div data-see="season"><SeasonCounts {...SEASON} phone /></div>
    </div>
  </div>
}

/** A section's link, at the right of its label. */
function More({ children }: { children: ReactNode }) {
  return <span className="text-caption font-medium text-ink-2">{children}</span>
}

/** Where a thumb touches the screen. */
function Thumb() {
  return <motion.span aria-hidden="true" className="absolute left-1/2 top-1/2 -ml-5 -mt-5 size-10 rounded-full bg-you/60"
    initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }} />
}
