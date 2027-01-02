import { useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { UserRound } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useParentChildren } from '@/contexts/ParentChildrenContext'
import { MobileShell, NavBar } from '@/components/trak'
import { ParentFamilyContent } from '@/components/parent/ParentFamily'
import { FamilyPage, FamilyPageOutline } from '@/components/trak/FamilyPage'
import { Arriving } from '@/components/trak/Outline'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { ReportBody, ReportBones } from '@/components/coach/squad/PlayerReport'
import { useFamilyFeature } from '@/components/trak/parked'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { useMySeason } from '@/lib/my-season'
import { usePlayerShirt } from '@/lib/player-shirt'
import { reportDate, reportMonth, useFamilyReports, useReportShown } from '@/lib/player-report'
import { wasOpened } from '@/lib/games/news'
import { firstName } from '@/lib/parent-data'
import { useTranslation } from '@/lib/i18n'
import { LoadAlert } from '@/components/trak/LoadError'

/* TRAK-529 (Reports 6/10, Imad 21 Nov): one sent report as the player and his parents read it, opened from Home's
   Latest report. The coach's report (ReportBody) under the family's page header: the player's own copy, with his job
   and the note; a parent's copy, without them. New look only: the old evaluation pages stay for old links. */

type As = 'player' | 'parent'

function Report({ as, childId, readerId, childName }: { as: As; childId: string; readerId: string; childName?: string }) {
  const { evaluationId = '' } = useParams<{ evaluationId: string }>()
  const { t } = useTranslation()
  const reports = useFamilyReports(childId, as === 'player')
  const idp = useFamilyFeature('idp')
  const one = reports.data?.find(r => r.evaluation_id === evaluationId)
  // TRAK-1118: the report's head. TRAK-1119: a parent reads the child's number too (the parents' RLS rules on both tables).
  const about = { academy: useFamilyAcademy(as)?.name, position: useMySeason(as === 'parent' ? childId : undefined).data?.position,
    shirt: usePlayerShirt(childId).data?.shirt }
  // "New" as the page opened: showing it marks it opened for Home's card, and New stays for this visit. Marked no
  // earlier than its sending, so a phone whose clock runs slow still clears it.
  const fresh = useRef<boolean>()
  if (fresh.current === undefined && one) fresh.current = !wasOpened(readerId, childId, 'report', one.evaluation_id, one.sent_at)
  useReportShown(one, readerId, childId, as)

  if (reports.isPending) return <ReportPageOutline as={as} />
  const title = one ? t('coachSquad:sentReportName', { month: reportMonth(one.report.report_day) }) : t('coachSquad:report')
  return <FamilyPage title={title} from={{ label: t('nav:home'), href: `/${as}/home` }}
    status={fresh.current ? <StatusPill tone="needs" on="page">{t('common:new')}</StatusPill> : undefined}
    details={one && <>
      {/* TRAK-1118: the period opens the report, in its head, for every reader. */}
      {childName && <span><UserRound size={14} strokeWidth={1.75} aria-hidden="true" />{childName}</span>}
      <span>{t('coachSquad:reportSent', { date: reportDate(one.sent_at) })}</span>
    </>}>
    {reports.isError ? <LoadAlert title={t('common:couldntLoadReport')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
      : one ? <ReportBody report={one.report} name={one.report.player_name} note={one.note} reader={as} idp={idp} coach={one.coachName} about={about} />
      : <p className="text-body text-ink-2">{t('coachSquad:reportNotFound')}</p>}
  </FamilyPage>
}

function ReportPageOutline({ as }: { as: As }) {
  const { t } = useTranslation()
  return <FamilyPageOutline from={{ label: t('nav:home'), href: `/${as}/home` }} facts={1}><ReportBones bare homework={as === 'player'} /></FamilyPageOutline>
}

function PlayerReportPage() {
  const { user } = useAuth()
  return user ? <Report as="player" childId={user.id} readerId={user.id} /> : null
}

/** The child chosen in the picker; his name in the header, as on the parent's other pages. */
function ParentReportPage() {
  const { selectedChild, parentId } = useParentChildren()
  return <ParentFamilyContent>
    {selectedChild && parentId && <Report key={selectedChild.id} as="parent" childId={selectedChild.id} readerId={parentId} childName={firstName(selectedChild)} />}
  </ParentFamilyContent>
}

export default function FamilyReport({ as }: { as: As }) {
  const navigate = useNavigate()
  return <MobileShell width="wide">
    <div className="pb-28"><Arriving outline={<ReportPageOutline as={as} />}>{as === 'player' ? <PlayerReportPage /> : <ParentReportPage />}</Arriving></div>
    <NavBar role={as} activeTab={`/${as}/home`} onNavigate={navigate} />
  </MobileShell>
}
