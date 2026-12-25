import type { ReactNode } from 'react'
import { WifiOff, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@/lib/i18n'
import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'

/** TRAK-990: what a page, or a part of one, says when it didn't load: Arc's alert where its content would be, with
 *  Retry (docs/design-system/feedback-and-loading.md). `title` says what didn't load, in one line. */
export function LoadAlert({ title, children, icon, onRetry, retrying = false, className = '' }: {
  title: string; children?: ReactNode; icon?: LucideIcon; onRetry?: () => void; retrying?: boolean; className?: string
}) {
  const { t } = useTranslation()
  return <Alert tone="danger" title={title} icon={icon} className={`arc ${className}`}>
    {children}
    {onRetry && <span className="mt-3 block"><Button type="button" size="sm" variant="secondary" disabled={retrying} onClick={onRetry}>
      {t(retrying ? 'common:retrying' : 'common:retry')}</Button></span>}
  </Alert>
}

/**
 * Shown when a query failed — never when it succeeded and returned nothing.
 *
 * The distinction matters: every player screen used to discard the error from
 * its Supabase call, so a failed read fell through to the same "no matches
 * yet" copy as a genuinely empty season. A player on a bad connection was told
 * their record did not exist.
 */
export function LoadError({ what, onRetry, retrying }: {
  what?: string
  onRetry?: () => void
  retrying?: boolean
}) {
  const { t } = useTranslation()
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  return <LoadAlert title={t(offline ? 'common:offline' : 'common:couldntConnect')} icon={offline ? WifiOff : undefined} onRetry={onRetry} retrying={retrying}>
    {/* TRAK-407: `what` arrives in the language showing, as the thing being loaded (Greek: in the accusative). */}
    {t(offline ? 'common:loadOffline' : 'common:loadFailed', { what: what ?? t('common:loadThis') })}
  </LoadAlert>
}
