import { useId, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, LoadError } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { Badge } from '@/components/arc/badge/badge'
import { CategoryBar } from '@/components/trak/CategoryBar'
import { familyColumns, familyStack } from '@/components/trak/FamilyPage'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { Section } from '@/components/player/Section'
import { DetailLink, DetailOverList } from '@/components/player/DetailOverList'
import { BandBars } from '@/components/player/LatestEvaluation'
import { BandLadder } from '@/components/player/BandLadder'
import { DevelopmentTabs } from '@/components/player/DevelopmentTabs'
import { ObjectiveStatusChip } from '@/components/player/ObjectiveStatusChip'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { openedAt } from '@/lib/games/news'
import { progressLabel } from '@/lib/objective-progress'
import { bandChange, inStages, overallOf, ratingsOn, reportDate, reportMonth, useFamilyReports, useLockedReports, useReportShown, type FamilyReport } from '@/lib/player-report'
import { BANDS } from '@/lib/types'
import { useTranslation } from '@/lib/i18n'
import { useSeenMarks } from '@/lib/seen-marks'
import { useFeatureState } from '@/components/trak/parked'
import { ReportRowsLook } from '@/components/player/ReportsLook'
import { ReportPage, ReportStory, StoryScreen } from '@/components/player/ReportStory'
import { ReportGate, ReportWaitingCard } from '@/components/player/SelfReflectionCard'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-700 (Player frame 7/14, index TRAK-690; Imad, 2 Dec): Development › Reports in the player frame, from
   development.js (subtabs, assessmentsPage, assessmentModal, bandLadder). Development opens here, with the Reports |
   Objectives sub-tabs. The player's sent reports (the set Profile's list shows today), newest first: month, date and
   overall band, New until this device has shown it and Updated when the coach sent it again after; the overall band at
   each report on the ladder; the band key. A report opens over the list at /player/development/reports/<id> (TRAK-696):
   its overall band and the change from the report before, the six bands, the coach's message, its objectives with their
   answers, and a link to Objectives. Structure only (R1); bands as CategoryBar, never pills. Switch off: Home, and
   /player/report/<id> stays today's page. TRAK-732: with player_look on, the look's list (ReportsLook).
   TRAK-764: with the look on, a phone's report opens as a story over the whole screen (StoryScreen), not in the sheet.
   TRAK-775: with the look on, Reports is the list alone: Your level and This season moved to Stats (TRAK-774). */

const LIST = '/player/development/reports'
const rows = 'm-0 list-none divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface p-0'
const card = 'rounded-2xl border border-line bg-surface p-5 laptop:p-6'

/** New until this device has shown it; Updated when the coach sent it again after it was shown (a report keeps one
 *  sending time, so another device that never showed it says New). */
function tagOf(readerId: string, r: FamilyReport): 'new' | 'updated' | null {
  const opened = openedAt(readerId, readerId, 'report', r.evaluation_id)
  return opened === undefined ? 'new' : opened < Date.parse(r.sent_at) ? 'updated' : null
}

function ReportRows({ reports, readerId }: { reports: FamilyReport[]; readerId: string }) {
  // TRAK-681 fix 11: draw again when what was seen arrives from the account.
  useSeenMarks()
  const { t } = useTranslation()
  return <ul className={rows}>
    {reports.map(r => {
      const now = ratingsOn(r.report, r.report.report_day)
      const tag = tagOf(readerId, r)
      return <li key={r.evaluation_id}>
        <DetailLink to={`${LIST}/${encodeURIComponent(r.evaluation_id)}`}
          className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-[15px] text-ink hover:bg-raised focus-visible:bg-raised">
          <span className="grid min-w-0 flex-1 gap-2">
            <span className="flex items-center gap-2">
              <span className="font-medium">{reportMonth(r.report.report_day)}</span>
              {tag && <Badge tone={tag === 'new' ? 'success' : 'info'} size="sm">{t(`common:${tag}`)}</Badge>}
            </span>
            {/* TRAK-815: a report in stages has no overall band to draw. */}
            {!inStages(now) && <CategoryBar label={reportDate(r.report.report_day)} score={(now && overallOf(now)) ?? undefined} />}
          </span>
          <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
        </DetailLink>
      </li>
    })}
  </ul>
}

