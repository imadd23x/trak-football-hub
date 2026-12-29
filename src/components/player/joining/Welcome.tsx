import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { ArrowRight } from 'lucide-react'
import { Avatar } from '@/components/arc/avatar/avatar'
import { Button } from '@/components/arc/button/button'
import { toTitle } from '@/components/player/play-it-right/round'
import { useNamed } from '@/components/player/ReflectionParts'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { TextButton } from '@/components/trak/standard'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { useUpcomingEvents, type PlayerEvent } from '@/lib/player-events'
import { youngSquad } from '@/lib/rating-areas'
import type { Joining } from '@/lib/self-reflection'
import { WelcomeShell } from './WelcomeShell'

/** On its own, so the words and the buttons don't wait for it. If it can't load they are all there is: the phone stays empty. */
const Preview = lazy<ComponentType>(() => import('./preview/Preview').catch(() => ({ default: () => null })))

type Props = {
  /** At sign-up, the language (WelcomeShell). */
  top?: ReactNode
  /** Null with none to name (a login a guardian made, at sign-up): no line for it. */
  academy?: { name: string; logo_url?: string | null } | null
  squad?: string
  /** First name. */
  name?: string
  coach?: string | null
  /** The next training's day, e.g. "Tuesday"; null with none near, undefined while it's being read. */
  training?: string | null
  onStart: () => void
  onLater: () => void
}

/** TRAK-1050 (Player onboarding 6/11, index TRAK-1044; first built in TRAK-832): the welcome to a squad: what Trak is for,
 *  playing on a phone, and what three answers give the player. Only the two buttons are always known: at sign-up there is no
 *  coach, squad or training yet. No jersey and no badge here (Imad, 28 Dec). */
export function Welcome({ top, academy, squad, name, coach, training, onStart, onLater }: Props) {
  const { t } = useTranslation()
  // U12 and under choose where to play next: no move, and no focus to find.
  const young = youngSquad(squad)
  const forCoach = useNamed(coach)('threeFor'), title = useNamed(name)('welcome')
  useEffect(toTitle, [])
  return <WelcomeShell top={top} phone={<Suspense fallback={null}><Preview /></Suspense>}>
    <div className="pine-buttons grid gap-5">
      <div className="grid justify-items-center gap-3 text-center laptop:justify-items-start laptop:text-left">
        {(squad || academy !== null) && <p className="m-0 flex min-h-7 items-center gap-2 text-caption text-ink-2">
          {academy?.logo_url && <Avatar name={academy.name} src={academy.logo_url} size="sm" aria-hidden="true" />}
          {[academy?.name.trim(), squad].filter(Boolean).join(', ')}
        </p>}
        {/* The id toTitle() looks for. */}
        <h2 id="round-title" tabIndex={-1} className="m-0 max-w-[16ch] text-balance text-title font-medium text-ink focus:outline-none">{title}</h2>
        <p className="m-0 max-w-[34ch] text-pretty text-body leading-snug text-ink-2">
          {forCoach}{!young && <> <span className={training === undefined ? 'invisible' : undefined}>
            {training ? t('reflection:oneMove', { day: training }) : t('reflection:oneMoveNext')}</span></>}
        </p>
      </div>
      <div className="grid gap-1">
        <Button size="lg" onClick={onStart}>{t(young ? 'reflection:start' : 'reflection:findMyFocus')}<ArrowRight size={18} aria-hidden="true" /></Button>
        <TextButton onClick={onLater} className="min-h-11 text-body">{t('reflection:maybeLater')}</TextButton>
      </div>
    </div>
  </WelcomeShell>
}

/** The welcome of a player who has an account and joined a squad. */
export function JoiningWelcome({ joining, onStart, onLater }: { joining: Joining; onStart: () => void; onLater: () => void }) {
  const { user, profile } = useAuth()
  const events = useUpcomingEvents(user?.id ?? '')
  return <Welcome academy={useFamilyAcademy('player')} squad={joining.squad} name={profile?.full_name?.trim().split(/\s+/)[0]} coach={joining.coach}
    training={useTrainingDay(events.isPending ? undefined : events.data ?? [])} onStart={onStart} onLater={onLater} />
}

/** "Tuesday", for the next training one to six days away: today's may be over, and from a week on the day's name is another
 *  week's too. */
function useTrainingDay(events: PlayerEvent[] | undefined) {
  const { t } = useTranslation()
  if (!events) return undefined
  const next = events.find(event => event.kind === 'training' && event.status !== 'cancelled')
  const away = next ? differenceInCalendarDays(parseISO(next.date), new Date()) : 0
  return next && away >= 1 && away <= 6 ? t(`seasonPlan:onDay_${parseISO(next.date).getDay()}` as 'seasonPlan:onDay_0') : null
}
