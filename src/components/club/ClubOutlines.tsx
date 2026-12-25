import { ClubCard } from './ClubShell'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* TRAK-990: the academy's lists as their outlines, in the pages' own cards. */

const COUNT = [0, 1, 2, 3]

/** Overview: a squad a card, its coach under it, its players and assessments at the right, the bands below. */
export function ClubSquadsOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="space-y-3">{COUNT.map(i => <ClubCard key={i} className="p-4">
    <span className="flex items-start justify-between gap-3"><span className="grid"><BoneText className={cn('text-heading', i % 2 ? 'w-20' : 'w-28')} /><BoneText className="w-36 text-meta" /></span>
      <span className="grid justify-items-end"><BoneText className="w-16 text-meta" /><BoneText className="w-28 text-note" /></span></span>
  </ClubCard>)}</Outline>
}

/** Players, and the ones to watch: a face, a name over two lines, the band. */
export function ClubPlayersOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="space-y-2">{[...COUNT, 4, 5].map(i => <ClubCard key={i} className="flex items-center gap-3 p-3">
    <Bone className="size-10 flex-none rounded-full" />
    <span className="grid min-w-0 flex-1"><BoneText className={cn('text-caption', i % 2 ? 'w-24' : 'w-32')} /><BoneText className="w-44 text-note" /><BoneText className="w-24 text-note" /></span>
    <Bone className="h-6 w-14 flex-none rounded-full" />
  </ClubCard>)}</Outline>
}

/** Coaches: a face, a name over their role, three counts, the button. */
export function ClubCoachesOutline() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="space-y-3">{COUNT.map(i => <ClubCard key={i} className="p-4">
    <span className="flex items-center gap-3"><Bone className="size-11 flex-none rounded-full" /><span className="grid"><BoneText className="w-32 text-body" /><BoneText className="w-24 text-note" /></span></span>
    <span className="mt-3 grid grid-cols-3 gap-2">{[0, 1, 2].map(n => <Bone key={n} className="h-[60px] w-full rounded-xl" />)}</span>
    <Bone className="mt-3 h-11 w-full rounded-full" />
  </ClubCard>)}</Outline>
}
