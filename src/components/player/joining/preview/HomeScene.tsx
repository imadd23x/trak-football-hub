import { format, parseISO } from 'date-fns'
import { Bell } from 'lucide-react'
import { motion } from 'motion/react'
import { Button } from '@/components/arc/button/button'
import { motionTokens } from '@/components/arc/lib/motion-tokens'
import { EventHeroLook, HERO_PILL } from '@/components/player/EventPopUpLook'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { IconButton } from '@/components/trak/standard'
import { dateLocale, useTranslation } from '@/lib/i18n'
import type { Sheet } from './beats'
import { OWN, sampleMatch } from './sample'

/** Home as its player sees it (HomeLook): who they are, the bell, and the next match with its Game plan. `tapped`: the
 *  button a thumb is on. */
export function HomeScene({ tapped }: { tapped?: Sheet }) {
  const { t } = useTranslation()
  const match = sampleMatch(), player = t('reflection:previewPlayer')
  const away = t('common:inDays', { count: 4 })
  return <div className="grid gap-4 px-4 pb-6">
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
      <span data-see="plan" className={`relative ${HERO_PILL}`}>
        {t('coachHome:gamePlan')}
        {tapped === 'plan' && <Thumb />}
      </span>
      <Button variant="danger" size="sm" data-cant-make-it="">{t('family:cantMakeIt_you')}</Button>
    </EventHeroLook>
  </div>
}

/** Where a thumb touches the screen. */
function Thumb() {
  return <motion.span aria-hidden="true" className="absolute left-1/2 top-1/2 -ml-5 -mt-5 size-10 rounded-full bg-you/60"
    initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }} />
}
