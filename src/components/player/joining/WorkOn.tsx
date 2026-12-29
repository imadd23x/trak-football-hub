import { RadioCards } from '@/components/arc/radio-cards/radio-cards'
import { useNamed } from '@/components/player/ReflectionParts'
import { useTranslation } from '@/lib/i18n'
import type { Position } from '@/lib/positions'
import { answerWord, ideaWord, type ReflectionNext } from '@/lib/self-reflection'
import { Question } from './Question'

/** Question 3, from U13: one idea to work on. The one from the tricky thing is first, then the position's. The player reads
 *  a short line; what is kept is the ready-made objective's own title. */
export function WorkOn({ coach, position, tricky, ideas, picked, onPick }: {
  coach: string | null; position: Position; tricky: string; ideas: ReflectionNext[]; picked: string; onPick: (title: string) => void
}) {
  const { t } = useTranslation()
  const named = useNamed(coach)
  return <Question n={3} title={t('reflection:workOn')} sub={named('talkItOver')}>
    <RadioCards aria-labelledby="round-title" layout="list" value={picked || null} onValueChange={onPick}
      options={ideas.map(idea => ({ value: idea.title,
        label: <span className="whitespace-normal text-body font-semibold leading-snug">{ideaWord(idea.title)}</span>,
        description: idea.fromAnswers ? t('reflection:fromYourAnswer', { answer: answerWord(tricky) }) : t(`reflection:for${position}`) }))} />
  </Question>
}
