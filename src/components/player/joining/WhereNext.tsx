import { NEXT_POSITIONS, PositionCards } from '@/components/player/ReflectionParts'
import { useTranslation } from '@/lib/i18n'
import type { Position } from '@/lib/positions'
import { Question } from './Question'

/** Question 3, U12 and under: where they want to play next. */
export function WhereNext({ picked, onPick }: { picked: Position | null; onPick: (position: Position) => void }) {
  const { t } = useTranslation()
  return <Question n={3} young title={t('reflection:whereNext')}>
    <PositionCards labelledBy="round-title" order={NEXT_POSITIONS} value={picked} onChange={onPick} />
  </Question>
}
