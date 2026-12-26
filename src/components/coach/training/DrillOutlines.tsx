import type { ReactNode } from 'react'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { cn } from '@/lib/utils'
import { CARD_GRID, PANEL, SHELF_GRID, START } from './drill-grid'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-990: the Drills pages while they're read (DrillLibrary): the session starter or the open builder over the drills,
   the cards of a list, and one drill's page. */

const each = (count: number, draw: (i: number) => ReactNode) => Array.from({ length: count }, (_, i) => draw(i))
/** On the pine panel a block is a faint one. */
const PINE = 'opacity-20'

/** A drill's card (DrillCard): its picture, its name, `note` under it, and on a wider screen its numbers. A club's own
 *  (`club`) says how often it was used too. A `name` Trak already knows keeps its own room, unseen: one line or two. */
export interface CardShape { note: boolean; name?: string }
const CardBones = ({ note, name, club = false }: CardShape & { club?: boolean }) => <div className={`overflow-hidden ${CARD_EDGE}`}>
  <Bone className={cn('w-full rounded-none', club ? 'aspect-video' : 'aspect-[640/420]')} />
  <span className="grid gap-2 px-3 pt-2 pb-2.5 tablet:px-3.5 tablet:pb-3">
    {name ? <span aria-hidden="true" className="relative block text-body font-medium leading-snug"><span className="invisible">{name}</span><Bone className="absolute inset-y-[0.25em] left-0 w-28" /></span>
      : <BoneText className="w-28 text-body leading-snug" />}
    {note && <BoneText className="w-16 text-meta leading-snug" />}
    <BoneText className="mt-1 hidden w-32 text-meta leading-snug tablet:flex" />
    {club && <BoneText className="w-24 text-meta leading-snug" />}
  </span>
</div>

/** Every drill in rows of five, each row with Show all at its end. */
const Shelves = () => <div className="grid gap-7">
  {each(3, row => <div key={row} className="grid gap-3">
    <span className="flex items-center gap-2 text-heading"><Bone className="h-2.5 w-2.5 flex-none rounded-full" /><BoneText className="w-28" /><BoneText className="w-6 kit-row" /></span>
    <div className={SHELF_GRID}>{each(5, i => <CardBones key={i} note />)}<Bone className="h-full min-h-[120px] w-full rounded-2xl" /></div>
  </div>)}
</div>

/** Cards in a grid, or in their groups, each under its name (All drills, Club drills and a practice's page): `groups` is
 *  each one's cards. A group with no drills says so in a card. */
export function DrillCardsOutline({ label, groups, club = false }: { label: string; groups?: CardShape[][]; club?: boolean }) {
  const cards = (shapes: CardShape[]) => <div className={CARD_GRID}>{shapes.map((shape, i) => <CardBones key={i} {...shape} club={club} />)}</div>
  return <Outline label={label} className="grid gap-7">
    {groups ? groups.map((shapes, i) => <div key={i}><BoneText className="mb-2.5 w-32 text-heading" />{shapes.length ? cards(shapes) : <div className={CARD}><BoneText className="w-48 text-body" /></div>}</div>)
      : cards(Array(12).fill({ note: true }))}
  </Outline>
}
/** Club drills before the club's own are known: a first group of six. */
export const ClubDrillsOutline = ({ label }: { label: string }) => <DrillCardsOutline label={label} groups={[Array(6).fill({ note: true })]} club />
export const DrillShelvesOutline = ({ label }: { label: string }) => <Outline label={label}><Shelves /></Outline>

/** The list's own line: its name and how many, the search, the filter and Saved drills. */
const ListBar = ({ filter = true }: { filter?: boolean }) => <div className="flex flex-wrap items-center gap-3">
  <span className="mr-auto flex basis-full items-baseline gap-2 text-card tablet:basis-auto"><BoneText className="w-28" /><BoneText className="w-8 kit-row" /></span>
  <Bone className="size-11 flex-none rounded-full" />{filter && <Bone className="h-11 w-28 rounded-full" />}<Bone className="h-11 w-36 rounded-full" />
</div>

