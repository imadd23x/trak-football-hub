import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useIsFetching, useQueryClient, type Query } from '@tanstack/react-query'
import { EVENT_LIST } from '@/components/trak/standard/EventRow'
import { cn } from '@/lib/utils'

/* TRAK-884 (coach mockup 13/13; Imad, 17 Dec: "The skeleton loading needs to fill the entire page and be consistent with
   the content behind it."): a page loads as its own outline, its cards and rows where they will be, then the content
   fades in (ARRIVE). The blocks shimmer (`.bone`, src/index.css) and stand still with reduced motion.
   TRAK-990: on every role, not only a coach's pages. */

/** The outline of a page or of one of its parts, heard once as `label` ("Loading the squad…"). */
export function Outline({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <div role="status" aria-label={label} aria-busy="true" className={className}>{children}</div>
}

/** One block: a line of words, a button, a picture. Size it like what will be there. */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('bone block rounded-[7px]', className)} />
}

/** One line of words, in its text size and as wide as they are ("text-body w-40"): as tall as that line is, on every
 *  screen size. */
export function BoneText({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('bone-line flex max-w-full items-center', className)}><Bone className="h-[0.8em] flex-1" /></span>
}

/** A card's edge, and with its padding, as the coach's cards have them (TRAK-464). */
export const BONE_EDGE = 'rounded-2xl border border-line bg-surface'
export const BONE_CARD = `${BONE_EDGE} p-5 laptop:p-6`

/** A part of a page: its heading (SectionLabel), with its link at the right if it has one, over what's in it. */
export function BoneSection({ link = false, children }: { link?: boolean; children: ReactNode }) {
  return <div className="grid gap-3">
    <span className="flex items-center justify-between gap-4"><BoneText className="w-36 text-heading" />{link && <BoneText className="w-20 text-caption" />}</span>
    {children}
  </div>
}

/** Events as rows (EventRow): the bar, the day over its time, the name over the place. `end`: the row's last part. What
 *  the reader can do about it (`button`) and where it stands (`status`) go under the name on a phone; a `pill` stays at
 *  the right of a row that has only its name (Matches' and Training's). */
export function BoneEvents({ rows, end }: { rows: number; end?: 'button' | 'status' | 'pill' }) {
  return <div className={EVENT_LIST}>
    {Array.from({ length: rows }, (_, i) => <div key={i} className="relative [container-type:inline-size]">
      <div className={cn('flex items-center gap-3 p-4 pl-7', end !== 'pill' && 'flex-wrap')}>
        <Bone className="absolute inset-y-4 left-3.5 w-[3px]" />
        <span className="grid w-[4.75rem] flex-none gap-1 laptop:w-[5.5rem]"><BoneText className="w-16 text-meta" /><BoneText className="w-14 leading-none kit-row" /></span>
        <span className="grid min-w-0 flex-1"><BoneText className={cn('text-body', i % 2 ? 'w-24' : 'w-36')} />{end !== 'pill' && <BoneText className="w-40 text-meta" />}</span>
        {end === 'pill' ? <Bone className="h-[26px] w-16 flex-none rounded-full" />
          : end && <span className="w-full pl-[5.5rem] laptop:pl-[6.25rem] [@container_(min-width:480px)]:w-auto [@container_(min-width:480px)]:pl-0">
            <Bone className={cn('rounded-full', end === 'button' ? 'h-11 w-28 laptop:h-9' : 'h-[26px] w-20')} /></span>}
      </div>
    </div>)}
  </div>
}

/** A family's rows: a picture (40 px) if they have one, then a name over a line. `room`: a row's padding. */
export function BoneRows({ rows, picture = false, one = false, room = 'px-4 py-3.5 laptop:px-5', end }: {
  rows: number; picture?: boolean; one?: boolean; room?: string; end?: ReactNode
}) {
  return <div className={cn('divide-y divide-line overflow-hidden', BONE_EDGE)}>
    {Array.from({ length: rows }, (_, i) => <div key={i} className={cn('flex items-center gap-3', room)}>
      {picture && <Bone className="size-10 flex-none rounded-xl" />}
      <span className="grid min-w-0 flex-1"><BoneText className={cn('text-body', i % 2 ? 'w-32' : 'w-40')} />{!one && <BoneText className="w-24 text-caption" />}</span>
      {end}
    </div>)}
  </div>
}

