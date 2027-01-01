import { useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, IdCard, List, Maximize2, Minimize2, RotateCcw, X } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/arc/button/button'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { IconButton, RowButton } from '@/components/trak/standard'
import { ShirtBadge } from '@/components/player/ShirtBadge'
import { usePlayerShirt } from '@/lib/player-shirt'
import type { FamilyReport } from '@/lib/player-report'
import type { ChapterKey, ReportChapter } from '@/lib/report-chapters'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { ChapterSticker, ReportMark } from './ReportArt'
import { FullReportButton, useOpenFullReport } from './Finish'
import { ReportCard } from './ReportCard'

/* TRAK-1110 (Report look 3/11, index TRAK-1107): the report mockup's reader around the chapters, for the phone's story
   (ReportStory) and the wide one (WideStory). The masthead: Trak's mark, the report menu (ReportPeriods, My reports),
   then Full report, with focus mode and the shirt badge (the player card) on a tablet or laptop, and × to leave. Each
   chapter on its own colour, with Back and Next inside it. A phone has the thin progress bar over the chapter and the
   contents button under it; a tablet or laptop the chapter strip under it (not in focus mode). The colours are the
   report palette's, whatever the player's look (report-palette in index.css). The chapters keep their own content
   until their slices (TRAK-1111 to TRAK-1116) restyle them. */

/** Each chapter's colour; the main button on it is orange on pine and iris, pine on the light ones. Overview's pine
 *  is also its background colour, so a part that inherits it (the phone's pinned buttons) isn't see-through. */
const CANVAS: Record<ChapterKey, string> = {
  overview: 'bg-report-pine bg-gradient-to-r from-report-pine from-10% to-report-pine-2 text-report-paper',
  progress: 'bg-report-mint text-report-ink', matchdays: 'bg-report-sky text-report-ink', training: 'bg-report-peach text-report-ink',
  coach: 'bg-report-iris text-report-ink', next: 'bg-report-lime text-report-ink',
}
const ORANGE = '[--button-main:rgb(var(--t-report-orange))] [--button-main-ink:rgb(var(--t-report-deep))]'
const PINE = '[--button-main:rgb(var(--t-report-pine))] [--button-main-ink:rgb(var(--t-report-paper))]'

/** A chapter's number as the strip and the contents button write it: 01–06. */
const pad = (n: number) => String(n + 1).padStart(2, '0')

/** The chapter on its colour. A phone's fills the screen under the masthead; a wide one is as tall as the window
 *  allows between the masthead and the strip (taller, under a slimmer masthead, in a window under 850 px, as the
 *  mockup's), or the whole window in focus mode. */
export function ChapterSlide({ chapter, phone = false, focus = false, children }: {
  chapter: ChapterKey; phone?: boolean; focus?: boolean; children: ReactNode
}) {
  // overflow-clip, not hidden: the phone's buttons stay pinned to the screen's foot while a tall chapter scrolls.
  return <div data-canvas={chapter} className={cn('relative isolate grid content-center overflow-clip rounded-2xl', CANVAS[chapter],
    chapter === 'overview' || chapter === 'coach' ? ORANGE : PINE,
    phone ? 'gap-4 p-[clamp(16px,5.4cqw,34px)]' : 'px-[clamp(32px,5.4cqw,88px)] py-[clamp(26px,4dvh,48px)]',
    !phone && (focus ? 'min-h-[calc(100dvh-100px)]' : 'min-h-[clamp(476px,calc(100dvh-229px),746px)] [@media(max-height:849px)]:min-h-[calc(100dvh-186px)]'),
    'motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300')}>
    {children}
  </div>
}

/** Back, then the next chapter's name ("Start my story" on Overview), or on the last See my card (the report's card)
 *  and Replay story. Full report is the masthead's, on every chapter (TRAK-1098). */
