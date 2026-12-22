import { StatusPill } from '@/components/trak/standard/StatusPill'
import { useTranslation } from '@/lib/i18n'

/* TRAK-355: the set-up steps' Watch first, as the sheets show it: "Watch first", or "Keep watching" for a player
   already watched, which restarts their clock. And the badge a watched player's row wears: Watching, or Ready once
   their reminder is due. */

export type WatchAction = { label: 'Watch first' | 'Keep watching'; onWatch: () => void; pending: boolean }

export function WatchBadge({ watch }: { watch: { ready: boolean } | undefined }) {
  const { t } = useTranslation()
  if (!watch) return null
  return <StatusPill tone={watch.ready ? 'needs' : 'fact'} size="sm">{t(watch.ready ? 'coachSquad:watchReady' : 'coachSquad:watchWatching')}</StatusPill>
}