/** A card of rows divided as a list is: a title over them, `lead` before each row's two lines, `end` after them. */
export function BoneList({ rows, title = false, lead, end, className }: {
  rows: number; title?: boolean; lead?: 'dot' | 'date' | 'face' | 'bar' | 'label'; end?: 'button' | 'pill'; className?: string
}) {
  return <div className={cn('overflow-hidden rounded-2xl border border-line bg-surface', className)}>
    {title && <div className="px-5 pt-5 laptop:px-6"><Bone className="h-6 w-40" /></div>}
    <div className="divide-y divide-line-soft">
      {Array.from({ length: rows }, (_, i) => <div key={i} className={cn('flex items-center gap-3 px-5 laptop:px-6', lead === 'date' ? 'py-4' : 'py-3.5')}>
        {lead === 'dot' && <Bone className="size-7 flex-none rounded-full" />}
        {lead === 'face' && <Bone className="size-10 flex-none rounded-full" />}
        {lead === 'date' && <span className="grid w-14 flex-none gap-1.5"><Bone className="h-4 w-12" /><Bone className="h-7 w-14" /></span>}
        {lead === 'bar' && <Bone className="h-10 w-1 flex-none rounded-full" />}
        {lead === 'label' && <Bone className="h-4 w-14 flex-none self-start" />}
        <span className="grid min-w-0 flex-1 gap-1.5"><Bone className={cn('h-5', i % 2 ? 'w-2/5' : 'w-1/2')} /><Bone className="h-4 w-1/3" /></span>
        {end === 'button' && <Bone className="h-9 w-28 flex-none rounded-full" />}
        {end === 'pill' && <Bone className="h-6 w-16 flex-none rounded-full" />}
      </div>)}
    </div>
  </div>
}

/** A list of what's past (matches, trainings): its search, then the rows. */
export function SearchListOutline({ label, rows = 8 }: { label: string; rows?: number }) {
  return <Outline label={label} className="grid gap-4 pt-1">
    <div className="grid max-w-[560px] gap-2"><Bone className="h-5 w-40" /><Bone className="h-11 w-full rounded-xl" /></div>
    <BoneList rows={rows} lead="bar" end="pill" />
  </Outline>
}

/** Training's and Matches' first page: the next one on its photo (PhotoCard), those coming up, the row to the past ones. */
export function HeroListOutline({ label, rows = 4 }: { label: string; rows?: number }) {
  return <Outline label={label} className="grid gap-6 sm:gap-7">
    {/* On a phone the countdown is a line under the button. */}
    <div className={cn(BONE_EDGE, 'flex h-[377px] flex-col justify-between p-5 sm:h-[340px] sm:p-6')}>
      <span className="grid justify-items-start gap-1"><BoneText className="w-16 text-caption" /><Bone className="h-[79px] w-44 rounded-xl" />
        <BoneText className="mt-1 w-56 text-card leading-tight" /><BoneText className="w-52 text-caption" /></span>
      <span className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"><Bone className="h-11 w-40 rounded-full" /><Bone className="ml-auto h-[57px] w-64 rounded-xl" /></span>
    </div>
    <BoneSection><BoneEvents rows={rows} end="pill" /></BoneSection>
    <div className={cn('flex min-h-14 items-center justify-between px-4', BONE_EDGE)}><BoneText className="w-32 text-body" /><BoneText className="w-8 text-caption" /></div>
  </Outline>
}

/** What a coach sent (tasks, announcements) as cards: when and to whom, the words, then who answered. */
export function PostsOutline({ label, rows = 3 }: { label: string; rows?: number }) {
  return <Outline label={label} className="grid gap-3">
    {Array.from({ length: rows }, (_, i) => <div key={i} className={`${BONE_CARD} grid gap-3`}>
      <Bone className="h-4 w-48 max-w-full" /><Bone className={cn('h-6', i % 2 ? 'w-1/2' : 'w-3/4')} /><Bone className="h-6 w-36" />
    </div>)}
  </Outline>
}