export function StoryActions({ one, chapters, i, go, replay, wide = false }: {
  one: FamilyReport; chapters: ReportChapter[]; i: number; go: (way: 1 | -1) => void; replay: () => void; wide?: boolean
}) {
  const { t } = useTranslation()
  const full = useOpenFullReport(one.evaluation_id, chapters[i]!.key)
  const last = i === chapters.length - 1
  const grow = wide ? undefined : 'flex-1'
  return <div className="flex gap-3">
    {i > 0 && <Button variant="secondary" aria-label={t('common:storyBack')} onClick={() => go(-1)}><ArrowLeft size={18} aria-hidden="true" /></Button>}
    {last ? <ReportCard one={one} onFullReport={full}
      trigger={<Button className={grow}>{t('common:seeMyCard')}<IdCard size={18} aria-hidden="true" /></Button>} />
      : <Button className={grow} onClick={() => go(1)}>
        {i === 0 ? t('common:storyStart') : chapters[i + 1]!.label}<ArrowRight size={18} aria-hidden="true" />
      </Button>}
    {/* TRAK-1081: back to Overview, nothing sent or saved again. */}
    {last && <Button variant="secondary" aria-label={t('common:replayStory')} onClick={replay}><RotateCcw size={18} aria-hidden="true" /></Button>}
  </div>
}

export function ReportMasthead({ one, chapter, periods, onClose, wide = false, focus = false, onFocus }: {
  one: FamilyReport; chapter?: ChapterKey
  /** The report menu (ReportPeriods). */
  periods: ReactNode
  onClose: () => void; wide?: boolean; focus?: boolean; onFocus?: () => void
}) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const shirt = usePlayerShirt(user?.id).data?.shirt
  const full = useOpenFullReport(one.evaluation_id, chapter ?? 'overview')
  return <header className={cn('flex min-w-0 items-center gap-1', wide ? (focus ? 'h-[70px]' : 'h-[clamp(64px,10.5dvh,100px)] [@media(max-height:849px)]:h-[70px]') : 'h-14')}>
    <ReportMark label={t('nav:trak')} />
    {periods}
    <div className="ml-auto flex flex-none items-center gap-1">
      {wide && <IconButton data-focus-toggle="" label={focus ? t('common:exitFocusMode') : t('common:focusMode')} onClick={onFocus} className="text-report-ink">
        {focus ? <Minimize2 size={18} aria-hidden="true" /> : <Maximize2 size={18} aria-hidden="true" />}
      </IconButton>}
      {chapter && <FullReportButton id={one.evaluation_id} from={chapter} icon={!wide} />}
      {wide && <ReportCard one={one} onFullReport={full}
        trigger={<RowButton label={t('common:myCard')} className="ml-2 rounded-xl"><ShirtBadge shirt={shirt} name={one.report.player_name} /></RowButton>} />}
      <IconButton onClick={onClose} label={t('coachSchedule:close')} className="-mr-2 text-report-ink"><X size={22} aria-hidden="true" /></IconButton>
    </div>
  </header>
}

/** A phone's thin progress bar: read chapters pine, this one orange. Named "Step 2 of 6", as TRAK-733's ticks were. */
export function ChapterTracks({ chapters, i }: { chapters: ReportChapter[]; i: number }) {
  const { t } = useTranslation()
  return <ol aria-label={t('common:storyStep', { n: i + 1, total: chapters.length })} className="m-0 flex list-none gap-1.5 px-1 pb-2 pt-1">
    {chapters.map((c, n) => <li key={c.key} aria-current={n === i ? 'step' : undefined} data-done={n <= i ? '' : undefined} data-track={n === i ? 'current' : n < i ? 'read' : undefined}
      className={cn('h-1 flex-1 rounded-full', n === i ? 'bg-report-orange' : n < i ? 'bg-report-ink' : 'bg-line')} />)}
  </ol>
}

