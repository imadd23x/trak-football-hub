import { Bone, BoneRows, BoneText, BONE_CARD, BONE_EDGE, Outline } from '@/components/trak/Outline'
import { FamilyPageOutline, familyColumns, familyStack } from '@/components/trak/FamilyPage'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* TRAK-990: the shapes a player's and a parent's pages share, for their outlines (Outline.tsx). Each is as tall as what
   comes in its place, so nothing moves. */

/** The week picker: its title, dates and arrows, the seven days, then the chosen day with nothing planned: a line in the
 *  player's look, a row (`slot`) in a parent's. */
export function BoneWeek({ slot = false }: { slot?: boolean }) {
  return <div className="[container-type:inline-size]"><div className={cn('overflow-hidden', BONE_EDGE)}>
    <div className="flex items-center justify-between gap-4 px-4 pb-3 pt-4 [@container_(min-width:521px)]:px-5 [@container_(min-width:521px)]:pb-4 [@container_(min-width:521px)]:pt-5">
      <span className="grid gap-2"><Bone className="h-[23px] w-28" /><Bone className="h-[21px] w-36 laptop:h-6" /></span>
      <span className="flex gap-1"><Bone className="size-9 rounded-full" /><Bone className="size-9 rounded-full" /></span>
    </div>
    <div className="grid grid-cols-7 gap-1 px-3 [@container_(min-width:521px)]:gap-1.5 [@container_(min-width:521px)]:px-5">
      {Array.from({ length: 7 }, (_, i) => <Bone key={i} className="h-[65px] rounded-xl laptop:h-[76px]" />)}
    </div>
    <div className="mt-4 border-t border-line px-4 pt-3.5 [@container_(min-width:521px)]:px-5"><Bone className="h-[21px] w-40 laptop:h-6" /></div>
    {slot ? <div className="px-3 pb-[14px] pt-2.5"><Bone className="h-14 w-full rounded-xl" /></div> : <div className="px-5 pb-5"><BoneText className="w-32 text-caption" /></div>}
  </div></div>
}

/** Four rating bands as bars (BandBars): the area over its bar. */
export const BoneBands = () => <div className="grid gap-2.5">{[0, 1, 2, 3].map(i => <span key={i} className="grid gap-1">
  <BoneText className={cn('text-caption', i % 2 ? 'w-16' : 'w-20')} /><Bone className="h-1.5 w-full" /></span>)}</div>

/** The words of a list's row, `long` ones on two lines on a phone, and the status at its right. */
export const BoneStatusRow = ({ long = false, className }: { long?: boolean; className?: string }) => <span className={cn('flex items-start justify-between gap-3', className)}>
  <span className="grid flex-1"><BoneText className="w-44 text-body" />{long && <BoneText className="w-16 text-body laptop:hidden" />}</span><Bone className="h-[22px] w-20 flex-none rounded-full" /></span>

/** The season plan on Home (MySeasonCard, a parent's too): the squad's objectives, then theirs. */
export const BoneSeasonPlan = () => <div className={cn('mb-3.5 grid gap-3 p-4', BONE_EDGE)}>
  <BoneText className="w-28 text-heading" />
  <span className="grid gap-2.5"><BoneText className="w-36 text-body" />{[0, 1].map(i => <BoneText key={i} className={cn('text-body', i ? 'w-32' : 'w-56')} />)}</span>
  <span className="border-t border-line" />
  <span className="grid gap-2.5"><BoneText className="w-36 text-body" />{[0, 1].map(i => <BoneStatusRow key={i} long={!!i} />)}</span>
  <Bone className="h-[50px] w-40 justify-self-end rounded-full" />
</div>

/** Home's latest report: its month, the bands, the link to it. */
export const BoneLatestReport = () => <div className={cn(BONE_CARD, 'grid gap-4')}>
  <span className="flex items-center justify-between gap-3"><BoneText className="w-32 text-heading" /><BoneText className="w-20 text-caption" /></span>
  <BoneBands /><span className="flex h-11 items-center"><BoneText className="w-24 text-caption" /></span>
</div>

/** Home's season so far: matches, starts, trainings. */
export const BoneCounts = () => <div className="grid gap-2"><BoneText className="w-36 text-heading" /><span className="flex flex-wrap gap-3">{[0, 1, 2].map(i =>
  <span key={i} className={cn(BONE_CARD, 'min-w-[7.5rem] flex-1')}><BoneText className="w-16 text-caption" /><Bone className="mt-2 h-11 w-14" /></span>)}</span></div>

/** The reports sent, one row each: its month, its day. */
export const BoneReportRows = () => <BoneRows rows={3} one room="min-h-[52px] px-5 py-3" end={<BoneText className="w-20 text-body" />} />

/** Settings' rows (SettingsList): on a laptop a list beside the opened one; on a phone an opened row (`opened`) is a page
 *  of its own. */