/** A short form: what it's for, its fields and its button (setting up an account). */
export function FormOutline({ label, fields = 3 }: { label: string; fields?: number }) {
  return <Outline label={label} className="grid gap-4">
    <BoneText className="w-64 text-caption" />
    {Array.from({ length: fields }, (_, i) => <Bone key={i} className="h-11 w-full rounded-xl" />)}
    <Bone className="h-11 w-40 rounded-full" />
  </Outline>
}

/** Content that comes after its outline fades in. Only its opacity: a transform would hold what's fixed to the screen (a
 *  bar at the bottom) to the page for as long as it fades. */
export const ARRIVE = 'animate-arrive motion-reduce:animate-none'

/** A part's first read, not in yet. One that failed is tried again without holding the rest of the page. Nor does one
 *  whose answer moves nothing (a face's picture, the side menu's names): it says so with `meta: { movesNothing: true }`. */
const FIRST_READ = { predicate: (read: Query) => read.state.status === 'pending' && read.state.fetchFailureCount === 0 && !read.meta?.movesNothing }
/** How long a page waits for its slowest part before it shows without it. */
const PATIENCE = 8_000

/** Counts the page's parts that are still reading, for the Arriving around them. */
const Reading = createContext<((change: 1 | -1) => void) | null>(null)
/** Whether the page can be seen, not only laid out under its outline. */
const Shown = createContext(true)

/** For a part that moves the page once it's in (to the row a link opens): there's nothing to move to until it can be seen. */
export const useArrived = () => useContext(Shown)

/** For a part that reads without the shared reads (TanStack's, which Arriving counts itself): it isn't in yet. */
export function useStillReading(reading: boolean) {
  const count = useContext(Reading)
  useLayoutEffect(() => {
    if (!count || !reading) return
    count(1)
    return () => count(-1)
  }, [count, reading])
}

/** TRAK-990: a page whose parts each read for themselves. Its outline stays until every first read is in or has failed,
 *  then all of it shows at once, so no part comes late and pushes the others down. The page is there from the start, laid
 *  out under the outline but unseen (`invisible`, so it isn't read out or tabbed to either), so its reads start together.
 *  A page read before shows at once, with no outline; one slow read doesn't hold a page for long (its part then keeps its
 *  own outline). `waiting`: something else isn't in yet. */
export function Arriving({ outline, waiting = false, children }: { outline: ReactNode; waiting?: boolean; children: ReactNode }) {
  const client = useQueryClient()
  // Parts that read for themselves (useStillReading): a ref for the check on opening, a state to draw again.
  const own = useRef(0)
  const [ownReads, setOwnReads] = useState(0)
  const count = useCallback((change: 1 | -1) => { own.current += change; setOwnReads(own.current) }, [])
  const reading = useIsFetching(FIRST_READ) > 0 || ownReads > 0 || waiting
  const [here, setHere] = useState<'at once' | 'after' | null>(null)
  const opened = useRef(false)
  useEffect(() => {
    if (here) return
    const opening = !opened.current
    opened.current = true
    // Its parts have asked for what they need by now: a child's effects run before its parent's.
    if (opening && !waiting && !own.current && client.isFetching(FIRST_READ) === 0) { setHere('at once'); return }
    if (reading) return
    // One answer can lead to another read, a moment later.
    const quiet = setTimeout(() => setHere('after'), 50)
    return () => clearTimeout(quiet)
  }, [client, here, reading, waiting])
  useEffect(() => {
    const late = setTimeout(() => setHere(now => now ?? 'after'), PATIENCE)
    return () => clearTimeout(late)
  }, [])
  return <div className={here ? undefined : 'relative'}>
    {!here && outline}
    <div className={!here ? 'invisible absolute inset-x-0 top-0 h-0 overflow-hidden' : here === 'after' ? ARRIVE : undefined}>
      <Reading.Provider value={count}><Shown.Provider value={!!here}>{children}</Shown.Provider></Reading.Provider>
    </div>
  </div>
}
