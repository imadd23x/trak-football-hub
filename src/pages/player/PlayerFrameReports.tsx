import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, LoadError } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { Arriving } from '@/components/trak/Outline'
import { ReportsOutline } from '@/components/player/PlayerOutlines'
import { Section } from '@/components/player/Section'
import { DetailOverList } from '@/components/player/DetailOverList'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { openedAt } from '@/lib/games/news'
import { reportMonth, useFamilyReports, useLockedReports, useReportShown, type FamilyReport } from '@/lib/player-report'
import { useTranslation } from '@/lib/i18n'
import { ReportRowsLook } from '@/components/player/ReportsLook'
import { ReportPage, ReportStory, StoryScreen } from '@/components/player/ReportStory'
import { ReportGate, ReportWaitingCard } from '@/components/player/SelfReflectionCard'

/* TRAK-700 (Player frame 7/14, index TRAK-690; Imad, 2 Dec): Development › Reports in the player frame, from
   development.js (subtabs, assessmentsPage, assessmentModal, bandLadder). Development opens here, with the Reports |
   Objectives sub-tabs. The player's sent reports (the set Profile's list shows today), newest first: month, date and
   overall band, New until this device has shown it and Updated when the coach sent it again after; the overall band at
   each report on the ladder; the band key. A report opens over the list at /player/development/reports/<id> (TRAK-696):
   its overall band and the change from the report before, the six bands, the coach's message, its objectives with their
   answers, and a link to Objectives. Structure only (R1); bands as CategoryBar, never pills. Switch off: Home, and
   /player/report/<id> stays today's page. TRAK-732: the look's list (ReportsLook).
   TRAK-764: a phone's report opens as a story over the whole screen (StoryScreen), not in the sheet.
   TRAK-775: Reports is the list alone: Your level and This season moved to Stats (TRAK-774). */

const LIST = '/player/development/reports'
/** New until this device has shown it; Updated when the coach sent it again after it was shown (a report keeps one
 *  sending time, so another device that never showed it says New). */
function tagOf(readerId: string, r: FamilyReport): 'new' | 'updated' | null {
  const opened = openedAt(readerId, readerId, 'report', r.evaluation_id)
  return opened === undefined ? 'new' : opened < Date.parse(r.sent_at) ? 'updated' : null
}

/** Closes a report the way the sheet's own close does: Back when it opened from the list, else the list in its place. */
function useCloseReport() {
  const navigate = useNavigate()
  const { state } = useLocation()
  return () => (state as { overList?: boolean } | null)?.overList ? navigate(-1) : navigate(LIST, { replace: true })
}

/** TRAK-733: a report in the look: a story of steps on a phone, one page on a laptop. Opening it marks it read, as
 *  TRAK-700's does. × on the story closes it (TRAK-764). */
function LookReport({ one, readerId, wide }: { one: FamilyReport; readerId: string; wide: boolean }) {
  useReportShown(one, readerId, readerId, 'player')
  const close = useCloseReport()
  return wide ? <ReportPage one={one} /> : <ReportStory key={one.evaluation_id} one={one} onClose={close} />
}

export default function PlayerFrameReports() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const wide = useSideMenuScreen()
  const { id } = useParams()
  const reports = useFamilyReports(user?.id, true)
  const shown = id ? reports.data?.find(r => r.evaluation_id === id) : undefined
  // TRAK-820: a report waiting for the self-reflection shows locked, above the list and when opened.
  const locked = useLockedReports(user?.id).data ?? []
  const gated = id && !shown ? locked.find(r => r.evaluation_id === id) : undefined
  const waiting = locked.map(one => <ReportWaitingCard key={one.evaluation_id} one={one} />)
  const close = useCloseReport()
  if (!user) return null

  return <MobileShell width="page">
    <div className="arc grid gap-6 pb-4 laptop:gap-8">
      {/* TRAK-775: the reports alone, in one column (TRAK-752); the level is on Stats (TRAK-774). */}
      <DevelopmentTabs active="reports" />
      <Arriving outline={<ReportsOutline />}><div className="grid gap-6 laptop:gap-8">
        {waiting}
        <Section label={t('common:reports')} read={reports} what={t('common:yourReports')} empty={t('common:noReportYet')}>
          {data => <ReportRowsLook reports={data} list={LIST} tagOf={r => tagOf(user.id, r)} />}
        </Section>
      </div></Arriving>
    </div>
    {(() => {
      const one = shown ?? gated
      const title = one ? t('coachSquad:sentReportName', { month: reportMonth(one.report.report_day) }) : t('common:reports')
      const body = shown ? <LookReport one={shown} readerId={user.id} wide={wide} />
        : gated ? <ReportGate one={gated} />
        : reports.isError ? <LoadError what={t('common:yourReports')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
          : reports.data === undefined ? <Skeleton loading lines={4} label={t('common:loadingReport')}>{null}</Skeleton>
            : <p className="m-0 pb-6 text-body text-ink-2">{t('coachSquad:reportNotFound')}</p>
      // TRAK-764: a phone's story fills the screen. Until it's read (or if it can't be), the same screen says so.
      return !wide ? <StoryScreen open={!!id} title={title} onClose={close} withClose={!shown}>{body}</StoryScreen>
        : <DetailOverList list={LIST} title={title}>{body}</DetailOverList>
    })()}
  </MobileShell>
}
