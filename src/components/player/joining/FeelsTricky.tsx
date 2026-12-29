import { useState } from 'react'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { useShown } from '@/components/player/play-it-right/round'
import { useNamed } from '@/components/player/ReflectionParts'
import { useTranslation } from '@/lib/i18n'
import { REASONS, answerWord } from '@/lib/self-reflection'
import { Choice } from './Choice'
import { Question } from './Question'
import { Skills } from './Skills'

/** Question 2: the one thing that feels tricky, never one of the strengths, and from U13 what makes it tricky, one reason
 *  or none (tick boxes, so a second tap takes it off). U12 and under answer with a parent, so it doesn't tell them that
 *  only the coach sees it. */
export function FeelsTricky({ young, coach, strengths, picked, onPick, why, onWhy }: {
  young: boolean; coach: string | null; strengths: string[]; picked: string; onPick: (picked: string) => void; why: string; onWhy: (why: string) => void
}) {
  const { t } = useTranslation()
  const named = useNamed(coach)
  // On a small phone the reasons open under the button, so the first answer brings them into view; a change of mind doesn't move the list.
  const [asked, setAsked] = useState(false)
  const reasons = useShown<HTMLDivElement>(asked, { focus: false })
  return <Question n={2} young={young} title={t('reflection:feelsTricky')} sub={young ? undefined : named('onlyYouSee')}>
    <Skills kind="tricky" young={young} picked={picked ? [picked] : []} taken={strengths} onPick={([value]) => { onPick(value); setAsked(true) }} />
    {!young && picked && <div ref={reasons}><Reveal className="grid gap-2">
      <p id="joining-why" className="m-0 text-caption font-semibold text-ink">{t('reflection:whatMakesTricky')}</p>
      <div role="group" aria-labelledby="joining-why" className="flex flex-wrap gap-2">
        {REASONS.map(reason => <Choice key={reason} type="checkbox" name="joining-why" checked={why === reason}
          onChange={event => onWhy(event.target.checked ? reason : '')}>{answerWord(reason)}</Choice>)}
      </div>
    </Reveal></div>}
  </Question>
}
