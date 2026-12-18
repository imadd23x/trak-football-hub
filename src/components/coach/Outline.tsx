import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/* TRAK-884 (coach mockup 13/13; Imad, 17 Dec: "The skeleton loading needs to fill the entire page and be consistent with
   the content behind it."): a coach page loads as its own outline, its cards and rows where they will be, then the
   content fades in (ARRIVE). The blocks shimmer (`.bone`, src/index.css) and stand still with reduced motion. */

/** The outline of a page or of one of its parts, heard once as `label` ("Loading the squad…"). */
export function Outline({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return <div role="status" aria-label={label} aria-busy="true" className={className}>{children}</div>
}

/** One block: a line of words, a button, a picture. Size it like what will be there. */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('bone block rounded-[7px]', className)} />
}

/** A card's edge and padding, as the coach's cards have them (TRAK-464). */
export const BONE_CARD = 'rounded-2xl border border-line bg-surface p-5 laptop:p-6'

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

/** Training's and Matches' first page: the next one as a big card, those coming up, then the row to the past ones. */
export function HeroListOutline({ label, rows = 3 }: { label: string; rows?: number }) {
  return <Outline label={label} className="grid gap-4 pt-1">
    <div className={`${BONE_CARD} grid min-h-[340px] content-between gap-4`}>
      <div className="grid gap-2"><Bone className="h-7 w-32 rounded-full" /><Bone className="mt-2 h-4 w-24" /><Bone className="h-12 w-32" /><Bone className="h-7 w-56" /></div>
      <Bone className="h-10 w-40 rounded-full" />
    </div>
    <Bone className="mt-2 h-6 w-48" />
    <BoneList rows={rows} lead="date" end="pill" />
    <div className="flex min-h-14 items-center justify-between rounded-2xl border border-line bg-surface px-4"><Bone className="h-5 w-36" /><Bone className="h-5 w-10" /></div>
  </Outline>
}

/** A match's or a training's page: its button, title, when and where, its views, then its rows. A training's name is
 *  one line. */
export function EventPageOutline({ label, training = false }: { label: string; training?: boolean }) {
  // A value wraps on a phone, so a phone's rows are a line longer.
  const row = (lines: number) => <div className="flex gap-3 px-5 py-4 laptop:px-6">
    <Bone className="h-5 w-14 flex-none" />
    <span className="grid min-w-0 flex-1 gap-2">{lines === 1 ? <Bone className="h-6 w-24" />
      : <><Bone className="h-5 w-1/2" /><Bone className="h-5 w-1/3" /><Bone className="h-5 w-1/4 laptop:hidden" /></>}</span>
  </div>
  const card = (lines: number[]) => <div className="divide-y divide-line-soft overflow-hidden rounded-2xl border border-line bg-surface">
    {lines.map((n, i) => <div key={i}>{row(n)}</div>)}</div>
  // On a phone the button is on the top row; beside the side menu, a training's stays there and a match's sits by the title.
  return <Outline label={label} className="grid gap-4 laptop:pt-5">
    <div className={cn('flex h-11 justify-end laptop:h-9', !training && 'laptop:hidden')}><Bone className="h-11 w-44 rounded-full laptop:h-10 laptop:w-40" /></div>
    <div className="flex items-center justify-between gap-3"><Bone className="h-10 w-72 max-w-full" />{!training && <Bone className="hidden h-10 w-40 rounded-full laptop:block" />}</div>
    <span className="grid gap-2"><Bone className="h-5 w-80 max-w-full" /><Bone className="h-5 w-56 laptop:hidden" /></span>
    <Bone className="h-11 w-full rounded-full" />
    <Bone className="h-5 w-16" />
    {card(training ? [1, 2, 2] : [2, 2, 2])}
    {card([1, 1])}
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

/** Content that comes after its outline fades in. */
export const ARRIVE = 'animate-in fade-in-0 duration-300 motion-reduce:animate-none'
