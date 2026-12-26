import { Bone, BoneRows, BoneText, Outline } from '@/components/trak/Outline'
import { BoneCounts, BoneLatestReport, BoneReportRows, BoneSeasonPlan, BoneWeek } from '@/components/trak/FamilyOutlines'
import { familyColumns, familyStack } from '@/components/trak/FamilyPage'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-990: the player's pages where the academy's player_frame switch is off, each as its own outline (Arriving,
   Outline.tsx). The frame's own are in PlayerOutlines.tsx; the page's title and the bell are there from the start. */

const COLUMN = 'grid grid-cols-[minmax(0,1fr)] gap-6 laptop:gap-8'

/** Home: the week, a task from the coach, the season plan, the latest report, the season's counts. */
export function UnframedHomeOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="grid grid-cols-[minmax(0,1fr)] gap-5 laptop:gap-6">
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5">
      <BoneWeek slot />
      <div className={CARD_EDGE}>
        <span className="block px-5 pb-4 pt-5"><BoneText className="w-24 text-heading" /></span>
        <span className="grid justify-items-start gap-3 border-t border-line px-5 py-4"><span className="grid gap-1.5"><BoneText className="w-52 text-body" /><BoneText className="w-60 text-caption" /></span>
          <Bone className="h-11 w-20 rounded-full" /></span>
      </div>
      <BoneSeasonPlan />
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-5"><BoneLatestReport /><BoneCounts /></div>
  </Outline>
}

/** Matches: the next one, the one after it, then those played, each with its score first. */
export function UnframedMatchesOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className={COLUMN}>
    <div className={CARD}><BoneText className="w-28 text-heading" /><BoneText className="mt-3 w-40 text-card leading-tight" />
      <span className="mt-2 grid"><BoneText className="w-full max-w-md text-body" /><BoneText className="w-24 text-body laptop:hidden" /></span>
      <Bone className="mt-4 h-11 w-28 rounded-full" /></div>
    <div className="grid gap-2"><BoneText className="w-28 text-heading" /><BoneRows rows={1} room="px-5 py-3" /></div>
    <div className="grid gap-2"><BoneText className="w-40 text-heading" /><div className={cn('divide-y divide-line', CARD_EDGE)}>
      {[0, 1, 2, 3].map(i => <span key={i} className="flex items-center gap-3 px-5 py-3"><span className="w-[4.75rem] flex-none"><Bone className="h-[22px] w-10" /></span>
        <span className="grid min-w-0 flex-1 gap-0.5"><BoneText className={cn('text-body', i % 2 ? 'w-28' : 'w-36')} /><BoneText className="w-40 text-caption" /></span></span>)}
    </div></div>
  </Outline>
}

/** Trainings: how many the player was at and the latest four, then the catalogue. */
export function UnframedTrainingsOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className={COLUMN}>
    <div className={CARD}>
      <span className="flex items-center justify-between gap-3"><BoneText className="w-32 text-heading" /><BoneText className="w-16 text-caption" /></span>
      <Bone className="mt-3 h-[7px] w-full" />
      <div className="mt-2 divide-y divide-line">{[0, 1, 2, 3].map(i => <span key={i} className="flex items-center justify-between gap-3 py-2.5"><BoneText className="w-20 text-body" /><Bone className="h-[22px] w-16 rounded-full" /></span>)}</div>
    </div>
    <div className="grid gap-2"><BoneText className="w-28 text-heading" /><div className="grid grid-cols-2 gap-4">
      {Array.from({ length: 8 }, (_, i) => <span key={i} className={cn(CARD, 'flex items-center justify-between gap-2')}><BoneText className={cn('text-body', i % 3 ? 'w-20' : 'w-24')} /><BoneText className="w-6 text-caption" /></span>)}
    </div></div>
  </Outline>
}

/** Profile: who they are, their reports, then the Account rows. */
export function UnframedProfileOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className={familyColumns}>
    <div className={familyStack}>
      <div className={cn(CARD, 'flex items-center gap-4')}><Bone className="size-[88px] flex-none rounded-full" />
        <span className="grid min-w-0 flex-1 gap-0.5"><BoneText className="w-36 text-card" /><BoneText className="w-28 text-body" /><BoneText className="w-44 text-caption" /><BoneText className="w-28 text-caption laptop:hidden" /></span></div>
      <div className="grid gap-2"><BoneText className="w-24 text-heading" /><BoneReportRows /></div>
    </div>
    <div className="grid gap-2"><BoneText className="w-24 text-heading" /><BoneRows rows={6} one room="min-h-[52px] px-5 py-3" /></div>
  </Outline>
}
