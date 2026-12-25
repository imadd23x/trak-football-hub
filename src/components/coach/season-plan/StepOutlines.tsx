import type { ReactNode } from 'react'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { cn } from '@/lib/utils'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-990: the season plan's steps (Positions, Player objectives, Share) and its two edit screens while they're read. */

const each = (count: number, draw: (i: number) => ReactNode) => Array.from({ length: count }, (_, i) => draw(i))
const STEP = 'grid gap-6 laptop:gap-8'

/** Back and on, under every step. */
const Footer = () => <div className="flex flex-wrap items-center justify-between gap-3"><Bone className="h-11 w-28 rounded-full" /><Bone className="h-11 w-44 rounded-full" /></div>

/** How many are done, over its bar. */
const Progress = ({ line = false }: { line?: boolean }) => <div className={`${CARD} grid gap-3`}>
  <span className="flex items-center justify-between gap-3"><BoneText className="w-44 text-heading" />{!line && <Bone className="h-9 w-24 rounded-full" />}</span>
  {line && <BoneText className="w-60 text-caption" />}<Bone className="h-2 w-full rounded-full" />
</div>

/** A line's players: its name, then each with a picture over two lines; Positions has its four buttons too. */
const Line = ({ rows, buttons = false }: { rows: number; buttons?: boolean }) => <div className={`${CARD} grid gap-2`}>
  <BoneText className="w-28 text-body" />
  <div className="divide-y divide-line">{each(rows, i => <div key={i} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
    <Bone className="size-8 flex-none rounded-full" />
    <span className="grid min-w-[9rem] flex-1"><BoneText className={cn('text-caption', i % 2 ? 'w-24' : 'w-32')} /><BoneText className="w-20 text-note" /></span>
    {buttons && <span className="flex gap-2">{each(4, j => <Bone key={j} className="h-9 w-[52px] rounded-full" />)}</span>}
  </div>)}</div>
</div>

/** Positions: the question first (`asking`), then where everyone plays. */
export function PositionsOutline({ label, asking }: { label: string; asking: boolean }) {
  return <Outline label={label} className={STEP}>
    {asking ? <div className={`${CARD} grid gap-4`}>
      <span className="grid gap-2"><BoneText className="w-72 text-heading" /><BoneText className="w-40 text-caption" /></span>
      <span className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]">{each(3, i => <Bone key={i} className="h-[52px] rounded-xl" />)}</span>
      <Bone className="h-11 w-28 rounded-full" />
    </div> : <><Progress /><div className={`${CARD} grid gap-2`}><BoneText className="w-36 text-body" /><BoneText className="w-40 text-caption" /></div><div className="grid items-start gap-4 laptop:grid-cols-2">{each(4, i => <Line key={i} rows={i ? 3 : 1} buttons />)}</div></>}
    <Footer />
  </Outline>
}

export function PlayerObjectivesOutline({ label }: { label: string }) {
  return <Outline label={label} className={STEP}>
    <Progress line />
    <div className="grid items-start gap-4 laptop:grid-cols-2">{each(4, i => <Line key={i} rows={i ? 3 : 1} />)}</div>
    <Footer />
  </Outline>
}

/** Share: what goes out, then that they've talked. */
export function ShareOutline({ label }: { label: string }) {
  return <Outline label={label} className="grid gap-5">
    <div className={`${CARD} grid gap-4`}><BoneText className="w-36 text-heading" />
      <div className="grid gap-3">{each(5, i => <span key={i} className="grid gap-1 tablet:grid-cols-[12rem_1fr]"><BoneText className="w-28 text-caption" />
        <span className="grid gap-1">{each(i === 2 ? 3 : 1, j => <BoneText key={j} className="w-52 text-caption" />)}{i === 1 && <BoneText className="-mt-1 w-32 text-caption tablet:hidden" />}</span></span>)}</div></div>
    <div className={`${CARD} flex items-center gap-3`}><Bone className="size-5 flex-none rounded" /><BoneText className="w-64 text-body" /></div>
    <Footer />
  </Outline>
}

/** Edit schedule and Edit reminder (PlanEdit): the way back, the title, the form and its buttons, then the report days. */
export function PlanEditOutline({ label, part }: { label: string; part: string }) {
  const field = (i: number) => <span key={i} className="grid gap-[7px]"><BoneText className="w-20 text-caption" /><Bone className="h-11 w-full rounded-xl" /></span>
  const reminder = part === 'reminder'
  return <Outline label={label} className="grid max-w-[42rem] gap-5">
    <span className="flex h-11 items-center"><BoneText className="w-28 text-body" /></span>
    <span className="grid gap-1"><BoneText className="w-40 text-card" />{!reminder && <><BoneText className="w-72 text-caption" /><BoneText className="w-40 text-caption tablet:hidden" /></>}</span>
    {reminder ? <div className="grid gap-3"><div className="grid gap-2"><BoneText className="w-36 text-caption" /><span className="flex flex-wrap gap-2">{each(4, i => <Bone key={i} className="h-11 w-28 rounded-full" />)}</span></div>
      <BoneText className="w-72 text-caption" /></div>
      : <><div className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-4">{each(2, field)}</div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4">{field(2)}</div></>}
    <span className="flex justify-end gap-3"><Bone className="h-11 w-20 rounded-full" /><Bone className="h-11 w-20 rounded-full" /></span>
    {!reminder && <div className={cn(CARD_EDGE, 'overflow-hidden')}><BoneText className="mx-5 mb-2 mt-5 w-28 text-body laptop:mx-6" />
      {each(8, i => <span key={i} className="flex min-h-12 items-center gap-3 border-t border-line/60 px-5 py-2.5 laptop:px-6"><Bone className="size-7 flex-none rounded-full" /><BoneText className="w-44 text-body" /></span>)}</div>}
  </Outline>
}
