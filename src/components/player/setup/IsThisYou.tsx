import { useEffect, useId, useRef, useState } from 'react'
import { Lock } from 'lucide-react'
import { Select } from '@/components/arc/select/select'
import { BoneText } from '@/components/trak/Outline'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { SectionCard, TextButton } from '@/components/trak/standard'
import { useTranslation } from '@/lib/i18n'
import { POSITION_WORD } from '@/lib/position-words'
import { POSITIONS } from '@/lib/positions'
import { SetupStep, type StepProps } from './SetupStep'

const LATER = 'later'

/** A player whose guardian made their login: is the academy's name for them right, and, if they like, where they play. Only
 *  the academy changes a name (TRAK-103), so a wrong one stops here. */
export function IsThisYou({ name, onFinish, ...step }: StepProps & { onFinish: (position?: string) => void }) {
  const { t } = useTranslation()
  const help = useId()
  const [position, setPosition] = useState(LATER)
  const [notMe, setNotMe] = useState(false)
  const stop = useRef<HTMLParagraphElement>(null)
  // On a short phone it opens under the button, which has just stopped working.
  useEffect(() => { if (notMe) stop.current?.scrollIntoView({ block: 'nearest' }) }, [notMe])
  const unread = name === null
  return <SetupStep {...step} title={t(unread ? 'signIn:setupLastStep' : 'signIn:isThisYou')} sub={unread ? undefined : t('signIn:checkYourName')}
    button={t(step.problem ? 'signIn:setupTryAgain' : 'signIn:finishSetup')} disabled={notMe} onSubmit={() => onFinish(position === LATER ? undefined : position)}>
    {unread ? <p className="m-0 text-body leading-snug text-ink-2">{t('signIn:academyHasAll')}</p> : <SectionCard as="div">
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          <PlayerFace name={name ?? ''} size="lg" />
          <p className="m-0 min-w-0 text-heading font-semibold text-ink">{name ?? <BoneText className="w-32 text-heading" />}</p>
        </div>
        <p className="m-0 text-caption text-ink-2">{t('signIn:academyHasDob')}</p>
      </div>
    </SectionCard>}
    <Select label={t('signIn:positionOptional')} value={position} onValueChange={setPosition}
      options={[{ value: LATER, label: t('signIn:chooseLater') }, ...POSITIONS.map(({ value }) => ({ value, label: t(POSITION_WORD[value]) }))]} />
    {!unread && <div className="grid justify-items-start gap-1">
      <TextButton onClick={() => setNotMe(!notMe)} aria-expanded={notMe} aria-controls={help} className="inline-flex min-h-11 items-center gap-2 text-body">
        <Lock size={16} aria-hidden="true" />{t('signIn:notMyName')}
      </TextButton>
      <p ref={stop} id={help} hidden={!notMe} className="m-0 text-caption text-ink-2">{t('signIn:notMyNameHelp')}</p>
    </div>}
  </SetupStep>
}
