import { useId, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { Ask } from '@/components/player/play-it-right/parts'
import { BODY, answerShape, toTitle, useShown, useShuffled } from '@/components/player/play-it-right/round'
import { RowButton, TextButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { MOMENT_PITCHES, type Decision, type MomentKey } from '@/lib/match-moments'
import { MomentPitch } from './MomentPitch'
import { Question } from './Question'

const CHOICES: Decision[] = ['good', 'other']
/** Around it: on the smallest phone everything down to both choices is on the screen (the title takes `text-card`'s size, the question
 *  the answers'). */
export const MOMENT_ROOM = 'grid gap-5 [@media(max-height:700px)]:gap-3 [@media(max-height:600px)]:[--size-title:20px]'

/** TRAK-1048 (Player onboarding 4/11): the idea they chose, as one moment in a match. Two choices; either one says why, and
 *  can be tried again. It is only for the player: the choice stays on this screen, and Continue doesn't wait for it. */
export function MatchMoment({ moment, title, decision, onDecide }: {
  moment: MomentKey; title: string; decision: Decision | null; onDecide: (decision: Decision | null) => void
}) {
  const { t } = useTranslation()
  const words = t(`moments:${moment}`, { returnObjects: true })
  const order = useShuffled(CHOICES.length)
  const id = useId()
  // The answer takes the focus when it is given here, not when the player comes back to it.
  const [now, setNow] = useState(false)
  const outcome = useShown<HTMLDivElement>(now)
  const decide = (choice: Decision | null) => { onDecide(choice); setNow(!!choice); if (!choice) toTitle() }
  return <Question over={t('reflection:matchMoment')} title={title}>
    <MomentPitch pitch={MOMENT_PITCHES[moment]} answered={!!decision} choices />
    {!decision ? <>
      <Ask className="[@media(max-height:600px)]:text-body">{words.ask}</Ask>
      <ul aria-label={words.ask} className="m-0 grid list-none gap-2 p-0">
        {order.map((choice, i) => <li key={choice}>
          <RowButton onClick={() => decide(CHOICES[choice])} className={`${answerShape()} flex items-center gap-4 border-line font-semibold hover:bg-raised active:bg-raised [@media(max-height:700px)]:py-2`}>
            <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-raised text-caption">{'AB'[i]}</span>
            {words[CHOICES[choice]]}</RowButton></li>)}
      </ul>
    </> : <Reveal>
      <div ref={outcome} tabIndex={-1} role="group" aria-labelledby={`${id}-said`} aria-describedby={`${id}-why`} className="grid justify-items-start gap-2 focus:outline-none">
        <p className="m-0 text-caption text-ink-2">{t('reflection:youChose', { choice: words[decision] })}</p>
        <p id={`${id}-said`} className="m-0 text-card font-semibold text-ink">{t(decision === 'good' ? 'reflection:goodChoice' : 'reflection:otherChoice')}</p>
        <p id={`${id}-why`} className={BODY}>{words.why}</p>
        <TextButton onClick={() => decide(null)} className="flex min-h-11 items-center gap-2 text-caption"><RotateCcw size={16} aria-hidden="true" />{t('playItRight:tryAgain')}</TextButton>
      </div>
    </Reveal>}
  </Question>
}
