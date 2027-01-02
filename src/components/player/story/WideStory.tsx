import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { useFit } from '@/components/player/use-fit'
import type { FamilyReport } from '@/lib/player-report'
import { CHAPTERS, type ChapterProps } from './chapters'
import { ChapterAnnounce, ChapterSlide, ChapterStrip, ReportMasthead, StoryActions } from './Reader'
import { Overview } from './Overview'
import { Progress } from './Progress'
import { Matchdays } from './Matchdays'
import { Training } from './Training'
import { CoachNote } from './CoachNote'
import { useChapters } from './use-chapters'

/* TRAK-1077 (Player reports 4/12, index TRAK-1073): the story on a tablet and a laptop, in place of TRAK-823's long
   page. The same chapters, order and buttons as the phone (useChapters), told wide: across the top the report period
   and Focus mode, then the chapter rail (every chapter by number and name, this one marked, each a button). Then the
   chapter: its name in kit lettering and its next step (Back, the next chapter's name, Full report and See my card on
   the last) beside what it shows; Overview is the one card, its words and next step beside the jersey. In a tablet's
   pop-up, one under the other. Focus mode fills the screen with it; Exit focus mode and Escape step back out. The arrow
   keys turn it, as on a phone; there are no taps or swipes on the page.
   TRAK-1110 (Report look 3/11): the report mockup's reader (Reader.tsx), as its own page, not a pop-up: the masthead
   (Trak, the report menu, focus mode, Full report, the shirt badge that opens the player card, ×), the chapter on its
   colour with its next step inside, and the chapter strip under it (sticker, number, name; read ones filled, this one
   orange) in place of the rail over it. Focus mode widens it to the window and leaves the strip out.
   TRAK-1111: Overview lays out its own cover by the story's width, Start my story included, on a tablet too; TRAK-1112,
   Progress too; TRAK-1113, Matchdays; TRAK-1114, Training; TRAK-1115, the Coach's note. */

/** The chapter's name, as big as its column allows (TRAK-1089's fit, for a long Greek word). */
function Lead({ label }: { label: string }) {
  const ref = useFit<HTMLHeadingElement>(undefined, label)
  return <h2 ref={ref} id="story-lead" className="m-0 min-w-0 font-kit kit-hero leading-[0.9] text-ink [&:lang(el)]:leading-[1.1]">{label}</h2>
}

export function WideStory({ one, at, setAt, columns, focus, onFocus, onClose, periods }: {
  one: FamilyReport; at: number; setAt: Dispatch<SetStateAction<number>>
  /** The chapter's name and next step beside it (a laptop, or focus mode on a tablet); else one under the other. */
  columns: boolean
  focus: boolean; onFocus: () => void
  /** Leaves the report (the masthead's ×). */
  onClose: () => void
  /** The report menu (ReportPeriods). */
  periods?: ReactNode
}) {
  const { idp, chapters, i, chapter, go, replay } = useChapters(one, at, setAt)
  const Chapter = chapter && (CHAPTERS[chapter.key] as (props: ChapterProps) => ReactNode)
  const actions = chapter && <StoryActions one={one} chapters={chapters} i={i} go={go} replay={replay} wide />
  // TRAK-1078: Progress leads with the skill showing, not the chapter's name, so it lays out its own headline (TRAK-1113:
  // Matchdays too, TRAK-1114 Training, TRAK-1115 the Coach's note).
  const body = chapter && Chapter && (chapter.key === 'overview'
    ? <Overview one={one} actions={actions} />
    : chapter.key === 'progress' ? <Progress one={one} chapter={chapter} idp={idp.on} actions={actions} />
    : chapter.key === 'matchdays' ? <Matchdays one={one} chapter={chapter} idp={idp.on} actions={actions} />
    : chapter.key === 'training' ? <Training one={one} chapter={chapter} idp={idp.on} actions={actions} />
    : chapter.key === 'coach' ? <CoachNote one={one} chapter={chapter} idp={idp.on} actions={actions} />
    : columns ? <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-8">
      <div className="grid min-w-0 content-start gap-6"><Lead label={chapter.label} />{actions}</div>
      <Chapter one={one} chapter={chapter} idp={idp.on} headed />
    </div>
      : <div className="grid gap-6"><Lead label={chapter.label} /><Chapter one={one} chapter={chapter} idp={idp.on} headed />{actions}</div>)
  return <div className="grid content-start pb-4">
    <ReportMasthead one={one} chapter={chapter?.key} periods={periods} onClose={onClose} wide focus={focus} onFocus={onFocus} />
    <div data-testid="story-body" data-chapter={chapter?.key} data-story-focus="" tabIndex={-1} aria-busy={!body} className="grid outline-none">
      {chapter && body && <ChapterSlide key={chapter.key} chapter={chapter.key} focus={focus}>{body}</ChapterSlide>}
    </div>
    {/* Focus mode gives the chapter the whole window: no strip, as in the mockup. */}
    {!focus && chapters.length > 0 && <ChapterStrip chapters={chapters} i={i} onSelect={setAt} />}
    <ChapterAnnounce chapters={chapters} i={i} />
  </div>
}
