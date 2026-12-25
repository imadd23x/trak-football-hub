import { WifiOff } from 'lucide-react'
import { useTranslation } from '@/lib/i18n'
import { LoadAlert } from '@/components/trak/LoadError'

/** A failed squad read: said as a failure with a way to retry, never shown as an empty squad. */
export function SquadLoadError({ onRetry, title }: { onRetry: () => void; title?: string }) {
  const { t } = useTranslation()
  return <LoadAlert title={title ?? t('coachSquad:couldntLoadSquad')} icon={navigator.onLine ? undefined : WifiOff} onRetry={onRetry}>
    {t(navigator.onLine ? 'coachSquad:reachFailed' : 'coachSquad:offlineSafe')}
  </LoadAlert>
}
