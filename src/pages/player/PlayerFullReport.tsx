import { useParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { LoadError, MobileShell } from '@/components/trak'
import { Arriving } from '@/components/trak/Outline'
import { FamilyPage, FamilyPageOutline } from '@/components/trak/FamilyPage'
import { useFamilyFeature } from '@/components/trak/parked'
import { ReportBody, ReportOutline } from '@/components/coach/squad/PlayerReport'
import { reportDate, reportMonth, useFamilyReports, useReportShown, type FamilyReport } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'

/* TRAK-764 (Imad, 5 Dec): the Full report, the player's own copy of the coach's report as sent, in the player look.
   Opened from the story's last step, the laptop page's foot and the old /player/report/<id>; Back goes to Reports.
   Opening it marks the report read, as the story does.
   TRAK-901 (Imad, 18 Dec: "the reports need to look the same for every academy, for all coaches, players, and
   parents"): under its name and period, the same report (ReportBody) the coach and the family pages show.
   TRAK-982: its name and way back are the header every opened page has. */

const LIST = '/player/development/reports'

function Shown({ one, readerId, from }: { one: FamilyReport; readerId: string; from: { label: string; href: string } }) {
  const { t } = useTranslation()
  useReportShown(one, readerId, readerId, 'player')
  const idp = useFamilyFeature('idp')
  const { report } = one
  const title = t('coachSquad:sentReportName', { month: reportMonth(report.report_day) })
  return <article aria-label={title}>
    {/* TRAK-1084: the period opens the report, over the jersey (Overview); the page's head says when it came. */}
    <FamilyPage title={title} from={from} details={<span>{t('coachSquad:reportSent', { date: reportDate(one.sent_at) })}</span>}>
      <ReportBody report={report} name={report.player_name} note={one.note} reader="player" idp={idp} coach={one.coachName} />
    </FamilyPage>
  </article>
}

export default function PlayerFullReport() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id = '' } = useParams()
  const reports = useFamilyReports(user?.id, true)
  if (!user) return null
  const one = reports.data?.find(r => r.evaluation_id === id)
  const from = { label: t('common:reports'), href: LIST }
  const outline = <FamilyPageOutline from={from} facts={1}><ReportOutline bare label={t('common:loadingReport')} /></FamilyPageOutline>
  return <MobileShell width="page">
    <div className="arc pb-4">
      <Arriving outline={outline}>{one ? <Shown one={one} readerId={user.id} from={from} />
        : reports.data === undefined && !reports.isError ? outline
          : <FamilyPage title={t('coachSquad:report')} from={from}>
            {reports.isError ? <LoadError what={t('common:yourReports')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
              : <p className="m-0 text-body text-ink-2">{t('coachSquad:reportNotFound')}</p>}
          </FamilyPage>}</Arriving>
    </div>
  </MobileShell>
}