/** The Drills tab: Build a session with its two ways in, or the builder open on its four parts (`building`), over the drills. */
export function DrillsOutline({ label, building = false }: { label: string; building?: boolean }) {
  return <Outline label={label} className="grid gap-9 pt-2">
    {building ? <div className={PANEL}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className="grid min-w-0 flex-1"><BoneText className={cn('w-44 text-card leading-tight', PINE)} /><BoneText className={cn('mt-0.5 w-52 text-caption', PINE)} /><BoneText className={cn('w-24 text-caption laptop:hidden', PINE)} /></span>
        <Bone className={cn('size-11 flex-none rounded-full laptop:order-last', PINE)} />
        <span className="w-full laptop:w-auto"><Bone className={cn('h-11 w-36', PINE)} /></span>
        <span className="flex w-full gap-2 laptop:w-auto"><Bone className={cn('h-11 flex-1 rounded-full laptop:w-36 laptop:flex-none', PINE)} /><Bone className={cn('h-11 flex-1 rounded-full laptop:w-36 laptop:flex-none', PINE)} /></span>
      </div>
      <div className="grid gap-2 laptop:grid-cols-4 laptop:gap-[30px]">{each(4, i => <Bone key={i} className={cn('h-[74px] rounded-2xl laptop:h-[222px]', PINE)} />)}</div>
    </div> : <div className={PANEL}>
      <BoneText className={cn('w-44 text-card leading-tight', PINE)} />
      <div className="grid gap-3 laptop:grid-cols-2">{each(2, i => <div key={i} className={START}>
        <Bone className={cn('h-12 w-12 flex-none rounded-xl', PINE)} />
        <span className="grid min-w-0 flex-1 gap-0.5"><BoneText className={cn('w-24 text-meta', PINE)} /><BoneText className={cn('w-40 text-heading', PINE)} /><BoneText className={cn('w-36 text-caption', PINE)} /></span>
      </div>)}</div>
    </div>}
    <div className="grid gap-4"><ListBar filter={!building} />{building ? <div className={CARD_GRID}>{each(8, i => <CardBones key={i} note />)}</div> : <Shelves />}</div>
  </Outline>
}

/** One drill: its picture with what's set over and under it, then why, how and what to watch for. A club's own has no
 *  Players today, Easier or Harder (`club`). */
export function DrillPageOutline({ label, club = false }: { label: string; club?: boolean }) {
  const facts = club ? 4 : 5
  return <Outline label={label} className="grid items-start gap-4 laptop:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
    <div className={`${CARD} grid gap-3.5`}>
      {!club && <span className="flex items-center justify-end gap-2.5"><BoneText className="w-24 text-caption" /><Bone className="size-10 rounded-full" /><BoneText className="w-[30px] text-card" /><Bone className="size-10 rounded-full" /></span>}
      <Bone className={cn('w-full rounded-xl', club ? 'aspect-video' : 'aspect-[640/420]')} />
      {!club && <span className="flex flex-wrap gap-x-3.5 gap-y-1">{each(3, i => <BoneText key={i} className="w-20 text-meta" />)}</span>}
      {!club && <span className="grid grid-cols-2 gap-2 tablet:grid-cols-3"><Bone className="h-11 rounded-full" /><Bone className="h-11 rounded-full" /><Bone className="col-span-2 h-11 rounded-full tablet:col-span-1" /></span>}
      <div className={cn('grid divide-y divide-line overflow-hidden rounded-xl border border-line tablet:divide-x tablet:divide-y-0', club ? 'tablet:grid-cols-4' : 'tablet:grid-cols-5')}>
        {each(facts, i => <span key={i} className="flex justify-between gap-3 px-3 py-2.5 tablet:grid tablet:content-start tablet:gap-1"><BoneText className="w-14 text-note" /><BoneText className="w-20 text-caption" /></span>)}
      </div>
    </div>
    <div className={`${CARD} grid gap-5`}>
      {each(3, part => <div key={part} className="grid gap-1.5"><BoneText className="w-32 text-heading" />{each(part === 1 ? 4 : 2, i => <BoneText key={i} className={cn('text-body', i % 2 ? 'w-2/3' : 'w-full')} />)}</div>)}
      <div className="grid gap-2.5"><Bone className="h-11 w-full rounded-full" /><Bone className="h-11 w-full rounded-full" /></div>
    </div>
  </Outline>
}
