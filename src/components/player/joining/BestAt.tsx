import { useTranslation } from '@/lib/i18n'
import { Question } from './Question'
import { Skills } from './Skills'

/** Question 1: up to three strengths. */
export function BestAt({ young, picked, onPick }: { young: boolean; picked: string[]; onPick: (picked: string[]) => void }) {
  const { t } = useTranslation()
  return <Question n={1} young={young} title={t('reflection:bestAt')} sub={t('reflection:proudOf')}>
    <Skills kind="best" young={young} picked={picked} onPick={onPick} />
  </Question>
}
