import { progressLabel, type Progress } from '@/lib/objective-progress'

/* TRAK-397: the four words an objective can carry. Shared by the player and family season screens. TRAK-855: a word in
   its colour, as the coach's lists write a status (TRAK-852 D3), in the tones of the objective's path (ObjectivePath):
   Not yet quiet, Some progress ink (TRAK-903: no amber), On track and Met green. It was a tinted chip, Some progress
   blue. Theme tokens, so every look follows. */
const TONE: Record<Progress, string> = {
  not_yet: 'text-ink-2',
  some_progress: 'text-ink',
  on_track: 'text-success',
  met: 'text-success',
}

export function ObjectiveStatusChip({ status }: { status: Progress }) {
  return <span className={`shrink-0 whitespace-nowrap text-sm font-medium ${TONE[status]}`}>{progressLabel(status)}</span>
}