export function BoneSettings({ rows, opened = false }: { rows: number; opened?: boolean }) {
  const lines = Array.from({ length: rows }, (_, i) => i)
  return <>
    <div className={cn('divide-y divide-line laptop:hidden', BONE_EDGE)}>
      {lines.slice(0, opened ? 4 : rows).map(i => <span key={i} className="flex min-h-[52px] items-center gap-3 px-5 py-3">
        <Bone className="size-[18px] flex-none" /><BoneText className={cn('text-body', i % 2 ? 'w-28' : 'w-36')} /></span>)}
    </div>
    <div className={cn('hidden grid-cols-[280px_minmax(0,1fr)] laptop:grid', BONE_EDGE)}>
      <span className="grid content-start gap-0.5 border-r border-line p-3">{lines.map(i => <span key={i} className="flex min-h-11 items-center gap-3 px-3 py-1.5">
        <Bone className="size-[18px] flex-none" /><BoneText className={cn('text-body', i % 2 ? 'w-28' : 'w-36')} /></span>)}</span>
      <span className="grid min-h-[420px] content-start gap-5 px-7 pb-7 pt-6"><BoneText className="w-36 text-heading" />
        {[0, 1, 2, 3].map(i => <BoneText key={i} className={cn('text-body', i % 2 ? 'w-64' : 'w-80')} />)}</span>
    </div>
  </>
}

/** A player's Settings: their card over the rows. */
export function SettingsOutline({ opened = false }: { opened?: boolean }) {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="grid grid-cols-[minmax(0,1fr)] gap-6">
    <div className={cn(BONE_CARD, 'flex items-center gap-4', opened && 'hidden laptop:flex')}>
      <Bone className="size-16 flex-none rounded-xl" />
      <span className="grid min-w-0 flex-1 gap-0.5"><BoneText className="w-36 text-card" /><BoneText className="w-28 text-body" /><BoneText className="w-48 text-meta" /><BoneText className="w-24 text-meta laptop:hidden" /></span>
    </div>
    <BoneSettings rows={8} opened={opened} />
  </Outline>
}

type From = Parameters<typeof FamilyPageOutline>[0]['from']

/** My season, or a child's (SeasonPage): the position, their objectives, the squad's beside them on a laptop. */
export function SeasonOutline({ from }: { from: From }) {
  return <FamilyPageOutline from={from} facts={1}><div className={familyColumns}>
    <div className={familyStack}>
      <div className={BONE_CARD}><BoneText className="w-28 text-heading" /><span className="mt-3 flex gap-2"><Bone className="h-7 w-24 rounded-full" /><Bone className="h-7 w-36 rounded-full" /></span></div>
      <div className={BONE_CARD}><BoneText className="w-32 text-heading" /><div className="mt-2 divide-y divide-line">{[0, 1].map(i => <BoneStatusRow key={i} long={!!i} className="items-center py-3" />)}</div></div>
    </div>
    <div className={BONE_CARD}><BoneText className="w-36 text-heading" />
      <div className="mt-3 grid gap-4">{[0, 1].map(i => <span key={i} className="grid gap-1"><BoneText className={cn('text-body', i ? 'w-36' : 'w-56')} /><BoneText className="w-44 text-caption" /></span>)}</div></div>
  </div></FamilyPageOutline>
}

/** A match (FamilyMatch) with its `tabs`, or a training with none: where it is, then what this reader can do about it. */
export function EventOutline({ from, tabs }: { from: From; tabs: number }) {
  return <FamilyPageOutline from={from} facts={2} tabs={tabs}><div className={cn(BONE_CARD, 'grid gap-4')}>
    <span className="flex h-11 items-center"><BoneText className="w-28 text-meta" /></span>
    <span className="flex items-center justify-between gap-3"><span className="grid flex-1"><BoneText className="w-40 text-caption" /><BoneText className="w-32 text-caption laptop:hidden" /><BoneText className="w-16 text-caption laptop:hidden" /></span>
      <Bone className="h-11 w-28 flex-none rounded-full" /></span>
  </div></FamilyPageOutline>
}

/** An assessment: its four areas as bars; `note`: what the coach wrote to them, beside it on a laptop. */
export const AssessmentOutline = ({ from, note = false }: { from: From; note?: boolean }) => <FamilyPageOutline from={from} facts={1}><div className={familyColumns}>
  <div className={BONE_CARD}><BoneText className="mb-3 w-20 text-heading" /><BoneBands /></div>
  {note && <div className={BONE_CARD}><BoneText className="w-44 text-heading" /><BoneText className="mt-2 w-60 text-body" /></div>}
</div></FamilyPageOutline>

/** An old match's details (PlayerMatchDetail): the score, the match's facts, goals and assists. */
export function MatchOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="space-y-3">
    <div className={BONE_CARD}><BoneText className="w-36 text-caption" /><Bone className="mt-2 h-11 w-28" /></div>
    <div className={cn(BONE_CARD, 'grid gap-3')}><BoneText className="w-24 text-heading" />{[0, 1, 2, 3, 4].map(i => <span key={i} className="flex items-center justify-between gap-3"><BoneText className={cn('text-caption', i % 2 ? 'w-16' : 'w-24')} /><BoneText className="w-20 text-caption" /></span>)}</div>
    <div className="grid grid-cols-2 gap-3">{[0, 1].map(i => <div key={i} className={BONE_CARD}><BoneText className="w-14 text-caption" /><BoneText className="mt-1 w-6 text-card leading-tight" /></div>)}</div>
  </Outline>
}
