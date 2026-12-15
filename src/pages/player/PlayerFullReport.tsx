import { useId, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ChevronLeft } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { LoadError, MobileShell } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { useFamilyFeature, useFeatureState } from '@/components/trak/parked'
import { BandBars } from '@/components/player/LatestEvaluation'
import { ObjectivePath } from '@/components/player/ObjectivePath'
import { SeasonColumns } from '@/components/player/ReportsLook'
import { CoachCard } from '@/components/player/ReportStory'
import { NextObjectives, ObjectiveItem, nextDates, readerOf } from '@/components/player/ReportIdp'
import { ReportBands } from '@/components/coach/squad/ReportBands'
import { reportMonth, reportPeriod, reportSummary, useFamilyReports, useReportShown, type FamilyReport } from '@/lib/player-report'
import { nextEvaluation, useMySeason } from '@/lib/my-season'
import { PINE_BANDS } from '@/lib/types'
import { dateLocale, useTranslation } from '@/lib/i18n'
import { shownObjective } from '@/lib/objective-words'

/* TRAK-764 (Imad, 5 Dec): the Full report, the coach's report as sent, the player's own copy (report_for_player), in the
   player look, one column at every size. Under its name and period: the four numbers (Overall with the last report's
   band, Match jobs done, Objectives on track, Trainings attended), no helper lines; From your coach; Then and now (the
   six areas as band bars, an arrow on each that moved); Season so far (a column per report up to this one, the next one
   dashed while this is the latest); Match by match (the job and whether it was done, or that he didn't play); and
   Objectives, each as a path from the last report. Back goes to Reports. Opened from the story's last step, the laptop
   page's foot and the old /player/report/<id>. Opening it marks the report read, as the story does. With the look off,
   the report opens as it does today.
   TRAK-823 (IDP 13/27): with idp, Progress (the chart) replaces Then and now, each objective shows the player's word
   beside the coach's, and Next period's objectives close the page with their dates. TRAK-843: Progress is the coach's
   report's tiles and chart, without the overall (the first tile here). */

const LIST = '/player/development/reports'
const card = 'rounded-2xl border border-line bg-surface'
const dayOf = (iso: string) => format(parseISO(iso), 'EEE d MMM', { locale: dateLocale() })

/** One labelled part of the page. */
function Part({ label, line, children }: { label: string; line?: string; children: ReactNode }) {
  const id = useId()
  return <section aria-labelledby={id} className="grid gap-3">
    <div className="grid gap-1">
      <SectionLabel id={id}>{label}</SectionLabel>
      {line && <p className="m-0 text-sm text-ink-3">{line}</p>}
    </div>
    {children}
  </section>
}

/** One of the four numbers: what it counts, then the number in kit lettering. */
function Tile({ label, children, under }: { label: string; children: ReactNode; under?: string }) {
  return <div className={`${card} grid min-w-0 content-start gap-1 p-4`}>
    <dt className="text-sm text-ink-3">{label}</dt>
    <dd className="m-0 grid gap-1 text-ink">
      <span className="flex items-baseline gap-1.5">{children}</span>
      {under && <span className="text-sm text-ink-2">{under}</span>}
    </dd>
  </div>
}

function OutOf({ n, total }: { n: number; total: number }) {
  const { t } = useTranslation()
  return total ? <><span className="font-kit text-[44px] leading-none">{n}</span><span className="text-sm text-ink-3">{t('common:ofTotal', { total })}</span></>
    : <span className="font-kit text-[44px] leading-none text-ink-3">—</span>
}