/** One labelled part of a report's pop-up. */
function Part({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return <section aria-labelledby={id} className="grid gap-3">
    <SectionLabel id={id}>{label}</SectionLabel>
    {children}
  </section>
}

function ReportDetail({ one, readerId }: { one: FamilyReport; readerId: string }) {
  const { t } = useTranslation()
  useReportShown(one, readerId, readerId, 'player')
  const now = ratingsOn(one.report, one.report.report_day)
  const change = bandChange(one.report)
  const said = one.note.trim()
  return <div className="grid gap-6 pb-6">
    <Part label={t('common:yourLevel')}>
      <div className="grid gap-1">
        {!inStages(now) && <CategoryBar label={t('common:overall')} score={(now && overallOf(now)) ?? undefined} />}
        {change && <p className="text-sm text-ink-3">
          {t(`common:level${change.way === 'up' ? 'Up' : change.way === 'down' ? 'Down' : 'Same'}`, { band: change.before.word, month: change.month })}
        </p>}
      </div>
      {now && <BandBars assessment={now} />}
    </Part>
    {said && <Part label={t('common:fromYourCoach')}>
      <p className="whitespace-pre-line break-words text-[15px] text-ink">{said}</p>
    </Part>}
    {one.report.objectives.length > 0 && <Part label={t('common:objectivesInReport')}>
      <ul className="m-0 grid list-none gap-3 p-0">
        {one.report.objectives.map(o => <li key={o.id} className="flex items-center justify-between gap-3 text-[15px] text-ink">
          <span className="min-w-0 break-words">{shownObjective(o.title)}</span>
          {o.now ? <ObjectiveStatusChip status={o.now} /> : <span className="text-ink-3">{progressLabel('unrated')}</span>}
        </li>)}
      </ul>
    </Part>}
    <Link to="/player/development/objectives"
      className="inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-sm font-medium text-brand focus-visible:ring-2 focus-visible:ring-primary">
      {t('common:openMyObjectives')} <ArrowRight size={16} aria-hidden="true" />
    </Link>
  </div>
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

/** The five bands, best first: the ladder's words with their colours, nothing explained (R9). */
function BandKey() {
  const { t } = useTranslation()
  return <Part label={t('common:bands')}>
    <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0">
      {BANDS.map(b => <li key={b.word} className="flex items-center gap-2 text-sm text-ink">
        <span aria-hidden="true" className="size-2.5 flex-none rounded-full" style={{ background: b.color }} />{b.word}
      </li>)}
    </ul>
  </Part>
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
  const lookState = useFeatureState('player_look')
  const look = lookState.on
  const close = useCloseReport()
  if (!user) return null

  return <MobileShell width={wide && !look ? 'wide' : 'page'}>
    {look ? <div className="arc grid gap-6 pb-4 laptop:gap-8">
      {/* TRAK-775: the reports alone, in one column (TRAK-752); the level is on Stats (TRAK-774). */}
      <DevelopmentTabs active="reports" look />
      {waiting}
      <Section label={t('common:reports')} read={reports} what={t('common:yourReports')} empty={t('common:noReportYet')}>
        {data => <ReportRowsLook reports={data} list={LIST} tagOf={r => tagOf(user.id, r)} />}
      </Section>
    </div> : <div className="arc grid gap-6 pb-4">
      <DevelopmentTabs active="reports" />
      {waiting}
      <div className={familyColumns}>
        <Section label={t('common:reports')} read={reports} what={t('common:yourReports')} empty={t('common:noReportYet')}>
          {data => <ReportRows reports={data} readerId={user.id} />}
        </Section>
        <div className={familyStack}>
          <Section label={t('common:yourSeasonSoFar')} read={reports} what={t('common:yourReports')} empty={t('common:noReportYet')} lines={4}
            isEmpty={data => !data.some(r => ratingsOn(r.report, r.report.report_day))}>
            {data => <div className={card}><BandLadder reports={data} /></div>}
          </Section>
          <BandKey />
        </div>
      </div>
    </div>}
    {(() => {
      const one = shown ?? gated
      const title = one ? t('coachSquad:sentReportName', { month: reportMonth(one.report.report_day) }) : t('common:reports')
      const body = shown ? look ? <LookReport one={shown} readerId={user.id} wide={wide} /> : <ReportDetail one={shown} readerId={user.id} />
        : gated ? <ReportGate one={gated} />
        : reports.isError ? <LoadError what={t('common:yourReports')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
          : reports.data === undefined ? <Skeleton loading lines={4} label={t('common:loadingReport')}>{null}</Skeleton>
            : <p className="m-0 pb-6 text-[15px] text-ink-2">{t('coachSquad:reportNotFound')}</p>
      // TRAK-764: a phone's story fills the screen. Until it's read (or if it can't be), the same screen says so. Nothing
      // opens until the look's switch answers, so a phone never shows the sheet before the story.
      if (id && !lookState.known) return null
      return look && !wide ? <StoryScreen open={!!id} title={title} onClose={close} withClose={!shown}>{body}</StoryScreen>
        : <DetailOverList list={LIST} title={title}>{body}</DetailOverList>
    })()}
  </MobileShell>
}
