import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'

const DEV_MODE = import.meta.env.DEV

/** Shown when a user is authenticated but has no profile row —
 *  usually a provisioning failure during signup. Fail closed:
 *  never render role-gated pages without a verified role. */
function ProfileMissingScreen() {
  const { t } = useTranslation()
  const { refreshProfile, signOut } = useAuth()
  const [retrying, setRetrying] = useState(false)

  const retry = async () => {
    setRetrying(true)
    await refreshProfile()
    setRetrying(false)
  }

  return (
    <div className="min-h-screen bg-ground flex flex-col items-center justify-center px-8 text-center">
      <h1 className="text-card font-semibold text-ink mb-2" style={{ fontFamily: 'var(--t-font)' }}>
        {t('signIn:setupTitle')}
      </h1>
      <p className="text-meta text-ink-3 mb-8 max-w-[300px]" style={{ fontFamily: 'var(--t-font)' }}>
        {t('signIn:setupBody')}
      </p>
      <button
        onClick={retry}
        disabled={retrying}
        className="w-full max-w-[280px] py-4 rounded-xl bg-brand text-on-brand font-semibold text-caption disabled:opacity-50"
      >
        {retrying ? t('signIn:setupRetrying') : t('signIn:setupRetry')}
      </button>
      <button
        onClick={() => signOut()}
        className="mt-4 text-note text-ink-3 hover:text-ink-2"
      >
        {t('settings:signOut')}
      </button>
    </div>
  )
}

export function RouteGuard({ allowedRole, children }: { allowedRole: string; children: React.ReactNode }) {
  const { user, profile, loading } = useAuth()
  const [params] = useSearchParams()

  // Dev bypass: add ?dev=player or ?dev=coach or ?dev=parent to skip auth
  const devRole = params.get('dev')
  if (DEV_MODE && devRole && devRole === allowedRole) {
    return <>{children}</>
  }

  if (loading) return <div className="min-h-screen bg-ground" />

  if (!user) return <Navigate to="/" replace />

  // Fail closed: authenticated but no profile → setup screen, never the page
  if (!profile) return <ProfileMissingScreen />

  if (profile.role !== allowedRole) {
    const homeMap: Record<string, string> = {
      player: '/player/home',
      coach: '/coach/home',
      parent: '/parent/home',
      club: '/club/home',
    }
    return <Navigate to={homeMap[profile.role] ?? '/'} replace />
  }

  return <>{children}</>
}
