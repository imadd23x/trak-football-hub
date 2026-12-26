import { PlanCardBones } from '@/components/coach/home/SeasonPlanCard'
import { Bone, BoneEvents, BoneSection, BoneText, Outline } from '@/components/trak/Outline'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-990: the coach's pages whose parts read on their own, each as one outline (Arriving, Outline.tsx). The pages that
   read once keep theirs beside them (SquadOutline, SeasonPlanOutline, ReportsOutline, HeroListOutline). */

/** Home: the to-dos (the first in its own block), the next seven days, the season plan. */
export function CoachHomeOutline({ className }: { className?: string }) {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className={cn('grid', className)}>
    <div className="grid gap-3">
      <span className="flex h-11 items-center justify-between"><BoneText className="w-14 text-heading" /><BoneText className="w-28 text-caption" /></span>
      <Bone className="h-[195px] w-full rounded-2xl laptop:h-[99px]" />
      <div className={cn('divide-y divide-line/60 overflow-hidden', CARD_EDGE)}>
        {[0, 1, 2].map(i => <div key={i} className="flex items-center gap-4 px-4 py-3.5 laptop:px-5 laptop:py-4">
          <span className="grid min-w-0 flex-1"><BoneText className={cn('text-body', i % 2 ? 'w-40' : 'w-32')} /><BoneText className="w-36 text-caption" /></span>
          <Bone className="h-11 w-28 flex-none rounded-full" />
        </div>)}
        <div className="flex items-center gap-3 p-4 laptop:px-5"><Bone className="size-8 rounded-full" /><BoneText className="w-24 text-body" /></div>
      </div>
    </div>
    <div className="grid gap-3">
      <span className="flex h-9 items-center justify-between"><BoneText className="w-24 text-heading" /><BoneText className="w-20 text-caption" /></span>
      <BoneEvents rows={3} end="status" />
    </div>
    <BoneSection><PlanCardBones /></BoneSection>
  </Outline>
}

/** Events, under the chosen day: nothing planned, the most common day, as its empty state draws it. */
export const DayBones = () => <div className={cn('grid h-[186px] content-center justify-items-center gap-5 laptop:h-[222px]', CARD_EDGE)}>
  <Bone className="size-12 rounded-xl" /><span className="grid justify-items-center gap-2"><BoneText className="w-32 text-body" /><BoneText className="w-44 text-caption" /></span>
</div>

/** Feedback's players, each with why: the filter and a table on a laptop (`table`), a list of blocks on a phone. */
export function FeedbackBones({ label, table, rows = 6 }: { label: string; table: boolean; rows?: number }) {
  if (!table) return <Outline label={label} className="flex flex-col gap-2 tablet:grid tablet:grid-cols-2">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
      <Bone className="size-7 flex-none rounded-full" />
      <span className="grid min-w-0 flex-1 gap-1"><span className="flex items-baseline justify-between gap-2"><BoneText className={cn('text-meta', i % 2 ? 'w-24' : 'w-32')} /><BoneText className="w-14 text-meta" /></span>
        <BoneText className="w-44 text-note" /></span>
    </div>)}
  </Outline>
  return <Outline label={label} className="grid gap-3">
    <span className="flex gap-2">{['w-16', 'w-24', 'w-24', 'w-28'].map((width, i) => <Bone key={i} className={cn('h-10 rounded-full', width)} />)}</span>
    <div>
      <BoneText className="my-2 w-20 text-caption" />
      {Array.from({ length: rows }, (_, i) => <div key={i} className="flex h-[65px] items-center gap-3 border-t border-line">
        <Bone className="size-7 flex-none rounded-full" /><BoneText className={cn('text-meta', i % 2 ? 'w-24' : 'w-32')} /><BoneText className="ml-auto w-1/3 text-note" /><Bone className="h-9 w-20 flex-none rounded-full" />
      </div>)}
    </div>
  </Outline>
}

/** Assess, a player's bands: one slider each under its name, two beside each other from a tablet; then the overall band. */
export const BandBones = ({ areas }: { areas: number }) => <>
  <div className={cn(CARD, 'space-y-5 tablet:grid tablet:grid-cols-2 tablet:gap-x-10 tablet:gap-y-5 tablet:space-y-0')}>
    {Array.from({ length: areas }, (_, i) => <span key={i} className="grid gap-2"><BoneText className="w-24 text-caption" /><Bone className="h-11 w-full rounded-xl" /></span>)}
  </div>
  <div className={cn(CARD, 'flex items-center justify-between gap-4')}><BoneText className="w-24 text-body" /><BoneText className="w-40 text-caption" /></div>
</>

/** Assess, the player chosen: their face, name and place, and Change. */
export const ChosenPlayerBones = () => <div className={cn(CARD_EDGE, 'flex items-center gap-3 rounded-xl p-3')}>
  <Bone className="size-9 flex-none rounded-full" /><span className="grid min-w-0 flex-1"><BoneText className="w-36 text-body" /><BoneText className="w-28 text-note" /></span>
  <Bone className="h-11 w-24 flex-none rounded-full" />
</div>

/** Assess, before a player is picked: the box to pick one, under its name. */
export const PickerBones = () => <div className="grid gap-2"><BoneText className="w-14 text-caption" /><Bone className="h-11 w-full rounded-xl" /></div>