export function FullReport({ one, reports, next, idp = false }: { one: FamilyReport; reports: FamilyReport[]; next: string | null; idp?: boolean }) {
  const { t } = useTranslation()
  const { report } = one
  const reader = readerOf('player', report.player_name, one.coachName)
  const dates = idp ? nextDates(report) : null
  const s = reportSummary(report)
  // This report and the ones before it; the next one only while this is the latest.
  const season = reports.filter(r => r.report.report_day <= report.report_day)
  const latest = reports[0]?.evaluation_id === one.evaluation_id
  return <article aria-labelledby="full-report" className="grid gap-8">
    <header className="grid gap-1">
      <h1 id="full-report" className="m-0 text-[26px] font-medium leading-tight text-ink">{t('coachSquad:sentReportName', { month: reportMonth(report.report_day) })}</h1>
      <p className="m-0 text-sm text-ink-3">{reportPeriod(report.period_from, report.report_day)}</p>
    </header>

    <dl className="m-0 grid grid-cols-2 gap-3 laptop:grid-cols-4">
      <Tile label={t('coachSquad:reportOverall')} under={s.overallBefore ? t('coachSquad:reportWas', { band: s.overallBefore.word }) : undefined}>
        <span className="font-kit text-[44px] leading-none" style={s.overall ? { color: PINE_BANDS[s.overall.word as keyof typeof PINE_BANDS]?.color } : undefined}>
          {s.overall?.word ?? '—'}
        </span>
      </Tile>
      <Tile label={t('coachSquad:reportJobs')}><OutOf n={s.jobs.done} total={s.jobs.played} /></Tile>
      <Tile label={t('coachSquad:reportObjectives')}><OutOf n={s.objectives.onTrack} total={s.objectives.total} /></Tile>
      <Tile label={t('coachSquad:reportTrainings')}><OutOf n={s.trainings.attended} total={s.trainings.total} /></Tile>
    </dl>

    {one.note.trim() && <Part label={t('common:fromYourCoach')}><CoachCard one={one} /></Part>}

    {idp ? <ReportBands report={report} overall={false} pine title={t('common:progress')} />
      : <Part label={t('coachSquad:reportThenNow')}
        line={report.last_report_day ? t('coachSquad:reportAgainst', { date: dayOf(report.last_report_day) }) : t('coachSquad:reportFirst')}>
        {s.now ? <div className={`${card} p-5`}><BandBars assessment={s.now} before={s.before} steps /></div>
          : <p className="m-0 text-[15px] text-ink-3">{t('coachSquad:noAssessmentYet')}</p>}
      </Part>}

    {season.length > 0 && <Part label={t('coachSquad:seasonSoFar')}>
      <SeasonColumns reports={season} next={latest ? next : null} />
    </Part>}

    <Part label={t('coachSquad:reportMatches')}>
      {report.matches.length === 0 ? <p className="m-0 text-[15px] text-ink-3">{t('coachSquad:reportNoMatches')}</p>
        : <ul className={`${card} m-0 list-none divide-y divide-line overflow-hidden p-0`}>
          {report.matches.map(m => <li key={m.event_id} className="grid gap-1 px-5 py-4">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-[15px] font-medium text-ink">
                {t(m.home_away === 'away' ? 'coachSquad:reportAt' : 'coachSquad:reportVs', { opponent: m.opponent ?? t('coachSquad:reportOpponent') })}
              </span>
              <span className="flex-none text-sm text-ink-3">{dayOf(m.day)}</span>
            </span>
            {m.played && m.job && <span className="break-words text-sm text-ink-2">{t('coachSquad:reportJob', { job: m.job })}</span>}
            <span className="text-sm font-medium text-ink">
              {!m.played ? t('common:youDidntPlay') : m.did_job ? t(`common:didJob_${m.did_job}`)
                : m.against_expectation ? `${t('common:againstExpected')}: ${t(`common:against_${m.against_expectation}`)}` : null}
            </span>
          </li>)}
        </ul>}
    </Part>

    <Part label={t('coachSquad:reportObjectivesTitle')}>
      {report.objectives.length === 0 ? <p className="m-0 text-[15px] text-ink-3">{t('coachSquad:reportNoObjectives')}</p>
        : <ul className="m-0 grid list-none gap-3 p-0">
          {report.objectives.map(o => <li key={o.id} className={`${card} grid gap-2 p-4`}>
            {idp ? <ObjectiveItem o={o} reader={reader} /> : <>
              <span className="text-[15px] font-medium text-ink">{shownObjective(o.title)}</span>
              <ObjectivePath label={shownObjective(o.title)} now={o.now} before={o.at_last_report} />
            </>}
          </li>)}
        </ul>}
    </Part>

    {dates && <Part label={t('common:nextObjectives')} line={dates}>
      <div className={`${card} p-4`}><NextObjectives report={report} reader={reader} /></div>
    </Part>}
  </article>
}

function Shown({ one, reports, readerId }: { one: FamilyReport; reports: FamilyReport[]; readerId: string }) {
  useReportShown(one, readerId, readerId, 'player')
  const season = useMySeason(undefined, true)
  const idp = useFamilyFeature('idp')
  return <FullReport one={one} reports={reports} next={season.data ? nextEvaluation(season.data) : null} idp={idp} />
}

export default function PlayerFullReport() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { id = '' } = useParams()
  const look = useFeatureState('player_look')
  const reports = useFamilyReports(user?.id, true)
  if (!user || !look.known) return null
  // With the look off, the report opens as it does today.
  if (!look.on) return <Navigate to={`${LIST}/${encodeURIComponent(id)}`} replace />
  const one = reports.data?.find(r => r.evaluation_id === id)
  return <MobileShell width="page">
    <div className="arc grid gap-6 pb-4 laptop:pt-6">
      <Link to={LIST} className="-ml-1 inline-flex min-h-11 items-center gap-1 justify-self-start rounded-md text-[15px] font-medium text-ink-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-primary">
        <ChevronLeft size={18} aria-hidden="true" />{t('common:reports')}
      </Link>
      {one ? <Shown one={one} reports={reports.data!} readerId={user.id} />
        : reports.isError ? <LoadError what={t('common:yourReports')} onRetry={() => { void reports.refetch() }} retrying={reports.isFetching} />
          : reports.data === undefined ? <Skeleton loading lines={6} label={t('common:loadingReport')}>{null}</Skeleton>
            : <p className="m-0 text-[15px] text-ink-2">{t('coachSquad:reportNotFound')}</p>}
    </div>
  </MobileShell>
}
