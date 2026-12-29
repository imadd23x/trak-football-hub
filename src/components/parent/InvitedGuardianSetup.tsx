import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { validatePassword, passwordHint } from '@/lib/password'
import { useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { forgetPasswordJustSet, passwordJustSet } from '@/lib/password-recovery'
import { createOnboardingSession } from '@/lib/onboarding-session'

/* TRAK-11 phase 4, guardian side: the guardian the academy's roster names
   follows the invitation it sent and arrives at /onboarding/parent already
   signed in, with no password and no profile. They set a password and type
   their name; provision_my_profile admits them from roster_guardians and
   claims those rows, and parent home lists the child waiting for their
   approval. The database refuses anyone the roster doesn't name; the refusal
   is shown as said. A player has their own setup (setup/PlayerSetup.tsx,
   TRAK-1052). */

export function InvitedGuardianSetup() {
  const { user, refreshProfile } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const meta = (user?.user_metadata ?? {}) as { child_first_name?: unknown; academy_name?: unknown }
  const firstName = typeof meta.child_first_name === 'string' ? meta.child_first_name.trim() : ''
  const academy = typeof meta.academy_name === 'string' ? meta.academy_name.trim() : ''

  const [step, setStep] = useState<'password' | 'profile'>(passwordJustSet(user?.id) ? 'profile' : 'password')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const savePassword = async () => {
    if (busy) return
    const weak = validatePassword(password)
    if (weak) { setProblem(weak); return }
    if (password !== confirm) { setProblem(t('signIn:passwordsDontMatch')); return }
    setBusy(true)
    setProblem(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    // TRAK-109: `same_password` means this already is their password (an
    // earlier visit or a reset set it), so carry on. A leaked-password refusal
    // is the password's fault, not the connection's.
    if (error && error.code !== 'same_password') {
      setProblem(error.code === 'weak_password' ? t('signIn:weakPassword') : t('signIn:setupPasswordFailed'))
      return
    }
    setStep('profile')
  }

  const finish = async () => {
    if (busy) return
    if (!name.trim()) { setProblem(t('signIn:setupEnterName')); return }
    setBusy(true)
    setProblem(null)
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || !sessionData.session || sessionData.session.user.id !== user?.id) {
        throw new Error('Account changed')
      }
      const account = await createOnboardingSession(sessionData.session)
      const { error } = await account.client.rpc('provision_my_profile' as never, {
        p: { role: 'parent', full_name: name.trim() },
      } as never)
      if (error) {
        setBusy(false)
        // 42501 carries the academy's own reason (not on the roster);
        // anything else is a fault, not a rule.
        setProblem(error.code === '42501' ? refusalText(error.message) : t('signIn:setupFinishFailed'))
        return
      }
      forgetPasswordJustSet()
      await refreshProfile()
      const { data: current, error: currentError } = await supabase.auth.getSession()
      if (currentError) throw currentError
      if (current.session?.user.id !== account.user.id) return
      navigate('/parent/home', { replace: true })
    } catch {
      setBusy(false)
      setProblem(t('signIn:setupFinishFailedSignIn'))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-card text-foreground">{t('signIn:welcome')}</h2>
        <p className="text-caption text-muted-foreground mt-2">
          {academy
            ? firstName ? t('signIn:guardianAddedByNamed', { academy, name: firstName }) : t('signIn:guardianAddedBy', { academy })
            : firstName ? t('signIn:guardianAddedNamed', { name: firstName }) : t('signIn:guardianAdded')}{' '}
          {step === 'password' ? t('signIn:setupChoosePassword') : t('signIn:setupCheckName')}
        </p>
      </div>

      {/* TRAK-120: real forms, so Enter submits like the button does. */}
      {step === 'password' ? (
        <form onSubmit={e => { e.preventDefault(); void savePassword() }} className="flex flex-col gap-4">
          <PasswordInput label={t('signIn:newPassword')} autoComplete="new-password" placeholder={passwordHint()}
            value={password} onChange={e => setPassword(e.target.value)} className="bg-card" />
          <PasswordInput label={t('signIn:confirmPassword')} autoComplete="new-password" placeholder={t('signIn:confirmPassword')}
            value={confirm} onChange={e => setConfirm(e.target.value)} className="bg-card" />
          {problem && <p role="alert" className="text-caption text-destructive">{problem}</p>}
          <Button type="submit" disabled={busy} className="arc w-full">{busy ? t('signIn:saving') : t('signIn:setPassword')}</Button>
        </form>
      ) : (
        <form onSubmit={e => { e.preventDefault(); void finish() }} className="flex flex-col gap-4">
          <label className="text-note text-muted-foreground" htmlFor="invited-name">{t('signIn:yourName')}</label>
          <Input id="invited-name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" className="bg-card" />
          {problem && <p role="alert" className="text-caption text-destructive">{problem}</p>}
          <Button type="submit" disabled={busy} className="arc w-full">{busy ? t('signIn:finishing') : t('signIn:finish')}</Button>
        </form>
      )}
    </div>
  )
}
