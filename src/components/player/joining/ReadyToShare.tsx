import { Lock } from 'lucide-react'
import { useNamed } from '@/components/player/ReflectionParts'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { EditIcon } from '@/components/trak/IconAction'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { usePlayerShirt } from '@/lib/player-shirt'
import { POSITION_WORD } from '@/lib/position-words'
import { youngSquad } from '@/lib/rating-areas'
import type { Joining } from '@/lib/self-reflection'
import { Question } from './Question'

export type AnswerRow = { name: string; answer: string; more?: string; onEdit: () => void }

/** TRAK-1046 (Player onboarding 2/11): the last look before Send, the player's own card with the three answers on it. A
 *  pencil opens that question again. U12 and under answer with a parent, so it doesn't tell them that only the coach reads it.
 *  `decided`: they answered the match moment, which isn't among the answers (TRAK-1048). */
export function ReadyToShare({ joining, rows, decided, sending }: { joining: Joining; rows: AnswerRow[]; decided: boolean; sending: boolean }) {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const named = useNamed(joining.coach)
  const young = youngSquad(joining.squad)
  const shirt = usePlayerShirt(user?.id).data?.shirt
  const squad = [useFamilyAcademy('player')?.name?.trim(), joining.squad].filter(Boolean).join(' ')
  const name = profile?.full_name?.trim()
  return <Question young={young} title={t('reflection:ready')} sub={[!young && named('onlyYouRead'), t('reflection:editAnything')].filter(Boolean).join(' ')}>
    <div className="overflow-hidden rounded-2xl">
      <div className="flex items-center gap-3 bg-you px-5 py-4 text-on-you">
        {shirt != null && <span aria-hidden="true" className="grid size-11 flex-none place-items-center rounded-xl bg-on-you font-kit kit-row leading-none text-you">{shirt}</span>}
        <div className="min-w-0">
          {name && <p className="m-0 text-body font-semibold leading-snug">{name}</p>}
          <p className="m-0 text-caption">{[joining.position && t(POSITION_WORD[joining.position]), squad].filter(Boolean).join(', ')}</p>
        </div>
      </div>
      <ul className="m-0 list-none divide-y divide-line rounded-b-2xl border border-t-0 border-line bg-surface p-0">
        {rows.map(({ name, answer, more, onEdit }) => <li key={name} className="flex items-center gap-3 py-3 pl-5 pr-2">
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="m-0 text-caption text-ink-2">{name}</p>
            <p className="m-0 text-body font-semibold leading-snug text-ink">{answer}</p>
            {more && <p className="m-0 text-caption text-ink-2">{more}</p>}
          </div>
          <EditIcon label={t('reflection:editAnswer', { what: name })} onClick={onEdit} disabled={sending} />
        </li>)}
      </ul>
    </div>
    {decided && <p className="m-0 flex items-center gap-2 text-caption text-ink-2"><Lock size={16} aria-hidden="true" className="flex-none" />{t('reflection:decisionPrivate')}</p>}
  </Question>
}
