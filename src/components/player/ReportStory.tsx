import { useRef, type Dispatch, type MouseEvent, type ReactNode, type SetStateAction, type TouchEvent } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { FamilyReport } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'
import { IconButton } from '@/components/trak/standard'
import { CHAPTERS, type ChapterProps } from '@/components/player/story/chapters'
import { ChapterAnnounce, ChapterContents, ChapterSlide, ChapterTracks, ReportMasthead, StoryActions } from '@/components/player/story/Reader'
import { useChapters } from '@/components/player/story/use-chapters'

/* TRAK-733 (Player look 10/15, index TRAK-723): a report in the player look, told one thing at a time on a phone.
   1 Your level: the band in kit lettering on the "you" colour, the change from the report before, the band in five
   steps, who it is from and when. 2 Your game: the six parts in five steps each, with Moved up and Moved down.
   3 What you did: the report's counts two to a row, then its objectives as paths. 4 From your coach: the name and the
   message (left out when there is none: three steps). See my card is the main button and Done closes, on the last step.
   A tap on the right half goes on, on the left half back; the arrow keys too; real Back and Next buttons for a screen
   reader. Four ticks across the top. It always opens on step 1 (the step is the component's own state, not a link).
   Reduced motion: no slide. On a laptop: one page in the dialog, in one column (TRAK-752). Same data as TRAK-700's
   pop-up (report_for_player); no goals and assists, which the report doesn't carry.
   TRAK-764 (Imad, 5 Dec): on a phone the story fills the screen, like a story on Instagram (no sheet, nothing behind
   it), with × at the top. Its last step, and the laptop page's foot, have Full report (the main button, opening the
   coach's report as sent) and See my card. No Done: × closes.
   TRAK-823 (IDP 13/27, v7): with idp the story opens on Your progress (the report period and the progress chart),
   then Your objectives (the coach's word and the player's own), From your coach and Next period's objectives with
   their dates; the laptop page shows the same, in that order.
   TRAK-1076 (Player reports 3/12, index TRAK-1073): on a phone the story is the report's chapters (reportChapters),
   each its own module in story/, opening on Overview. Across the top the chapter ticks, the chapter menu and ×; at the
   foot Back and the next chapter's name ("Start my story" on Overview), then Full report and See my card on the last.
   A tap on either half, a sideways swipe or an arrow key turns the chapter; none of them from a control inside it, and
   a swipe that is mostly up or down is a scroll.
   TRAK-1077 (Player reports 4/12): the report period menu sits beside the chapter menu, and the chapter is the report
   page's, so turning a phone into a tablet keeps it. A tablet and a laptop tell the same chapters wide (WideStory);
   TRAK-823's long laptop page is gone.
   TRAK-1110 (Report look 3/11): the report mockup's reader (story/Reader.tsx). The masthead (Trak, the report menu,
   Full report, ×), the thin progress bar, the chapter on its colour filling the screen with Back and Next inside it,
   and at the foot the contents button ("Overview 01 / 06"), which opens the chapter list. On the last chapter See my
   card is the main button, beside Replay story. Every width is this one screen now (StoryScreen), in the report
   palette whatever the player's look. */

/** What a tap or a swipe never turns the chapter from: the chapter's own controls. */
const NESTED = 'button, a, input, select, textarea, label, [role="slider"], [role="tab"], [data-no-swipe]'
/** A swipe is at least this far sideways, and mostly sideways. */
const SWIPE = 48

