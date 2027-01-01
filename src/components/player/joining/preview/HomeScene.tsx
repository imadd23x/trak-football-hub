import type { ReactNode } from 'react'
import { format, parseISO } from 'date-fns'
import { Bell, TrafficCone } from 'lucide-react'
import { motion } from 'motion/react'
import { Button } from '@/components/arc/button/button'
import { motionTokens } from '@/components/arc/lib/motion-tokens'
import { EventHeroLook, HERO_PILL } from '@/components/player/EventPopUpLook'
import { Mark, PhotoCard, photoDay, TO_DO, ToDoLabel, ToDoRow } from '@/components/player/FromCoach'
import { ObjectiveLook, SeasonCounts } from '@/components/player/HomeLook'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { IconButton, SectionLabel } from '@/components/trak/standard'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { matchTitle } from '@/lib/player-matches'
import { drillName } from '@/lib/training/library/homework'
import type { Beat, Press } from './beats'
import { OWN, REPORT_DAY, sampleMatch, samplePlayed, SEASON, SHIRT } from './sample'

/** Home as its player sees it (HomeLook): who they are, the bell, the next match with its Game plan, what the coach sent,
 *  the objectives and the season. `tapped`: the button a thumb is on. */
export function HomeScene({ tapped, did, up }: { tapped?: Beat['see'] } & Pick<Beat, 'did' | 'up'>) {
  const { t } = useTranslation()
  const match = sampleMatch(), played = samplePlayed(), player = t('reflection:previewPlayer')
  const away = t('common:inDays', { count: 4 })
  const button = (name: Press, look: string, children: ReactNode) => <span className={`relative ${look}`}>
    {children}{tapped === name && <Thumb />}
  </span>
  return <div className="grid gap-6 px-4 pb-6">
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ShirtBadge shirt={SHIRT} name={player} />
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
    <div data-part="coach" className="grid gap-6">
      <div className="grid gap-3">
        <ToDoLabel done={0} total={1} />
        <ul className={TO_DO}>
          <li data-see="homework"><ToDoRow picture={<Mark icon={TrafficCone} />} name={drillName('wall-passes')} line={t('common:homeworkWeekLine', { done: did ? 2 : 1, times: 3 })}>
            {button('homework', 'inline-flex', <Button size="sm">{t('common:taskDone')}</Button>)}
          </ToDoRow></li>
        </ul>
      </div>
      <div className="grid gap-3">
        <SectionLabel>{t('common:coachsEvaluation')}</SectionLabel>
        <div data-see="evaluation">{button('evaluation', 'block', <PhotoCard figure={`${played.our_score}–${played.their_score}`} words={matchTitle(played)} />)}</div>
      </div>
      <div data-see="report">{button('report', 'block', <PhotoCard figure={photoDay(REPORT_DAY)} words={t('common:yourNewReport')} />)}</div>
    </div>
    <div data-part="working" className="grid gap-3">
      <SectionLabel action={<More>{t('nav:development')}</More>}>{t('common:workingOnNow')}</SectionLabel>
      <ul data-see="objectives" className={TO_DO}>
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
