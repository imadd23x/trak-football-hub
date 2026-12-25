import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { MobileShell, NavBar, LoadError } from '@/components/trak'
import { ParentFamilyContent, ParentLoading } from '@/components/parent/ParentFamily'
import { Arriving } from '@/components/trak/Outline'
import { SeasonOutline } from '@/components/trak/FamilyOutlines'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { useTranslation } from '@/lib/i18n'
import { SeasonPlanSections, seasonSubtitle } from '@/components/player/SeasonPlanSections'
import { SeasonPage } from '@/components/player/SeasonPage'
import { useFamilyLook } from '@/components/trak/FamilyFrame'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { useMarkSeen, useMySeason } from '@/lib/my-season'
import { firstName, type ParentChild } from '@/lib/parent-data'

/* TRAK-400 (Season plan 18/18 build 5/8, spec TRAK-366): the family's Season plan page, opened from the Home card, for
   the child chosen in the picker. The same content as the player's page, written for the family ("Alex's season").
   Read-only; Back is the only control. Opening it clears New for this guardian. Removed objectives never reach it (the
   function leaves them out). No coach note: that is the player's alone, and the function never returns it. */

const font = { fontFamily: 'var(--t-font)' }

function ChildSeason({ child, look }: { child: ParentChild; look: boolean }) {
  const { t } = useTranslation()
  const name = firstName(child)
  const query = useMySeason(child.id)
  const { data: plan, isPending, isError, refetch, isFetching } = query
  const seen = useMarkSeen(child.id)
  // Opening the page is seeing it. It runs when New turns up, once; the re-read after it says New is gone.
  const unseen = plan?.is_new === true
  useEffect(() => { if (unseen) seen.mutate() }, [unseen]) // eslint-disable-line react-hooks/exhaustive-deps
  // TRAK-441 slice 5, behind family_look: the same plan in the coach's page header and cards, without the helper line.
  if (look) return <SeasonPage query={query} home="/parent/home" child={name} />

  if (isPending) return <LoadingSkeleton label={t('common:loadingSeason')} lines={4} />
  if (isError) return <LoadError what={`${name}'s season`} onRetry={() => { void refetch() }} retrying={isFetching} />
  if (!plan) return <p className="text-meta text-ink-2" style={font}>{name}'s coach hasn't shared a season plan yet.</p>
  return <>
    <div className="grid gap-2">
      <h1 className="m-0 text-title font-medium text-ink" style={{ ...font, letterSpacing: '-0.01em' }}>{name}'s season</h1>
      <p className="m-0 text-body text-ink-2" style={font}>{seasonSubtitle(plan)}</p>
    </div>
    <SeasonPlanSections plan={plan} child={name} />
  </>
}

export default function ParentSeason() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { selectedChild } = useParentChildren()
  const look = useFamilyLook()
  return (
    <MobileShell width={look ? 'wide' : 'page'}>
      <div className={look ? 'pb-28' : 'pt-12 pb-28 space-y-5'}>
        {!look && <Link to="/parent/home" className="flex min-h-11 items-center gap-1 text-meta text-ink-2"><ChevronLeft size={16} /> Back</Link>}
        <Arriving outline={look ? <SeasonOutline from={{ label: t('nav:home'), href: '/parent/home' }} /> : <ParentLoading />}><ParentFamilyContent>
          {selectedChild && <ChildSeason key={selectedChild.id} child={selectedChild} look={look} />}
        </ParentFamilyContent></Arriving>
      </div>
      <NavBar role="parent" activeTab="/parent/home" onNavigate={navigate} />
    </MobileShell>
  )
}
