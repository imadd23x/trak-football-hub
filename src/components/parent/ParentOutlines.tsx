import { Bone, BoneEvents, BoneRows, BoneText, Outline } from '@/components/trak/Outline'
import { BoneCounts, BoneLatestReport, BoneReportRows, BoneSeasonPlan, BoneSettings, BoneWeek } from '@/components/trak/FamilyOutlines'
import { FamilyPageOutline } from '@/components/trak/FamilyPage'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-990: each parent page as its own outline (Arriving, Outline.tsx), in the page's own grid: the cards, headings and
   rows where the real ones land. The page's title and the child's name aren't here: they're there from the start. */

/** Home: the week, the season plan, the latest report, the season's counts, the latest award. */
export function ParentHomeOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="grid grid-cols-[minmax(0,1fr)] gap-5 laptop:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] laptop:items-start laptop:gap-6">
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
      <BoneWeek slot />
      <BoneSeasonPlan />
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
      <BoneLatestReport />
      <BoneCounts />
      <div className="mt-5 grid gap-2"><BoneText className="w-28 text-heading" /><div className={cn(CARD, 'grid gap-2')}><BoneText className="w-40 text-caption" /><BoneText className="w-28 text-note" /><BoneText className="w-20 text-note" /></div></div>
    </div>
  </Outline>
}

/** Events: two weeks of events, then the matches played and the trainings. */
export function ParentEventsOutline() {
  const { t } = useTranslation()
  const part = (key: string, rows: JSX.Element) => <div key={key} className="grid content-start gap-2"><BoneText className="w-32 text-heading" />{rows}</div>
  return <Outline label={t('common:loading')} className="grid grid-cols-[minmax(0,1fr)] gap-6 laptop:grid-cols-2 laptop:items-start laptop:gap-8">
    {['this week', 'next week'].map(week => part(week, <BoneEvents rows={3} end="button" />))}
    {['matches', 'trainings'].map(past => part(past, <BoneRows rows={3} room="px-5 py-3" />))}
  </Outline>
}

/** Profile: who they are, their children, the reports, then the Settings rows; on a phone an opened row alone. */
export function ParentProfileOutline() {
  const { t } = useTranslation()
  const line = (wide: string, row: JSX.Element) => <div className="grid content-start gap-2"><BoneText className={cn('text-heading', wide)} />{row}</div>
  return <Outline label={t('common:loading')} className="grid max-w-[1000px] grid-cols-[minmax(0,1fr)] gap-6 laptop:gap-8">
    <div className={cn(CARD, 'flex items-center gap-4')}><Bone className="size-12 flex-none rounded-full" />
      <span className="grid min-w-0 flex-1 gap-0.5"><BoneText className="w-40 text-card" /><BoneText className="w-16 text-body" /><BoneText className="w-28 text-meta" /></span></div>
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 laptop:gap-8 [@media(min-width:1280px)]:grid-cols-2 [@media(min-width:1280px)]:items-start">
      {/* The child: on a phone their consent is under the name. */}
      {line('w-32', <div className={cn('flex items-center gap-3 px-5 py-3', CARD_EDGE)}><Bone className="size-9 flex-none rounded-full" />
        <span className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1.5"><span className="grid flex-auto basis-full gap-0.5 laptop:basis-auto"><BoneText className="w-32 text-body" /><BoneText className="w-24 text-caption" /></span>
          <Bone className="h-[22px] w-28 rounded-full" /></span></div>)}
      {line('w-36', <BoneReportRows />)}
    </div>
    {line('w-24', <BoneSettings rows={6} />)}
  </Outline>
}

type From = Parameters<typeof FamilyPageOutline>[0]['from']

/** A child's page: the squad, the position and the coach, then this parent's consent. */
export const ChildOutline = ({ from }: { from: From }) => <FamilyPageOutline from={from}><div className="grid max-w-[640px] grid-cols-[minmax(0,1fr)] gap-6">
  <div className={cn('divide-y divide-line px-5 laptop:px-6', CARD_EDGE)}>{[0, 1, 2].map(i => <span key={i} className="flex min-h-[52px] items-center justify-between gap-4"><BoneText className="w-16 text-body" /><BoneText className="w-24 text-body" /></span>)}</div>
  <div className={cn(CARD, 'grid justify-items-start gap-3')}><BoneText className="w-56 text-heading" /><BoneText className="w-60 text-body" />
    <span className="grid w-full gap-1"><span className="flex h-11 items-center justify-between"><BoneText className="w-32 text-body" /><Bone className="h-6 w-[42px] rounded-full" /></span>
      <span><BoneText className="w-full text-body" /><BoneText className="w-20 text-body laptop:hidden" /></span></span>
    <Bone className="h-11 w-60 rounded-full" /></div>
</div></FamilyPageOutline>

/** All reports, under Profile. */
export const AllReportsOutline = () => {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')}><BoneReportRows /></Outline>
}

/** Consent with nothing to approve: what it says, and the way home. */
export const ConsentOutline = ({ from }: { from: From }) => <FamilyPageOutline from={from}>
  <BoneText className="w-56 text-body" /><BoneText className="mt-1 w-full max-w-md text-body" /><Bone className="mt-5 h-[50px] w-32 rounded-full" />
</FamilyPageOutline>
