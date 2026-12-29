import { useState } from 'react'
import { Textarea } from '@/components/arc/textarea/textarea'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { useShown } from '@/components/player/play-it-right/round'
import { useNamed } from '@/components/player/ReflectionParts'
import { useTranslation } from '@/lib/i18n'
import { Question } from './Question'
import { Skills } from './Skills'

/** Question 2: the one thing that feels tricky, never one of the strengths, and from U13 what makes it tricky. U12 and
 *  under answer with a parent, so it doesn't tell them that only the coach sees it. */
export function FeelsTricky({ young, coach, strengths, picked, onPick, why, onWhy }: {
  young: boolean; coach: string | null; strengths: string[]; picked: string; onPick: (picked: string) => void; why: string; onWhy: (why: string) => void
}) {
  const { t } = useTranslation()
  const named = useNamed(coach)
  // On a small phone the field opens under the button, so the first answer brings it into view; a change of mind doesn't move the list.
  const [asked, setAsked] = useState(false)
  const field = useShown<HTMLDivElement>(asked, { focus: false })
  return <Question n={2} young={young} title={t('reflection:feelsTricky')} sub={young ? undefined : named('onlyYouSee')}>
    <Skills kind="tricky" young={young} picked={picked ? [picked] : []} taken={strengths} onPick={([value]) => { onPick(value); setAsked(true) }} />
    {!young && picked && <div ref={field}><Reveal>
      <Textarea label={t('reflection:whatMakesTricky')} maxLength={280} rows={3} value={why} onChange={event => onWhy(event.target.value)} />
    </Reveal></div>}
  </Question>
}
