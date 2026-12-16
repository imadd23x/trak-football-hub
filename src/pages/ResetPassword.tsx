import { useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { passwordRecovery } from '@/integrations/supabase/client'
import { recoveryText } from '@/lib/password-recovery'
import { toast } from 'sonner'
import { Eye, EyeOff } from 'lucide-react'
import { validatePassword } from '@/lib/password'
import { useTranslation } from '@/lib/i18n'
import { Button } from '@/components/arc/button/button'

export default function ResetPassword() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [password, setPassword]     = useState('')
  const [confirm, setConfirm]       = useState('')
  const [showPw, setShowPw]         = useState(false)
  const recovery = useSyncExternalStore(passwordRecovery.subscribe, passwordRecovery.getSnapshot)
  const loading = recovery.status === 'saving'
  const ready = recovery.status === 'ready' || loading
  const message = recoveryText(recovery.message)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const pwError = validatePassword(password)
    if (pwError) {
      toast.error(pwError)
      return
    }
    if (password !== confirm) {
      toast.error(t('signIn:passwordsDontMatch'))
      return
    }
    if (await passwordRecovery.updatePassword(password)) {
      setPassword('')
      setConfirm('')
      toast.success(t('signIn:passwordUpdated'))
    }
  }

  return (
    <div
      className="app-container flex flex-col items-center justify-center min-h-screen px-6"
      style={{ background: 'rgb(var(--t-ground))' }}
    >
      {/* Wordmark */}
      <div className="text-center mb-10">
        <h1
          className="text-[60px] leading-none text-ink"
          style={{ fontFamily: 'var(--t-font)', fontWeight: 300, letterSpacing: '-0.04em' }}
        >
          TRAK
        </h1>
        <p
          className="text-brand italic mt-1 tracking-[0.14em]"
          style={{ fontFamily: 'var(--t-font)', fontSize: 15 }}
        >
          football
        </p>
      </div>

      <div className="w-full">
        <h2
          className="text-ink text-[22px] mb-1"
          style={{ fontFamily: 'var(--t-font)', fontWeight: 300 }}
        >
          {t('signIn:resetTitle')}
        </h2>
        <p
          className="text-ink-3 text-[12px] mb-7"
          style={{ fontFamily: 'var(--t-font)' }}
        >
          {t('signIn:resetRule')}
        </p>

        {!ready ? (
          <div className="text-center py-8">
            <p role={recovery.status === 'invalid' ? 'alert' : recovery.status === 'verifying' ? undefined : 'status'} className="text-ink-2 text-sm" style={{ fontFamily: 'var(--t-font)' }}>
              {message || t('signIn:resetVerifying')}
            </p>
            {recovery.status !== 'verifying' && (
              <button type="button" onClick={() => navigate('/')} className="min-h-11 mt-5 px-5 text-brand text-sm underline underline-offset-4">
                {recovery.status === 'complete' ? t('signIn:continueToTrak') : t('signIn:returnToTrak')}
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">

            {message && <p role="alert" className="text-ink-2 text-sm">{message}</p>}

            {/* New password */}
            <div className="relative">
              <FloatingInput
                type={showPw ? 'text' : 'password'}
                id="new-password"
                label={t('signIn:newPassword')}
                value={password}
                onChange={setPassword}
              />
              <button
                type="button"
                onClick={() => setShowPw(v => !v)}
                className="absolute right-1 min-w-11 min-h-11 flex items-center justify-center top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink-2 transition-colors"
                aria-label={showPw ? t('signIn:hidePassword') : t('signIn:showPassword')}
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {/* Confirm password */}
            <FloatingInput
              type={showPw ? 'text' : 'password'}
              id="confirm-password"
              label={t('signIn:confirmPassword')}
              value={confirm}
              onChange={setConfirm}
            />

            <Button type="submit" disabled={loading} className="arc mt-2 w-full">
              {loading ? t('signIn:updating') : t('signIn:updatePassword')}
            </Button>

          </form>
        )}
      </div>
    </div>
  )
}

function FloatingInput({
  type, id, label, value, onChange,
}: {
  type: string
  /** Fixed, so the field keeps its id whatever the language showing (TRAK-410). */
  id: string
  label: string
  value: string
  onChange: (v: string) => void
}) {
  const [focused, setFocused] = useState(false)

  return (
    <div className="relative">
      <label
        htmlFor={id}
        className="absolute left-4 transition-all pointer-events-none"
        style={{
          fontFamily: 'var(--t-font)',
          fontSize: focused || value ? 12 : 14,
          top: focused || value ? 8 : '50%',
          transform: focused || value ? 'none' : 'translateY(-50%)',
          color: focused ? 'rgb(var(--t-brand))' : 'rgb(var(--t-ink-3))',
          fontWeight: focused || value ? 500 : 400,
        }}
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        required
        autoComplete="new-password"
        // TRAK-857: the standard's text box, a 3:1 edge (line-strong), as on the sign-in page.
        className="w-full rounded-xl border border-line-strong bg-ground text-[15px] text-ink outline-none transition-colors focus:border-brand"
        style={{ padding: value || focused ? '24px 16px 10px' : '16px', caretColor: 'rgb(var(--t-brand))' }}
      />
    </div>
  )
}
