import { useId, useRef, useState } from 'react'
import { PasswordInput } from '@/components/ui/password-input'
import { useTranslation } from '@/lib/i18n'
import { validatePassword } from '@/lib/password'
import { AddedAs, SetupStep, type StepProps } from './SetupStep'

type Wrong = { box: 'new' | 'again'; why: string }

/** `onSave` says why the password itself was refused, if it was (one from a known leak). */
export function SetPassword({ name, email, onSave, ...step }: StepProps & { email?: string; onSave: (password: string) => Promise<string> }) {
  const { t } = useTranslation()
  const id = useId()
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [wrong, setWrong] = useState<Wrong | null>(null)
  const boxes = { new: useRef<HTMLInputElement>(null), again: useRef<HTMLInputElement>(null) }
  const refuse = (box: Wrong['box'], why: string) => { setWrong({ box, why }); boxes[box].current?.focus() }

  const save = async () => {
    const weak = validatePassword(password)
    if (weak) return refuse('new', weak)
    if (password !== again) return refuse('again', t('signIn:passwordsDontMatch'))
    const refused = await onSave(password)
    if (refused) refuse('new', refused)
  }
  /** A box's line: what's wrong with it, or what to know first. */
  const line = (box: Wrong['box'], rule?: string) => {
    const why = wrong?.box === box && wrong.why
    return (why || rule) && <p id={`${id}-${box}-line`} role={why ? 'alert' : undefined} className={`m-0 text-caption ${why ? 'text-danger' : 'text-ink-2'}`}>{why || rule}</p>
  }
  const box = (which: Wrong['box'], label: string, value: string, change: (value: string) => void, rule?: string) => <div className="grid gap-2">
    <label htmlFor={`${id}-${which}`} className="text-caption font-semibold text-ink">{label}</label>
    <PasswordInput ref={boxes[which]} id={`${id}-${which}`} label={label} autoComplete="new-password" value={value}
      aria-invalid={wrong?.box === which || undefined} aria-describedby={`${id}-${which}-line`}
      onChange={event => { change(event.target.value); setWrong(null) }} className="rounded-xl bg-surface" />
    {line(which, rule)}
  </div>

  return <SetupStep {...step} title={t('signIn:setAPassword')} sub={t('signIn:passwordWhy')} button={t('signIn:setPassword')} onSubmit={() => { void save() }}>
    <AddedAs name={name} />
    {/* So the phone's password list keeps the password with the address they sign in with. */}
    <input type="text" autoComplete="username" value={email ?? ''} readOnly tabIndex={-1} aria-hidden="true" className="sr-only" />
    {box('new', t('signIn:newPassword'), password, setPassword, t('signIn:passwordRule'))}
    {box('again', t('signIn:confirmPassword'), again, setAgain)}
  </SetupStep>
}

/** The password is saved and the setup isn't finished: it couldn't be, they left before it was, or they have just reset it. */
export function PasswordIsSet({ name, onFinish, ...step }: StepProps & { onFinish: () => void }) {
  const { t } = useTranslation()
  return <SetupStep {...step} title={t('signIn:passwordIsSet')} button={t(step.problem ? 'signIn:setupTryAgain' : 'signIn:finishSetup')} onSubmit={onFinish}>
    <AddedAs name={name} />
  </SetupStep>
}