/** A phone's story. Taps on the chapter's own controls do what they say; anywhere else, right half on, left half back. */
export function ReportStory({ one, onClose, at, setAt, periods }: {
  one: FamilyReport; onClose: () => void; at: number; setAt: Dispatch<SetStateAction<number>>
  /** The report period menu (ReportPeriods). */
  periods?: ReactNode
}) {
  const { idp, chapters, i, chapter, go, replay } = useChapters(one, at, setAt)
  const start = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const touchStart = (e: TouchEvent<HTMLDivElement>) => {
    const p = e.touches[0]
    swiped.current = false
    start.current = p && !(e.target as HTMLElement).closest(NESTED) ? { x: p.clientX, y: p.clientY } : null
  }
  const touchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const from = start.current, p = e.changedTouches[0]
    start.current = null
    if (!from || !p) return
    const dx = p.clientX - from.x, dy = p.clientY - from.y
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < 2 * Math.abs(dy)) return
    swiped.current = true
    go(dx < 0 ? 1 : -1)
  }
  const tap = (e: MouseEvent<HTMLDivElement>) => {
    if (swiped.current) { swiped.current = false; return }
    if ((e.target as HTMLElement).closest(NESTED)) return
    const box = e.currentTarget.getBoundingClientRect()
    go(e.clientX - box.left < box.width / 2 ? -1 : 1)
  }
  const Chapter = chapter && (CHAPTERS[chapter.key] as (props: ChapterProps) => ReactNode)
  return <div className="grid min-h-full grid-rows-[auto_auto_1fr_auto]">
    <ReportMasthead one={one} chapter={chapter?.key} periods={periods} onClose={onClose} />
    {/* TRAK-856: no bar until the chapters are known, so it never shows "Step 1 of 0". */}
    {chapters.length > 0 ? <ChapterTracks chapters={chapters} i={i} /> : <div />}
    {/* A tap or a swipe anywhere but a control moves; the keyboard and a screen reader use the buttons. */}
    <div onClick={tap} onTouchStart={touchStart} onTouchEnd={touchEnd} data-testid="story-body" data-chapter={chapter?.key}
      data-story-focus="" tabIndex={-1} aria-busy={!Chapter} className="grid cursor-pointer touch-pan-y select-none outline-none">
      {Chapter && <ChapterSlide key={chapter.key} chapter={chapter.key} phone>
        <div className="grid min-w-0 content-start motion-safe:animate-in motion-safe:slide-in-from-right-4 motion-safe:duration-200">
          <Chapter one={one} chapter={chapter} idp={idp.on} />
        </div>
        {/* Pinned to the screen's foot while a tall chapter scrolls, so Back and the next step are always in reach. As wide
            as the slide, it takes the slide's whole background, Overview's gradient too, so it shows no band (TRAK-1111). */}
        <div className="sticky bottom-0 -mx-[clamp(16px,5.4cqw,34px)] px-[clamp(16px,5.4cqw,34px)] py-2 [background:inherit]">
          <StoryActions one={one} chapters={chapters} i={i} go={go} replay={replay} />
        </div>
      </ChapterSlide>}
    </div>
    {chapter && <ChapterContents chapters={chapters} i={i} onSelect={setAt} />}
    <ChapterAnnounce chapters={chapters} i={i} />
  </div>
}

/** TRAK-764: a phone's story over the whole screen: no sheet, and no page showing behind it. Escape, × and Back close
 *  it; focus stays inside while it's open. `children` is the story, or what shows while it reads. TRAK-1110: a
 *  tablet's and a laptop's report too, as its own page; the story's width is its container (kit-headline). */
export function StoryScreen({ open, title, onClose, withClose = false, children }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode
  /** For what shows before the story (loading, a failed read): the story has its own ×. */
  withClose?: boolean
}) {
  const { t } = useTranslation()
  return <DialogPrimitive.Root open={open} onOpenChange={next => { if (!next) onClose() }}>
    <DialogPrimitive.Portal>
      {/* TRAK-1110: focus opens on the chapter, as the mockup's does, not on the masthead's first button. */}
      <DialogPrimitive.Content aria-describedby={undefined} data-story-screen="" onOpenAutoFocus={e => {
        const story = document.querySelector<HTMLElement>('[data-story-screen] [data-story-focus]')
        if (story) { e.preventDefault(); story.focus({ preventScroll: true }) }
      }}
        className="arc report-palette fixed inset-0 z-[60] grid overflow-y-auto bg-ground px-3 text-ink outline-none [container-type:inline-size]"
        style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))', paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}>
        <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
        {withClose ? <div className="grid content-start gap-4">
          <IconButton onClick={onClose} label={t('coachSchedule:close')} className="-mr-2 justify-self-end text-ink">
            <X size={22} aria-hidden="true" />
          </IconButton>
          {children}
        </div> : children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
}
