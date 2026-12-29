import { PositionCards } from '@/components/player/ReflectionParts'
import { useTranslation } from '@/lib/i18n'
import { POSITIONS, type Position } from '@/lib/positions'
import { Question } from './Question'

/** Before question 3, from U13 and only while the coach hasn't set the player's position: it chooses whose ideas question 3
 *  shows. It isn't saved or sent; the position is the coach's to set. */
export function WhereDoYouPlay({ picked, onPick }: { picked: Position | null; onPick: (position: Position) => void }) {
  const { t } = useTranslation()
  return <Question n={3} title={t('reflection:whereDoYouPlay')}>
    <PositionCards labelledBy="round-title" order={POSITIONS.map(p => p.value)} value={picked} onChange={onPick} />
  </Question>
}
