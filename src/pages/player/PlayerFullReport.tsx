import { useEffect } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { LoadError, MobileShell } from '@/components/trak'
import { Arriving } from '@/components/trak/Outline'
import { FamilyPage, FamilyPageOutline } from '@/components/trak/FamilyPage'
import { useFamilyFeatureState } from '@/components/trak/parked'
import { ReportBody, ReportOutline } from '@/components/coach/squad/PlayerReport'
import { reportDate, reportMonth, storyPath, useFamilyReports, useReportShown, type FamilyReport } from '@/lib/player-report'
import { reportChapters } from '@/lib/report-chapters'
import { useFamilyAcademy } from '@/components/trak/FamilyFrame'
import { useMySeason } from '@/lib/my-season'
import { usePlayerShirt } from '@/lib/player-shirt'
import { useTranslation } from '@/lib/i18n'

/* TRAK-764 (Imad, 5 Dec): the Full report, the player's own copy of the coach's report as sent, in the player look.
   Opened from the story's last step, the laptop page's foot and the old /player/report/<id>; Back goes to Reports.
   Opening it marks the report read, as the story does.
   TRAK-901 (Imad, 18 Dec: "the reports need to look the same for every academy, for all coaches, players, and
   parents"): under its name and period, the same report (ReportBody) the coach and the family pages show.
   TRAK-982: its name and way back are the header every opened page has.
   TRAK-1085 (Player reports 12/12): opened from the story, Back returns to the chapter it was opened on (?chapter=,
   fullReportPath); opened any other way (the old address, a bookmark), to Reports. Each part with a chapter in the story
   explores it there: the story opens on that chapter. The player's alone: the coach's and the family's pages have none. */

const LIST = '/player/development/reports'

function Shown({ one, readerId }: { one: FamilyReport; readerId: string }) {
  const { t } = useTranslation()
  useReportShown(one, readerId, readerId, 'player')
  const idp = useFamilyFeatureState('idp')
  const keys = reportChapters(one, idp).map(c => c.key)
  const [params] = useSearchParams()
  const opened = keys.find(key => key === params.get('chapter'))
  const about = { academy: useFamilyAcademy('player')?.name, position: useMySeason().data?.position, shirt: usePlayerShirt(readerId).data?.shirt }
  const from = { label: t('common:reports'), href: opened ? storyPath(one.evaluation_id, opened) : LIST }
  // TRAK-1110: Escape leaves it as Back does, unless a pop-up or menu over it takes the Escape.
  const navigate = useNavigate()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"], [role="menu"]')) navigate(from.href)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [from.href, navigate])
  const { report } = one
  const title = t('coachSquad:sentReportName', { month: reportMonth(report.report_day) })
  return <article aria-label={title}>
    {/* TRAK-1118: the period opens the report, in its head over the jersey; the page's head says when it came. */}
    <FamilyPage title={title} from={from} details={<span>{t('coachSquad:reportSent', { date: reportDate(one.sent_at) })}</span>}>
      <ReportBody report={report} name={report.player_name} sentAt={one.sent_at} note={one.note} reader="player" idp={idp.on} coach={one.coachName}
        explore={key => keys.includes(key) ? storyPath(one.evaluation_id, key) : null} about={about} />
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
      <Arriving outline={outline}>{one ? <Shown one={one} readerId={user.id} />
        : reports.data === undefined && !reports.isError ? outline
          : <FamilyPage title={t('coachSquad:report')} from={from}>
            {reports.isError ? <LoadError what={t('common:yourReports')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
              : <p className="m-0 text-body text-ink-2">{t('coachSquad:reportNotFound')}</p>}
          </FamilyPage>}</Arriving>
    </div>
  </MobileShell>
}
