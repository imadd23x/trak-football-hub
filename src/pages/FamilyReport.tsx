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
import { reportMonth, reportPeriod, useFamilyReports, useOpenedReport, useReportShown, type SentReport } from '@/lib/player-report'
import { wasOpened } from '@/lib/games/news'
import { firstName } from '@/lib/parent-data'
import { useTranslation } from '@/lib/i18n'
import { LoadAlert } from '@/components/trak/LoadError'

/* TRAK-529 (Reports 6/10, Imad 21 Nov): one sent report as the player and his parents read it, opened from Home's
   Latest report. The coach's report (ReportBody) under the family's page header: the player's own copy, with his job
   and the note; a parent's copy, without them. New look only: the old evaluation pages stay for old links.
   TRAK-1043: a parent's copy comes from the server as they open it; the lists hold only its day and bands. */

type As = 'player' | 'parent'

function Report({ as, childId, readerId, childName, one, coachName, read }: {
  as: As; childId: string; readerId: string; childName?: string; one: SentReport | null | undefined; coachName: string | null
  read: { isPending: boolean; isError: boolean; isFetching: boolean; refetch: () => unknown }
}) {
  const { t } = useTranslation()
  const idp = useFamilyFeature('idp')
  // "New" as the page opened: showing it marks it opened for Home's card, and New stays for this visit. Marked no
  // earlier than its sending, so a phone whose clock runs slow still clears it.
  const fresh = useRef<boolean>()
  if (fresh.current === undefined && one) fresh.current = !wasOpened(readerId, childId, 'report', one.evaluation_id, one.sent_at)
  useReportShown(one, readerId, childId)

  if (read.isPending) return <ReportPageOutline as={as} />
  const title = one ? t('coachSquad:sentReportName', { month: reportMonth(one.report.report_day) }) : t('coachSquad:report')
  return <FamilyPage title={title} from={{ label: t('nav:home'), href: `/${as}/home` }}
    status={fresh.current ? <StatusPill tone="needs" on="page">{t('common:new')}</StatusPill> : undefined}
    details={one && <>
      <span><strong>{reportPeriod(one.report.period_from, one.report.report_day)}</strong></span>
      {childName && <span><UserRound size={14} strokeWidth={1.75} aria-hidden="true" />{childName}</span>}
    </>}>
    {read.isError ? <LoadAlert title={t('common:couldntLoadReport')} onRetry={() => { void read.refetch() }} retrying={read.isFetching} />
      : one ? <ReportBody report={one.report} name={one.report.player_name} note={one.note} reader={as} idp={idp} coach={coachName} />
      : <p className="text-body text-ink-2">{t('coachSquad:reportNotFound')}</p>}
  </FamilyPage>
}

function ReportPageOutline({ as }: { as: As }) {
  const { t } = useTranslation()
  return <FamilyPageOutline from={{ label: t('nav:home'), href: `/${as}/home` }} facts={1}><ReportBones bare tiles={3} /></FamilyPageOutline>
}

function PlayerReportPage() {
  const { user } = useAuth()
  const { evaluationId = '' } = useParams<{ evaluationId: string }>()
  const reports = useFamilyReports(user?.id, true)
  const one = reports.data?.find(r => r.evaluation_id === evaluationId)
  return user ? <Report as="player" childId={user.id} readerId={user.id} one={one} coachName={one?.coachName ?? null} read={reports} /> : null
}

function OpenedReport({ childId, readerId, childName }: { childId: string; readerId: string; childName: string }) {
  const { evaluationId = '' } = useParams<{ evaluationId: string }>()
  const report = useOpenedReport(childId, evaluationId)
  // The list knows the coach's name; without it the report says "your coach".
  const coachName = useFamilyReports(childId, false).data?.find(r => r.evaluation_id === evaluationId)?.coachName ?? null
  return <Report as="parent" childId={childId} readerId={readerId} childName={childName} one={report.data} coachName={coachName} read={report} />
}

/** The child chosen in the picker; his name in the header, as on the parent's other pages. */
function ParentReportPage() {
  const { selectedChild, parentId } = useParentChildren()
  return <ParentFamilyContent>
    {selectedChild && parentId && <OpenedReport key={selectedChild.id} childId={selectedChild.id} readerId={parentId} childName={firstName(selectedChild)} />}
  </ParentFamilyContent>
}

export default function FamilyReport({ as }: { as: As }) {
  const navigate = useNavigate()
  return <MobileShell width="wide">
    <div className="pb-28"><Arriving outline={<ReportPageOutline as={as} />}>{as === 'player' ? <PlayerReportPage /> : <ParentReportPage />}</Arriving></div>
    <NavBar role={as} activeTab={`/${as}/home`} onNavigate={navigate} />
  </MobileShell>
}
