import type { ReactNode } from 'react'
import type { FamilyReport } from '@/lib/player-report'
import type { ChapterKey, ReportChapter } from '@/lib/report-chapters'
import { Overview } from '@/components/player/story/Overview'
import { Progress } from '@/components/player/story/Progress'
import { Matchdays } from '@/components/player/story/Matchdays'
import { Training } from '@/components/player/story/Training'
import { CoachNote } from '@/components/player/story/CoachNote'
import { UpNext } from '@/components/player/story/UpNext'

/* TRAK-1076 (Player reports 3/12): one module per chapter, so TRAK-1078–1083 each replace their own. */

export type ChapterProps<K extends ChapterKey = ChapterKey> = { one: FamilyReport; chapter: Extract<ReportChapter, { key: K }>; idp: boolean
  /** TRAK-1077: the wide story already shows the chapter's name beside it (its heading `story-lead`), so a chapter whose
   *  own heading is only that name leaves it out. */
  headed?: boolean }

export const CHAPTERS = { overview: Overview, progress: Progress, matchdays: Matchdays, training: Training, coach: CoachNote, next: UpNext } as
  { [K in ChapterKey]: (props: ChapterProps<K>) => ReactNode }
