import type { ReactNode } from 'react'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { cn } from '@/lib/utils'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-990: the page of a match, a training or another event while it's read (CoachGame, CoachTrainingPlan, CoachEvent):
   the header they share (Arc's Page header), then the tab the address opens, on its first step. */

/** Logistics, or the page's own tab. */
export type EventTab = 'logistics' | 'plan' | 'evaluation' | 'after'
type Kind = 'match' | 'training' | 'other'

const PLAN_CARD = cn(CARD_EDGE, 'grid gap-4 p-5')
const Pill = () => <Bone className="h-[26px] w-20 rounded-full laptop:h-[27px]" />
const each = (count: number, draw: (i: number) => ReactNode) => Array.from({ length: count }, (_, i) => draw(i))

/** One group of an event's details (EventLogistics): its name, then what's set, `lines` of it; a match's date takes two
 *  lines on a phone (`wraps`). */
const Group = ({ lines = 1, wraps = false }: { lines?: number; wraps?: boolean }) => <div className="flex items-start gap-3 p-4">
  <span className="w-20 flex-none pt-0.5 text-meta laptop:w-[5.5rem]"><BoneText className="w-12" /></span>
  <span className="grid min-h-6 min-w-0 flex-1 content-start gap-1">
    <span><BoneText className={cn('text-body', lines === 1 ? 'w-24' : 'w-44')} />{wraps && <BoneText className="w-16 text-body laptop:hidden" />}</span>
    {each(lines - 1, i => <BoneText key={i} className="w-20 text-meta" />)}
  </span>
</div>

/** An event's details: one card, and beside the side menu the kit and the message in one of their own. */
function Logistics({ kind }: { kind: Kind }) {
  const wide = useSideMenuScreen()
  const card = cn(CARD_EDGE, 'divide-y divide-line'), match = kind === 'match'
  const planned = <><Group lines={match ? 3 : 1} /><Group lines={2} wraps={match} /><Group lines={2} /></>
  const told = <><Group /><Group /></>
  return <>
    <div className="pt-4">{kind === 'other' ? <Bone className="h-11 w-36 rounded-full" /> : <Pill />}</div>
    {wide ? <div className="grid gap-4 pt-4"><div className={card}>{planned}</div><div className={card}>{told}</div></div>
      : <div className={cn(card, 'mt-4')}>{planned}{told}</div>}
  </>
}

/** A plan's steps (Arc's Stepper): a dot each over their names. */
const Steps = ({ count }: { count: number }) => <div className="grid gap-3">
  <span className="flex items-center justify-between">{each(count, i => <Bone key={i} className="size-7 rounded-full" />)}</span>
  <BoneText className="w-28 text-caption" />
</div>

/** Game plan's first step, Tactics & analysis: the instructions, how strong they are, what's known about them. */
const GamePlan = () => <div className="grid gap-5 pt-4">
  <Steps count={3} />
  <div className="grid gap-4">
    <div className={PLAN_CARD}>
      <BoneText className="w-28 text-heading" />
      <span className="grid gap-2"><BoneText className="w-40 text-caption" />
        <span className="flex flex-wrap gap-2">{['w-60', 'w-52', 'w-44'].map(width => <Bone key={width} className={cn('h-11 rounded-full', width)} />)}</span></span>
      <Bone className="h-11 w-full rounded-xl" />
    </div>
    <div className={PLAN_CARD}><BoneText className="w-52 text-heading" /><Bone className="h-[52px] w-full rounded-full" /></div>
    <div className={PLAN_CARD}><BoneText className="w-20 text-heading" /><BoneText className="w-60 text-caption" /><Bone className="h-28 w-full rounded-xl" /></div>
  </div>
</div>

/** Evaluation's first step: the score, then who played. */
const Evaluation = () => <div className="grid gap-5 pt-4">
  <span className="grid grid-cols-3 gap-1.5 tablet:gap-3">{each(3, i => <span key={i} className="border-t-2 border-line pt-3 text-caption"><BoneText className="h-5 w-14" /></span>)}</span>
  <div className="grid gap-4">
    <div className={PLAN_CARD}><BoneText className="w-20 text-heading" />
      <span className="flex gap-4">{each(2, i => <span key={i} className="grid gap-2"><BoneText className="w-16 text-caption" /><Bone className="h-11 w-24 rounded-full" /></span>)}</span></div>
    <div className={PLAN_CARD}><BoneText className="w-28 text-heading" />
      <span className="grid gap-2"><BoneText className="w-12 text-caption" />
        {each(6, i => <span key={i} className="flex h-11 items-center gap-6 pl-3"><Bone className="size-[18px]" /><BoneText className={cn('text-caption', i % 2 ? 'w-20' : 'w-28')} /></span>)}</span></div>
  </div>
</div>

/** Training plan's first part: its name and minutes, the drills to choose from, then the session as it stands. */
const TrainingPlan = () => <div className="grid gap-6 pt-2">
  <Steps count={5} />
  <div className={cn(CARD, 'grid gap-5')}>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <span className="grid gap-2"><BoneText className="w-36 text-caption" /><Bone className="mb-1 h-7 w-40" /></span><Bone className="h-11 w-[220px] rounded-xl" />
    </div>
    <div className="grid gap-3 tablet:grid-cols-2 laptop:grid-cols-4">
      {each(4, i => <span key={i} className="grid gap-1"><Bone className="h-[70px] w-full rounded-xl laptop:h-[85px]" /><span className="flex h-7 items-center px-1"><BoneText className="w-16 text-caption" /></span></span>)}
    </div>
    <div className="flex justify-between border-t border-line pt-4"><Bone className="h-11 w-24 rounded-full" /><Bone className="h-11 w-36 rounded-full" /></div>
  </div>
  <div className={cn(CARD, 'grid gap-4')}><BoneText className="w-28 text-heading" /><Bone className="h-3 w-full rounded-full" />
    <span className="grid gap-2">{each(5, i => <Bone key={i} className="h-[69px] w-full rounded-xl" />)}</span></div>
</div>

/** After training: the register, a player's name to a box, then the plan for those here. */
const AfterTraining = () => <div className="grid gap-6 pt-4 laptop:gap-8">
  <div className={cn(CARD, 'grid gap-3')}><BoneText className="w-36 text-heading" /><BoneText className="w-56 text-caption" />
    <span className="grid gap-2 tablet:grid-cols-2 laptop:grid-cols-3">{each(6, i => <Bone key={i} className="h-14 w-full rounded-xl" />)}</span></div>
  <div className={cn(CARD, 'grid gap-4')}><BoneText className="w-48 text-heading" /><Bone className="h-28 w-full rounded-xl" /></div>
</div>

export function EventPageOutline({ label, kind, tab = 'logistics' }: { label: string; kind: Kind; tab?: EventTab }) {
  // A training's name is a line of its own, so on a phone its status is under it.
  const title = <><Bone className={cn('h-[31px] laptop:h-10', kind === 'training' ? 'w-72' : 'w-44')} /><Pill /></>
  const tabs = kind !== 'other'
  return <Outline label={label}>
    {/* The top row: the way back on a phone, and beside the side menu the title in its place; the page's button. */}
    <div className="flex h-14 items-center justify-between gap-4">
      <BoneText className="w-24 text-caption laptop:hidden" />
      {tabs && <><span className="hidden items-center gap-3.5 laptop:flex">{title}</span><Bone className="h-11 w-40 rounded-full" /></>}
    </div>
    <div className={cn('grid justify-items-start gap-3.5 pb-5 pt-2', tabs && 'laptop:pt-0')}>
      <span className={cn('flex flex-wrap items-center gap-x-3.5 gap-y-2', tabs && 'laptop:hidden')}>{title}</span>
      <span className="grid gap-2"><Bone className="h-[17px] w-64 laptop:h-5 laptop:w-96" /><Bone className="h-[17px] w-40 laptop:hidden" /></span>
    </div>
    {tabs && <div className="-mx-5 grid h-11 grid-cols-3 items-center justify-items-center border-b border-line px-5 tablet:-mx-8 tablet:px-8">
      {each(3, i => <BoneText key={i} className="w-20 text-caption" />)}</div>}
    {tab === 'plan' ? kind === 'training' ? <TrainingPlan /> : <GamePlan /> : tab === 'evaluation' ? <Evaluation /> : tab === 'after' ? <AfterTraining /> : <Logistics kind={kind} />}
  </Outline>
}

/** View, a training's plan at the pitch side: its day and place, then the parts with their minutes, name and picture. */
export const PitchViewOutline = ({ label }: { label: string }) => <Outline label={label} className="grid gap-5 pt-5">
  <BoneText className="h-7 w-40 text-caption" />
  <span className="grid gap-1"><BoneText className="w-12 text-caption" /><BoneText className="w-64 text-title" /><BoneText className="w-72 text-body" /></span>
  <span className="grid gap-3">{each(5, i => <span key={i} className={cn(CARD_EDGE, 'flex flex-wrap gap-4 p-4 tablet:flex-nowrap tablet:p-5')}>
    <span className="grid w-16 flex-none justify-items-center gap-1"><BoneText className="w-12 text-body" /><Bone className="h-7 w-9" /></span>
    <span className="grid min-w-0 flex-1 content-start gap-1.5"><BoneText className="w-28 text-body" /><BoneText className="w-44 text-card" /></span>
    <Bone className="h-40 w-full flex-none rounded-xl tablet:h-32 tablet:w-[220px]" />
  </span>)}</span>
</Outline>
