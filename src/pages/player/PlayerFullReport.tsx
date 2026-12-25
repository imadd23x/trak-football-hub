import { Link, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { LoadError, MobileShell } from '@/components/trak'
import { Arriving } from '@/components/trak/Outline'
import { BoneReportName } from '@/components/player/PlayerOutlines'
import { useFamilyFeature } from '@/components/trak/parked'
import { ReportBody, ReportOutline } from '@/components/coach/squad/PlayerReport'
import { reportMonth, reportPeriod, useFamilyReports, useReportShown, type FamilyReport } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'

/* TRAK-764 (Imad, 5 Dec): the Full report, the player's own copy of the coach's report as sent, in the player look.
   Opened from the story's last step, the laptop page's foot and the old /player/report/<id>; Back goes to Reports.
   Opening it marks the report read, as the story does.
   TRAK-901 (Imad, 18 Dec: "the reports need to look the same for every academy, for all coaches, players, and
   parents"): under its name and period, the same report (ReportBody) the coach and the family pages show. */

const LIST = '/player/development/reports'

function Shown({ one, readerId }: { one: FamilyReport; readerId: string }) {
  const { t } = useTranslation()
  useReportShown(one, readerId, readerId, 'player')
  const idp = useFamilyFeature('idp')
  const { report } = one
  return <article aria-labelledby="full-report" className="grid gap-6">
    <header className="grid gap-1">
      <h1 id="full-report" className="m-0 text-title font-medium leading-tight text-ink">{t('coachSquad:sentReportName', { month: reportMonth(report.report_day) })}</h1>
      <p className="m-0 text-caption text-ink-3">{reportPeriod(report.period_from, report.report_day)}</p>
    </header>
    <ReportBody report={report} name={report.player_name} note={one.note} reader="player" idp={idp} coach={one.coachName} />
  </article>
}

export default function PlayerFullReport() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id = '' } = useParams()
  const reports = useFamilyReports(user?.id, true)
  if (!user) return null
  const one = reports.data?.find(r => r.evaluation_id === id)
  const outline = <div className="grid gap-6"><BoneReportName /><ReportOutline bare label={t('common:loadingReport')} /></div>
  return <MobileShell width="page">
    <div className="arc grid gap-6 pb-4 laptop:pt-6">
      <Link to={LIST} className="-ml-1 inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-body font-medium text-ink-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-primary">
        <ChevronLeft size={18} aria-hidden="true" />{t('common:reports')}
      </Link>
      <Arriving outline={outline}>{one ? <Shown one={one} readerId={user.id} />
        : reports.isError ? <LoadError what={t('common:yourReports')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
          : reports.data === undefined ? outline
            : <p className="m-0 text-body text-ink-2">{t('coachSquad:reportNotFound')}</p>}</Arriving>
    </div>
  </MobileShell>
}
