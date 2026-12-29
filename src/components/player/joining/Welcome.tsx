import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { FirstBadge } from '@/components/player/Badges'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { CARD_EDGE } from '@/components/trak/standard'
import { useAuth } from '@/contexts/AuthContext'
import { markOpened } from '@/lib/games/news'
import { useTranslation } from '@/lib/i18n'
import { youngSquad } from '@/lib/rating-areas'
import type { Joining } from '@/lib/self-reflection'

const HOME = '/player/home'

/** TRAK-832: the welcome to a squad, its first time: the coach's three questions, Start, and Later back to Home. */
export function Welcome({ joining, onStart }: { joining: Joining; onStart: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const first = profile?.full_name?.trim().split(/\s+/)[0]
  // "Crescent Park U16": the academy's name, read as the side menu reads it.
  const squad = [useFamilyAcademy('player')?.name?.trim(), joining.squad].filter(Boolean).join(' ')
  const questions = ['reflection:bestAt', 'reflection:feelsTricky', youngSquad(joining.squad) ? 'reflection:whereNext' : 'reflection:workOn'] as const
  useEffect(() => { if (user) markOpened(user.id, user.id, 'welcome', joining.squadPlayerId) }, [user, joining.squadPlayerId])
  return <div className="grid gap-6">
    <FirstBadge />
    <h1 className="m-0 py-6 text-center font-kit kit-card leading-none text-ink">
      {first ? t('reflection:welcome', { squad, name: first }) : t('reflection:welcomeSquad', { squad })}
    </h1>
    <section aria-labelledby="joining-questions" className={CARD_EDGE}>
      <h2 id="joining-questions" className="m-0 px-5 pb-2 pt-4 text-caption font-normal text-ink-3">
        {joining.coach ? t('reflection:wantsToKnow', { name: joining.coach }) : t('reflection:wantsToKnowUnnamed')}
      </h2>
      <ol className="m-0 list-none divide-y divide-line p-0">
        {questions.map((key, i) => <li key={key} className="flex items-center gap-3 px-5 py-4">
          <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-full bg-raised text-caption font-semibold text-ink-2">{i + 1}</span>
          <span className="text-body font-medium text-ink">{t(key)}</span>
        </li>)}
      </ol>
    </section>
    <div className="grid gap-2">
      <Button onClick={onStart}>{t('reflection:start')}</Button>
      <Button variant="ghost" onClick={() => navigate(HOME, { replace: true })}>{t('reflection:later')}</Button>
    </div>
  </div>
}
