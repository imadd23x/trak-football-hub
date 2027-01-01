import type { ReactNode } from 'react'
import { Button } from '@/components/arc/button/button'
import { Question } from '@/components/player/joining/Question'
import { Foot, LessonBody } from '@/components/player/play-it-right/LessonScreen'
import { Reveal } from '@/components/player/play-it-right/Reveal'
import { useTranslation } from '@/lib/i18n'

/** What every step knows. `name`: the academy's name for the player; undefined while it's read, null with none. */
export type StepProps = { name: string | null | undefined; busy: boolean; problem: string }

const FORM = 'player-setup'

/** One screen of the setup: a real form (TRAK-120), so Enter sends it as its button does, with why it couldn't go on over
 *  the button. */
export function SetupStep({ title, sub, button, busy, problem, disabled, onSubmit, children }: Omit<StepProps, 'name'> & {
  title: string; sub?: string; button: string; disabled?: boolean; onSubmit: () => void; children?: ReactNode
}) {
  const { t } = useTranslation()
  return <>
    <LessonBody>
      <Reveal>
        <form id={FORM} noValidate className="grid gap-5" onSubmit={event => { event.preventDefault(); if (!busy && !disabled) onSubmit() }}>
          <Question over={t('signIn:playerSetup')} title={title} sub={sub}>{children}</Question>
        </form>
      </Reveal>
    </LessonBody>
    <Foot><div className="pine-buttons grid gap-2">
      {problem && <p role="alert" className="m-0 text-caption text-danger">{problem}</p>}
      <Button type="submit" form={FORM} size="lg" loading={busy} disabled={disabled}>{button}</Button>
    </div></Foot>
  </>
}

/** "You're added as Alexia Putellas.", so a wrong name is seen on day one. Its line is there before the name is. */
export function AddedAs({ name }: Pick<StepProps, 'name'>) {
  const { t } = useTranslation()
  return <p className={`m-0 text-body leading-snug text-ink ${name ? '' : 'invisible'}`}>{t('signIn:addedAs', { name: name ?? '' })}</p>
}
