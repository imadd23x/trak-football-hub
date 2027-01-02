import type { ReactNode } from 'react'
import type { FamilyReport } from '@/lib/player-report'
import type { ChapterKey, ReportChapter } from '@/lib/report-chapters'
import { Overview } from '@/components/player/story/Overview'
import { Progress } from '@/components/player/story/Progress'
import { Matchdays } from '@/components/player/story/Matchdays'
import { Training } from '@/components/player/story/Training'
import { CoachNote } from '@/components/player/story/CoachNote'
import { UpNext } from '@/components/player/story/UpNext'

/* TRAK-1076 (Player reports 3/12): one module per chapter. */

export type ChapterProps<K extends ChapterKey = ChapterKey> = { one: FamilyReport; chapter: Extract<ReportChapter, { key: K }>; idp: boolean
  /** A wide story's next step (StoryActions), which each chapter lays out by the story's width (TRAK-1111–1116); a
   *  phone pins its own under the chapter. */
  actions?: ReactNode }

export const CHAPTERS = { overview: Overview, progress: Progress, matchdays: Matchdays, training: Training, coach: CoachNote, next: UpNext } as
  { [K in ChapterKey]: (props: ChapterProps<K>) => ReactNode }
