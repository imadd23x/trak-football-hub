import { useId, type ChangeEventHandler, type ReactNode } from 'react'
import { AREA_WORD, FOUR_STAGES } from '@/lib/rating-areas'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { ChevronDown, Users } from 'lucide-react'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { BandPill } from '@/components/trak'
import { HomeTitle } from '@/components/trak/HomeHeader'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { TeamSwitcher } from '@/components/arc/team-switcher/team-switcher'
import { scoreColor, scoreToBand } from '@/lib/rating-engine'
import { BANDS } from '@/lib/types'
import type { ParentAssessment } from '@/lib/parent-data'
import { useTranslation } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'
import { LoadAlert } from '@/components/trak/LoadError'
import { Bone, BoneText, Outline } from '@/components/trak/Outline'
import { EmptyState } from '@/components/arc/empty-state/empty-state'

export function ParentLoadError({ onRetry, message }: {
  onRetry: () => void
  message?: string
}) {
  const { t } = useTranslation()
  return <LoadAlert className="my-4" title={message ?? t('family:childLoadFailed')} onRetry={onRetry}>{t('family:checkConnection')}</LoadAlert>
}

/** A part that comes later than its page (another child chosen): grey lines. A page has its own outline (ParentOutlines). */
export function ParentLoading() {
  const { t } = useTranslation()
  return <Outline label={t('common:loading')} className="grid gap-3 py-6">
    <BoneText className="w-40 text-body" /><BoneText className="w-full text-body" /><BoneText className="w-2/3 text-body" />
  </Outline>
}

/* TRAK-181: a family's child picker. A native select (on iPhone a tap opens
   iOS's own picker), drawn by Trak: Safari otherwise keeps its own small grey
   bar and ignores the height and padding Chrome honours. Same pattern as the
   coach's selects. */
export function FamilySelect({ id, value, onChange, disabled, children }: {
  id: string
  value: string
  onChange: ChangeEventHandler<HTMLSelectElement>
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <div className="relative">
      <select id={id} value={value} onChange={onChange} disabled={disabled}
        className="w-full min-h-11 appearance-none rounded-xl border border-border bg-card pl-3 pr-10 text-caption text-foreground focus-visible:ring-2 focus-visible:ring-primary">
        {children}
      </select>
      <ChevronDown size={16} aria-hidden data-testid="family-select-chevron"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
    </div>
  )
}

export function ParentChildSelector() {
  const { t } = useTranslation()
  const { children, selectedChild, selectChild } = useParentChildren()
  const id = useId()
  if (!selectedChild) return null
  return (
    <div className="mb-4">
      <label htmlFor={id} className="block text-note text-muted-foreground mb-2">{t('family:following')}</label>
      <FamilySelect id={id} value={selectedChild.id} onChange={event => selectChild(event.target.value)}>
        {children.map(child => <option key={child.id} value={child.id}>{child.name}</option>)}
      </FamilySelect>
    </div>
  )
}

// TRAK-163: the child's name at the top of parent Home; with siblings it is
// Arc's dropdown menu and switches the child everywhere, like the selector.
export function ParentChildSwitcher() {
  const { t } = useTranslation()
  const { children, selectedChild, selectChild, loading } = useParentChildren()
  if (loading) return <BoneText className="w-32 text-heading" />
  if (!selectedChild) return <HomeTitle>{t('nav:home')}</HomeTitle>
  if (children.length < 2) return <HomeTitle>{selectedChild.name}</HomeTitle>
  return (
    <div className="arc min-w-0" role="group" aria-label={t('family:following')}>
      <DropdownMenu label={selectedChild.name}
        items={children.map(child => ({ label: child.name, onSelect: () => selectChild(child.id) }))} />
    </div>
  )
}

/** TRAK-441 slice 2 (spec, Imad 12 Nov): the parent picks the child with the coach's squad switcher, in the side menu
 *  where the coach picks a squad. The pick is the one every parent page follows. */