/** A chapter's sticker, number and name, as a button: the strip's, and a row of the phone's chapter list. */
function ChapterButton({ c, n, i, onSelect, row = false }: {
  c: ReportChapter; n: number; i: number; onSelect: (n: number) => void; row?: boolean
}) {
  const current = n === i
  return <RowButton aria-current={current ? 'step' : undefined} data-read={n < i ? '' : undefined} onClick={() => onSelect(n)}
    className={cn('relative flex w-full min-w-0 gap-3 text-left', row
      ? cn('items-center rounded-xl px-3 py-2.5', current && 'bg-report-mint/40')
      : 'flex-col items-center rounded-lg pb-1.5 pt-5 text-center laptop:flex-row laptop:text-left')}>
    {!row && <span aria-hidden="true" className={cn('absolute inset-x-0 top-0 h-1 rounded-full',
      current ? 'bg-report-orange' : n < i ? 'bg-report-ink' : 'bg-line')} />}
    <ChapterSticker chapter={c.key} className={cn('motion-safe:transition-transform', row ? 'w-10' : 'w-9 laptop:w-11',
      current && !row && '-rotate-[8deg] scale-[1.08]')} />
    <span className="grid min-w-0">
      <span aria-hidden="true" className="text-note font-semibold tracking-[.09em] text-ink-3">{pad(n)}</span>
      <span className={cn('break-words text-ink', row ? 'text-body font-medium' : 'text-caption laptop:text-body', current && !row && 'font-semibold')}>{c.label}</span>
    </span>
  </RowButton>
}

/** A tablet's or laptop's chapter strip, under the chapter. */
export function ChapterStrip({ chapters, i, onSelect }: { chapters: ReportChapter[]; i: number; onSelect: (n: number) => void }) {
  const { t } = useTranslation()
  return <nav aria-label={t('common:chapters')} className="mt-[clamp(18px,3.4dvh,36px)]">
    <ol aria-label={t('common:storyStep', { n: i + 1, total: chapters.length })} className="m-0 grid list-none gap-3 p-0 laptop:gap-5" style={{ gridTemplateColumns: `repeat(${chapters.length}, minmax(0, 1fr))` }}>
      {chapters.map((c, n) => <li key={c.key} className="grid min-w-0"><ChapterButton c={c} n={n} i={i} onSelect={onSelect} /></li>)}
    </ol>
  </nav>
}

/** A phone's contents button ("Overview 01 / 06"), which opens the chapter list. */
export function ChapterContents({ chapters, i, onSelect }: { chapters: ReportChapter[]; i: number; onSelect: (n: number) => void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const c = chapters[i]!
  return <BottomSheet className="arc report-palette" overScreen open={open} onOpenChange={setOpen} title={t('common:chapters')} closeLabel={t('coachSchedule:close')}
    trigger={<RowButton label={t('common:chapterOf', { chapter: c.label, n: i + 1, total: chapters.length })}
      className="flex min-h-[54px] w-full min-w-0 items-center gap-2 px-1.5 text-caption font-semibold text-ink">
      <List size={18} aria-hidden="true" className="flex-none" /><span className="min-w-0 truncate">{c.label}</span>
      <span aria-hidden="true" className="ml-auto flex-none text-meta tracking-[.06em]">{pad(i)} / {pad(chapters.length - 1)}</span>
    </RowButton>}>
    <ol className="m-0 grid list-none gap-1 p-0 pb-2">
      {chapters.map((x, n) => <li key={x.key}><ChapterButton c={x} n={n} i={i} row onSelect={next => { setOpen(false); onSelect(next) }} /></li>)}
    </ol>
  </BottomSheet>
}

/** What a screen reader hears as the chapter changes: "Chapter 2 of 6, Progress". */
export function ChapterAnnounce({ chapters, i }: { chapters: ReportChapter[]; i: number }) {
  const { t } = useTranslation()
  const c = chapters[i]
  return <p role="status" className="sr-only">{c ? t('common:chapterAnnounce', { n: i + 1, total: chapters.length, chapter: c.label }) : ''}</p>
}
