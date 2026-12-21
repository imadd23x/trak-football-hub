import { StatusPill } from '@/components/trak/standard/StatusPill'
import { progressLabel, type Progress } from '@/lib/objective-progress'

/* TRAK-397: the four words an objective can carry. Shared by the player and family season screens. TRAK-967 (Mist):
   Not yet a plain fact, Some progress a watch pill (its yellow is the mark, the words stay ink: TRAK-903), On track
   good, Met done with its tick. */
const TONE = { not_yet: 'fact', some_progress: 'watch', on_track: 'good', met: 'done' } as const satisfies Record<Progress, string>

export function ObjectiveStatusChip({ status }: { status: Progress }) {
  return <StatusPill tone={TONE[status]} size="sm">{progressLabel(status)}</StatusPill>
}
