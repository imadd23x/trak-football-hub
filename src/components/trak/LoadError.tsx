import { WifiOff, RefreshCw } from 'lucide-react'
import { useTranslation } from '@/lib/i18n'
import { Button } from '@/components/arc/button/button'

/**
 * Shown when a query failed — never when it succeeded and returned nothing.
 *
 * The distinction matters: every player screen used to discard the error from
 * its Supabase call, so a failed read fell through to the same "no matches
 * yet" copy as a genuinely empty season. A player on a bad connection was told
 * their record did not exist.
 */
export function LoadError({
  what,
  onRetry,
  retrying = false,
}: {
  what?: string
  onRetry?: () => void
  retrying?: boolean
}) {
  const { t } = useTranslation()
  // TRAK-407: `what` arrives in the language showing, as the thing being loaded (Greek: in the accusative).
  const named = what ?? t('common:loadThis')
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false

  return (
    <div
      className="rounded-2xl p-5 border text-center"
      style={{ borderColor: 'rgb(var(--t-line))', background: 'rgb(var(--t-raised))' }}
      role="alert"
    >
      <WifiOff size={20} className="mx-auto text-ink-3" />
      <p className="mt-3 text-meta text-ink-2">
        {offline ? t('common:offline') : t('common:couldntConnect')}
      </p>
      <p className="mt-1 text-note text-ink-3 leading-relaxed">
        {offline
          ? t('common:loadOffline', { what: named })
          : t('common:loadFailed', { what: named })}
      </p>
      {onRetry && (
        <Button type="button"
          onClick={onRetry}
          disabled={retrying} size="sm" variant="secondary" className="arc mt-4">
          <RefreshCw size={13} className={retrying ? 'animate-spin' : undefined} />
          {retrying ? t('common:retrying') : t('common:retry')}
        </Button>
      )}
    </div>
  )
}
