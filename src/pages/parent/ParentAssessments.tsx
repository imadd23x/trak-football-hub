import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { MobileShell, NavBar } from '@/components/trak'
import { ParentChildSelector, ParentFamilyContent, ParentLoadError, ParentLoading, ParentRating } from '@/components/parent/ParentFamily'
import { useParentAssessments } from '@/hooks/useParentAssessments'
import { formatParentDate } from '@/lib/parent-data'
import { useFamilyLook } from '@/components/trak/FamilyFrame'
import { FamilyPage } from '@/components/trak/FamilyPage'
import { Arriving } from '@/components/trak/Outline'
import { AllReportsOutline } from '@/components/parent/ParentOutlines'
import { ReportsList } from '@/components/player/LatestEvaluation'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { useTranslation } from '@/lib/i18n'
import { Button } from '@/components/arc/button/button'

/** TRAK-530 (Reports 7/10), the new look: All assessments is All reports, the chosen child's, under Profile. */
function AllReports() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { selectedChild } = useParentChildren()
  return <MobileShell width="wide">
    <div className="pb-28">
      <FamilyPage title={t('common:allReports')} from={{ label: t('nav:profile'), href: '/parent/profile' }}>
        <Arriving outline={<AllReportsOutline />}><ParentFamilyContent>
          {selectedChild && <ReportsList key={selectedChild.id} childId={selectedChild.id} as="parent" />}
        </ParentFamilyContent></Arriving>
      </FamilyPage>
    </div>
    <NavBar role="parent" activeTab="/parent/profile" onNavigate={navigate} />
  </MobileShell>
}

export default function ParentAssessments() {
  return useFamilyLook() ? <AllReports /> : <AssessmentHistory />
}

function AssessmentHistory() {
  const navigate = useNavigate()
  const location = useLocation()
  const query = useParentAssessments()
  const [paging, setPaging] = useState(false)
  const loadMore = async () => {
    setPaging(true)
    try {
      // Recheck displayed pages first: permissions may have changed since the
      // last page. A withdrawn child's old cached bands must not stay visible.
      const current = await query.refetch()
      if (!current.isError && current.data?.pages.at(-1)?.hasMore) await query.fetchNextPage()
    } finally { setPaging(false) }
  }
  const pages = query.data?.pages ?? []
  const assessments = [...new Map(pages.flatMap(page => page.assessments).map(row => [row.id, row])).values()]
  return <MobileShell>
    <div className="pt-3 pb-4">
      <Link to="/parent/home" className="inline-flex min-h-11 items-center text-caption text-muted-foreground">Back to home</Link>
      <h1 className="text-card text-foreground mb-5">Assessments</h1>
      <ParentChildSelector />
      <ParentFamilyContent>
        {query.isError && !query.isFetchNextPageError ? <ParentLoadError message="Couldn't load assessments." onRetry={() => { void query.refetch() }} />
          : query.isPending ? <ParentLoading />
            : assessments.length === 0 ? <p className="py-6 text-caption text-muted-foreground">No assessments are available for this child.</p>
              : <ul aria-label="Assessment history" className="divide-y divide-border">
                {assessments.map(row => <li key={row.id}>
                  <Link to={`/parent/assessment/${encodeURIComponent(row.id)}`} className="flex items-center justify-between gap-3 min-h-11 py-4 focus-visible:ring-2 focus-visible:ring-primary">
                    {/* TRAK-194: the date leads; the coach isn't named. */}
                    <p className="min-w-0 text-caption text-foreground">{formatParentDate(row.created_at)}</p>
                    {row.scale !== 'stages' && <ParentRating rating={row.coach_rating} missing="Not assessed" />}
                  </Link>
                </li>)}
              </ul>}
        {query.isFetchNextPageError ? <ParentLoadError message="Couldn't load older assessments." onRetry={() => { void loadMore() }} />
          : !query.isError && query.hasNextPage && <Button type="button" loading={paging || query.isFetchingNextPage} onClick={() => { void loadMore() }} variant="secondary" className="arc mt-4 w-full">Load more</Button>}
      </ParentFamilyContent>
    </div>
    <NavBar role="parent" activeTab={location.pathname} onNavigate={navigate} />
  </MobileShell>
}