export function ChildSwitcher() {
  const { t } = useTranslation()
  const { children, selectedChild, selectChild, loading } = useParentChildren()
  if (loading) return <Bone className="h-11 w-full rounded-xl" />
  if (!selectedChild) return null
  const initials = (name: string) => name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
  return <TeamSwitcher className="arc" size="compact" manage={false} noun={{ one: t('family:childOne'), many: t('family:childMany') }} searchLabel={t('family:findChild')}
    words={{
      menu: t('family:pickerMenu'), current: t('family:pickerCurrent'), noMatch: query => t('family:pickerNoMatch', { query }),
      switching: t('family:pickerSwitching'), switchingTo: name => t('family:pickerSwitchingTo', { name }),
      switchedTo: name => t('family:pickerSwitchedTo', { name }), failed: t('family:pickerFailed'), failedTo: name => t('family:pickerFailedTo', { name }),
    }}
    value={selectedChild.id} onSwitch={async () => {}}
    onValueChange={selectChild} workspaces={children.map(child => ({ id: child.id, name: child.name,
      logo: <span aria-hidden="true" style={{ fontSize: '.4em', fontWeight: 500 }}>{initials(child.name)}</span> }))} />
}

export function ParentFamilyContent({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const family = useParentChildren()
  if (family.loading) return <ParentLoading />
  if (family.error) return <ParentLoadError message={t('family:linkedFailed')} onRetry={family.retry} />
  if (!family.selectedChild) return (
    // TRAK-98: roster guardians approve before the child has an account, so "open the parent invite" was the wrong instruction.
    <EmptyState className="arc" icon={<Users size={24} strokeWidth={1.5} />} title={t('family:noChildYet')} description={t('family:noChildText')} />
  )
  return <>{children}</>
}

export function ParentRating({ rating, missing }: { rating: number | null | undefined; missing?: string }) {
  const { t } = useTranslation()
  return rating == null || !Number.isFinite(rating)
    ? <span className="text-note text-muted-foreground">{missing ?? t('family:notRated')}</span>
    : <BandPill band={scoreToBand(rating)} />
}

/** The six category bands of one assessment. Bands only: parents never see the coach's message (TRAK-63). */
export function ParentAssessmentBands({ assessment }: { assessment: ParentAssessment }) {
  const { t } = useTranslation()
  // TRAK-813: a four-area assessment leaves work rate and coachability empty, so those two aren't shown for it.
  const four = assessment.work_rate == null && assessment.coachability == null
  // TRAK-815: stages (U12 and under), each as three steps.
  if (assessment.scale === 'stages') return <div className="space-y-3">
    {FOUR_STAGES.keys.map(key => <CategoryBar key={key} label={t(AREA_WORD[key])} stage={assessment[key]} />)}
  </div>
  return (
    <div className="space-y-3">
      {[
        { label: t('coachAssess:sliderWorkRate'), score: assessment.work_rate, six: true },
        { label: t('coachHome:attributeTactical'), score: assessment.tactical },
        { label: t('coachHome:attributeAttitude'), score: assessment.attitude },
        { label: t('coachHome:attributeTechnical'), score: assessment.technical },
        { label: t('coachHome:attributePhysical'), score: assessment.physical },
        { label: t('coachAssess:sliderCoachability'), score: assessment.coachability, six: true },
      ].filter(category => !(four && 'six' in category)).map(category => {
        const score = category.score
        const rated = score != null && Number.isFinite(score)
        const band = rated ? BANDS.find(item => item.word.toLowerCase() === scoreToBand(score)) : null
        return <div key={category.label} className="flex items-center gap-3">
          <span className="w-24 text-note text-muted-foreground">{category.label}</span>
          <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden" aria-hidden="true">
            {rated && <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(10, score)) * 10}%`, backgroundColor: scoreColor(score) }} />}
          </div>
          <span className={`text-note w-20 text-right ${band ? 'text-ink' : 'text-muted-foreground'}`}>{band ? bandWord(band.word) : t('coachSquad:notAssessed')}</span>
        </div>
      })}
    </div>
  )
}
