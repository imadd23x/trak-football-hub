import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import { POSITIONS } from '@/lib/constants'
import { validatePassword, passwordHint } from '@/lib/password'
import { isGuardianCreatedChild } from '@/lib/child-login'
import { useTranslation } from '@/lib/i18n'
import { refusalText } from '@/lib/refusal-words'
import { forgetPasswordJustSet, passwordJustSet } from '@/lib/password-recovery'
import { createOnboardingSession } from '@/lib/onboarding-session'

/* TRAK-11 phase 4, player side: a rostered child follows the invitation the
   academy's roster sent and arrives here already signed in, with no password
   and no profile. They set a password and confirm their name;
   provision_my_profile admits them from the roster, which supplies their date
   of birth, academy and age group (J1, TRAK-54). They never name a guardian
   (G2). The database refuses anyone the roster doesn't name, and (phase 2) an
   under-18 whose guardian hasn't approved; either refusal is shown as said.

   The guardian the roster names arrives the same way at /onboarding/parent
   (role 'parent'): the same password step, then just their name;
   provision_my_profile admits them from roster_guardians and claims those
   rows, and parent home lists the child waiting for their approval. */

export function InvitedPlayerSetup({ role = 'player' }: { role?: 'player' | 'parent' }) {
  const guardian = role === 'parent'
  const { user, refreshProfile } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const meta = (user?.user_metadata ?? {}) as { child_first_name?: unknown; academy_name?: unknown }
  const firstName = typeof meta.child_first_name === 'string' ? meta.child_first_name.trim() : ''
  const academy = typeof meta.academy_name === 'string' ? meta.academy_name.trim() : ''
  const guardianCreated = !guardian && isGuardianCreatedChild(user)

  const [step, setStep] = useState<'password' | 'profile'>(guardianCreated || passwordJustSet(user?.id) ? 'profile' : 'password')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  // A guardian types their own name. A child's name is the academy's roster
  // name: the database saves it, so the child is never asked (TRAK-103).
  const [name, setName] = useState('')
  const [position, setPosition] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // TRAK-103: the academy's name for this child, shown so a wrong one is
  // caught on day one. A failed read just leaves it out; it never blocks setup.
  const [rosterName, setRosterName] = useState<string | null>(null)
  useEffect(() => {
    if (guardian || !user?.id) return
    let current = true
    void supabase.rpc('my_roster_name' as never).then(({ data, error }) => {
      const name: unknown = data  // the generated types predate this function
      if (current && !error && typeof name === 'string' && name.trim()) setRosterName(name.trim())
    }, () => { /* unavailable: setup goes on without it */ })
    return () => { current = false }
  }, [guardian, user?.id])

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
    if (guardian && !name.trim()) { setProblem(t('signIn:setupEnterName')); return }
    setBusy(true)
    setProblem(null)
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || !sessionData.session || sessionData.session.user.id !== user?.id) {
        throw new Error('Account changed')
      }
      const account = await createOnboardingSession(sessionData.session)
      const { error } = await account.client.rpc('provision_my_profile' as never, {
        p: guardian
          ? { role: 'parent', full_name: name.trim() }
          : { role: 'player', player_details: position ? { position } : {} },
      } as never)
      if (error) {
        setBusy(false)
        // 42501 carries the academy's own reason (not on the roster, or waiting
        // for a guardian's approval); anything else is a fault, not a rule.
        setProblem(error.code === '42501' ? refusalText(error.message) : t('signIn:setupFinishFailed'))
        return
      }
      forgetPasswordJustSet()
      await refreshProfile()
      const { data: current, error: currentError } = await supabase.auth.getSession()
      if (currentError) throw currentError
      if (current.session?.user.id !== account.user.id) return
      navigate(guardian ? '/parent/home' : '/player/home', { replace: true })
    } catch {
      setBusy(false)
      setProblem(t('signIn:setupFinishFailedSignIn'))
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-card text-foreground">{!guardian && firstName ? t('signIn:welcomeName', { name: firstName }) : t('signIn:welcome')}</h2>
        <p className="text-caption text-muted-foreground mt-2">
          {guardian
            ? academy
              ? firstName ? t('signIn:guardianAddedByNamed', { academy, name: firstName }) : t('signIn:guardianAddedBy', { academy })
              : firstName ? t('signIn:guardianAddedNamed', { name: firstName }) : t('signIn:guardianAdded')
            : academy ? t('signIn:playerAddedBy', { academy }) : t('signIn:playerAdded')}{' '}
          {step === 'password' ? t('signIn:setupChoosePassword')
            : guardian ? t('signIn:setupCheckName') : t('signIn:setupLastStep')}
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
          {guardian && <>
            <label className="text-note text-muted-foreground" htmlFor="invited-name">{t('signIn:yourName')}</label>
            <Input id="invited-name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" className="bg-card" />
          </>}
          {!guardian && <>
            <label className="text-note text-muted-foreground" htmlFor="invited-position">{t('signIn:positionOptional')}</label>
            <select id="invited-position" value={position} onChange={e => setPosition(e.target.value)}
              className="w-full appearance-none bg-card border border-border rounded-xl px-4 py-3 text-caption text-foreground">
              <option value="">{t('signIn:chooseLater')}</option>
              {POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
            {rosterName ? <>
              <p className="text-caption text-foreground">{t('signIn:addedAs', { name: rosterName })}</p>
              <p className="text-note text-muted-foreground">{t('signIn:academyHasDob')}</p>
            </> : <p className="text-note text-muted-foreground">{t('signIn:academyHasAll')}</p>}
          </>}
          {problem && <p role="alert" className="text-caption text-destructive">{problem}</p>}
          <Button type="submit" disabled={busy} className="arc w-full">{busy ? t('signIn:finishing') : t('signIn:finish')}</Button>
        </form>
      )}
    </div>
  )
}
