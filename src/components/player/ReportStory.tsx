import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type TouchEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ArrowLeft, ArrowRight, FileText, IdCard, X } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { useFamilyFeatureState } from '@/components/trak/parked'
import { fullReportPath, stepAfter, storySteps, type FamilyReport } from '@/lib/player-report'
import { reportChapters } from '@/lib/report-chapters'
import { useTranslation } from '@/lib/i18n'
import { IconButton } from '@/components/trak/standard'
import { STEPS } from '@/components/player/story/steps'
import { CHAPTERS, type ChapterProps } from '@/components/player/story/chapters'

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
   a swipe that is mostly up or down is a scroll. The laptop page keeps TRAK-823's steps until TRAK-1077. */

/** Full report (the main button) and See my card: one under the other in the story, side by side on a laptop. */
function Finish({ one, side = false }: { one: FamilyReport; side?: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return <div className={side ? 'grid grid-cols-2 gap-3' : 'grid gap-2'}>
    <Button className="w-full" onClick={() => navigate(fullReportPath(one.evaluation_id))}><FileText size={16} aria-hidden="true" />{t('common:fullReport')}</Button>
    <Button variant="secondary" className="w-full" onClick={() => navigate('/player/card')}><IdCard size={16} aria-hidden="true" />{t('common:seeMyCard')}</Button>
  </div>
}

/** What a tap or a swipe never turns the chapter from: the chapter's own controls. */
const NESTED = 'button, a, input, select, textarea, label, [role="slider"], [role="tab"], [data-no-swipe]'
/** A swipe is at least this far sideways, and mostly sideways. */
const SWIPE = 48

/** A phone's story. Taps on the chapter's own controls do what they say; anywhere else, right half on, left half back. */
export function ReportStory({ one, onClose }: { one: FamilyReport; onClose: () => void }) {
  const { t } = useTranslation()
  // TRAK-823: no chapters until the idp switch answers, or the old story shows first (live check, 15 Dec).
  const idp = useFamilyFeatureState('idp')
  const chapters = reportChapters(one, idp)
  const [at, setAt] = useState(0)
  const go = (way: 1 | -1) => setAt(now => stepAfter(now, way, chapters.length))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // TRAK-843: the arrows that moved between the rating tiles don't turn the chapter too.
      if (e.defaultPrevented) return
      if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [chapters.length]) // eslint-disable-line react-hooks/exhaustive-deps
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
  // The switch can answer after the story opened, with fewer chapters: stay within them.
  const i = Math.min(at, chapters.length - 1)
  const chapter = chapters[i]
  const Chapter = chapter && (CHAPTERS[chapter.key] as (props: ChapterProps) => ReactNode)
  const last = !!chapter && i === chapters.length - 1
  return <div className="grid h-full grid-rows-[auto_1fr_auto] gap-4">
    <div className="grid gap-3">
      <div className="flex items-center gap-3">
        {/* TRAK-856: no ticks until the chapters are known, so it never says "Step 1 of 0". */}
        {chapters.length > 0 ? <ol aria-label={t('common:storyStep', { n: i + 1, total: chapters.length })} className="m-0 grid flex-1 list-none gap-1 p-0"
          style={{ gridTemplateColumns: `repeat(${chapters.length}, minmax(0, 1fr))` }}>
          {chapters.map((c, n) => <li key={c.key} aria-current={n === i ? 'step' : undefined} data-done={n <= i ? '' : undefined}
            className={`h-1 rounded-full ${n <= i ? 'bg-ink' : 'bg-line'}`} />)}
        </ol> : <div className="flex-1" />}
        <IconButton onClick={onClose} label={t('coachSchedule:close')} className="-mr-2 text-ink">
          <X size={22} aria-hidden="true" />
        </IconButton>
      </div>
      {chapter && <div className="justify-self-start">
        <DropdownMenu label={t('common:chapterOf', { chapter: chapter.label, n: i + 1, total: chapters.length })}
          items={chapters.map((c, n) => ({ label: c.label, onSelect: () => setAt(n) }))} />
      </div>}
    </div>
    {/* A tap or a swipe anywhere but a control moves; the keyboard and a screen reader use the buttons below. */}
    <div onClick={tap} onTouchStart={touchStart} onTouchEnd={touchEnd} data-testid="story-body" data-chapter={chapter?.key}
      aria-busy={!Chapter} className="grid cursor-pointer touch-pan-y select-none">
      {Chapter && <div key={chapter.key} className="grid motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 motion-safe:duration-200">
        <Chapter one={one} chapter={chapter} idp={idp.on} />
      </div>}
    </div>
    {/* Pinned to the foot while a tall chapter scrolls, so Back and the next step are always in reach. */}
    {chapter && <div className="sticky bottom-0 grid gap-3 bg-ground pt-2">
      {last && <Finish one={one} />}
      <div className="flex gap-3">
        {i > 0 && <Button variant="secondary" aria-label={t('common:storyBack')} onClick={() => go(-1)}><ArrowLeft size={18} aria-hidden="true" /></Button>}
        {!last && <Button className="flex-1" onClick={() => go(1)}>
          {i === 0 ? t('common:storyStart') : chapters[i + 1]!.label}<ArrowRight size={16} aria-hidden="true" />
        </Button>}
      </div>
    </div>}
  </div>
}

/** A laptop's page: everything at once, in one column. */
export function ReportPage({ one }: { one: FamilyReport }) {
  const idp = useFamilyFeatureState('idp')
  return <div className="grid gap-6 pb-6" aria-busy={!idp.known}>
    {idp.known && storySteps(one.note, idp.on ? one.report : undefined).map(s => { const Step = STEPS[s]; return <Step key={s} one={one} heading={false} /> })}
    <Finish one={one} side />
  </div>
}

/** TRAK-764: a phone's story over the whole screen: no sheet, and no page showing behind it. Escape, × and Back close
 *  it; focus stays inside while it's open. `children` is the story, or what shows while it reads. */
export function StoryScreen({ open, title, onClose, withClose = false, children }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode
  /** For what shows before the story (loading, a failed read): the story has its own ×. */
  withClose?: boolean
}) {
  const { t } = useTranslation()
  return <DialogPrimitive.Root open={open} onOpenChange={next => { if (!next) onClose() }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Content aria-describedby={undefined} data-story-screen=""
        className="arc fixed inset-0 z-[60] grid overflow-y-auto bg-ground px-4 text-ink outline-none"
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
