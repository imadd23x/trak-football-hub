import { RESULT_COLOURS } from '@/lib/fixed-colours'
import { useTranslation } from '@/lib/i18n'

const WORD = { W: 'coachMatches:outcomeWon', D: 'coachMatches:outcomeDrew', L: 'coachMatches:outcomeLost' } as const

/** TRAK-989: a win, a draw or a loss as one mark on every role: a small square with its letter, read as its word. */
export function ResultMark({ letter }: { letter: keyof typeof WORD }) {
  const { t } = useTranslation()
  return <span role="img" aria-label={t(WORD[letter])} className="grid size-7 flex-none place-items-center rounded-md text-meta font-semibold" style={RESULT_COLOURS[letter]}>
    <span aria-hidden="true">{t(`common:letter_${letter}`)}</span>
  </span>
}
