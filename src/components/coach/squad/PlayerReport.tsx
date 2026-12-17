import type { ReactNode } from 'react'
import { CARD as PITCH_CARD, SECTION_TITLE } from '@/components/coach/pitch-ready'
import { useQuery } from '@tanstack/react-query'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { Badge } from '@/components/arc/badge/badge'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { LoadingSkeleton } from '@/components/trak/LoadingSkeleton'
import { useSquadEvaluations } from '@/components/coach/season-plan/useEvaluation'
import { useFeature } from '@/components/trak/parked'
import { NextObjectives, ObjectiveItem, ReportHomework, nextDates, readerOf, type Reader } from '@/components/player/ReportIdp'
import { ReportBands } from '@/components/coach/squad/ReportBands'
import { useAuth } from '@/contexts/AuthContext'
import { progressLabel, type Progress } from '@/lib/objective-progress'
import { useTranslation } from '@/lib/i18n'
import { homeworkName } from '@/lib/training/library/homework'
import {
  loadPlayerReport, loadSentReports, playerReportKey, reportDate, reportDayOf, reportMonth, reportPeriod, reportSummary,
  sentReportsKey, withEntry,
  type PlayerReport as Report, type ReportRatings,
} from '@/lib/player-report'
import { shownObjective } from '@/lib/objective-words'
import { shownJob } from '@/lib/games/job-words'

/* TRAK-527 (Reports 4/10, Imad 21 Nov): Squad › a player's page › View report. The report the squad's plan is working
   towards, as it fills up: the coach's alone until Reports 5/10 sends it. The mockup's second report, with the 21 Nov
   decisions: bands as words, matches from published evaluations only; no "Trak suggests", "Read by", pencil on the
   bands, changing a match result, or helper lines. */

const TITLE = 'text-base font-semibold text-ink'

const CARD = 'grid content-start gap-3 rounded-2xl border border-line bg-surface p-5 laptop:p-6'

export function PlayerReport({ playerId, name, squad, coachId }: { playerId: string; name: string; squad: string | null; coachId: string }) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const evaluations = useSquadEvaluations(coachId, squad ? [squad] : [])
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
  const mine = evaluations.list.find(e => e.squad === squad)
  const days = mine ? reportDayOf(mine.plan, mine.due, mine.sentDays) : null
  const report = useQuery({
    queryKey: playerReportKey(coachId, playerId, days?.reportDay ?? null),
    queryFn: () => loadPlayerReport(playerId, days!.reportDay, days!.lastReportDay),
    enabled: !!days,
  })

  if (evaluations.failed || report.isError) return <LoadError what={t('coachSquad:reportWhat', { name: first })}
    onRetry={() => { evaluations.retry(); void report.refetch() }} />
  if (!evaluations.ready || (days && !report.data)) return <LoadingSkeleton label={t('coachSquad:loadingReport', { name: first })} lines={4} />
  // Reports follow the evaluation: a squad whose plan isn't shared, or has no dates, has no report.
  if (!days || !report.data) return <p className="text-sm text-ink-2">{t('coachSquad:noReportYet')}</p>
  return <ReportBody report={report.data} name={name} idp={idp} coach={coach} />
}

/** TRAK-531: report day's Preview, the report as Send will store it: the ratings and answers on screen, and the note. */
export function ReportPreview({ playerId, name, coachId, reportDay, lastReportDay, ratings, progress, note, add = [], choice, homework }: {
  playerId: string; name: string; coachId: string; reportDay: string; lastReportDay: string | null
  ratings: ReportRatings; progress: Partial<Record<string, Progress>>; note: string
  /** TRAK-823: the objectives added on report day, and the player's own choice among them. */
  add?: string[]; choice?: string | null
  /** TRAK-826: the homework Send will give. */
  homework?: Report['homework']
}) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
  const report = useQuery({ queryKey: playerReportKey(coachId, playerId, reportDay), queryFn: () => loadPlayerReport(playerId, reportDay, lastReportDay) })
  if (report.isError) return <LoadError what={t('coachSquad:reportWhat', { name: first })} onRetry={() => { void report.refetch() }} />
  if (!report.data) return <LoadingSkeleton label={t('coachSquad:loadingReport', { name: first })} lines={4} />
  return <ReportBody report={withEntry(report.data, ratings, progress, add, choice, homework)} name={name} note={note} idp={idp} coach={coach} />
}

/** Who reads a report: the coach; the player, his own copy (TRAK-529); a parent, the parents' copy, which never shows
 *  the job or "Did the job?", whatever the copy holds (TRAK-319). Its note is the report's, to the player and parents. */
export type ReportReader = 'coach' | 'player' | 'parent'

/** A report: as it fills up, or, with `sentAt`, as it was sent (TRAK-528); with the note to the player and parents. A
 *  family's page has its own header (TRAK-529), so the body starts at the ratings. TRAK-823: with `idp`, the objectives
 *  show the player's word beside the coach's (`coach`, his name), and Next period's objectives follow.
 *  TRAK-843 (Imad 15 Dec): laid out like Arc's Metrics dashboard. The header, then a tile per rating band over one chart
 *  (ReportBands), then an even grid of the parts in order, each only when it has something to show: objectives,
 *  matches, trainings, homework, next period's objectives, the note. Two columns on a laptop, one on a phone; the
 *  cards of a row are as tall as each other, and an odd last card takes the whole row. */
export function ReportBody({ report, name, sentAt, note, reader = 'coach', idp = false, coach }: {
  report: Report; name: string; sentAt?: string; note?: string; reader?: ReportReader; idp?: boolean; coach?: string | null
}) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const words = idp ? readerOf(reader, name, coach) : null
  const dates = idp ? nextDates(report) : null
  const s = reportSummary(report)
  const jobs = reader !== 'parent'
  const said = note?.trim()
  const month = reportMonth(report.report_day)
  const part = (key: string, title: string, sub: string | null, body: ReactNode) => {
    const id = `${key}-${report.squad_player_id}`
    return <section key={key} aria-labelledby={id} className={CARD}>
      <div className="grid gap-1">
        <h3 id={id} className={TITLE}>{title}</h3>
        {sub && <p className="text-sm text-ink-3">{sub}</p>}
      </div>
      {body}
    </section>
  }
  // TRAK-826: homework and match jobs never show on the parents' copy, whatever the copy holds (TRAK-319).
  const homework = jobs && !!(report.homework?.length || report.last_homework?.length)
  const parts = [
    report.objectives.length > 0 && part('objectives', t('coachSquad:reportObjectivesTitle'),
      t('coachSquad:reportOnTrackOf', { n: s.objectives.onTrack, total: s.objectives.total }), <Objectives report={report} words={words} />),
    report.matches.length > 0 && part('matches', t('coachSquad:reportMatches'),
      jobs && s.jobs.played ? t('coachSquad:reportDidJobOf', { n: s.jobs.done, total: s.jobs.played }) : null, <Matches report={report} jobs={jobs} />),
    s.trainings.total > 0 && part('trainings', t('coachSquad:reportTrainings'), null, <Counted done={s.trainings.attended} total={s.trainings.total} />),
    homework && part('homework', t('common:homework'), null, <Homework report={report} />),
    dates && words && part('next', t('common:nextObjectives'), dates, <NextObjectives report={report} reader={words} />),
    said && part('note', reader === 'player' ? t('common:fromYourCoach') : t('coachSquad:reportNote'), null,
      <p className="whitespace-pre-line break-words text-sm text-ink">{said}</p>),
  ].filter(Boolean)

  return <div className="grid gap-4">
    {reader === 'coach' && <article aria-label={t('coachSquad:reportOf', { name: first, month })} className={CARD}>
      <div className="flex flex-wrap items-center gap-4">
        <PlayerFace name={name} size="lg" />
        <div className="grid min-w-0 flex-1 gap-1">
          <h2 className="break-words text-xl font-medium text-ink">{t('coachSquad:reportOf', { name: first, month })}</h2>
          <p className="text-sm text-ink-2">{reportPeriod(report.period_from, report.report_day)}</p>
        </div>
        {/* On a phone the state sits on its own line under the title; on a laptop, at the card's right. */}
        <div className="w-full laptop:w-auto">{sentAt
          ? <Badge tone="success" size="md">{t('coachSquad:reportSent', { date: reportDate(sentAt) })}</Badge>
          : <Badge tone="attention" size="md">{t('coachSquad:reportInProgress', { date: reportDate(report.report_day) })}</Badge>}</div>
      </div>
    </article>}
    <ReportBands report={report} />
    {parts.length > 0 && <div className="grid gap-4 laptop:grid-cols-2 laptop:[&>*:last-child:nth-child(odd)]:col-span-2">{parts}</div>}
    {!s.now && !parts.length && <p className="text-sm text-ink-2">{t('coachSquad:reportNothingYet')}</p>}
  </div>
}

/** TRAK-528 (Reports 5/10): the reports he was sent, newest first, each opening as it was sent. Nothing before the
 *  first one. */
export function SentReports({ playerId, name, coachId, onOpen }: { playerId: string; name: string; coachId: string; onOpen: (evaluationId: string) => void }) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const sent = useQuery({ queryKey: sentReportsKey(coachId, playerId), queryFn: () => loadSentReports(playerId) })
  if (sent.isError) return <LoadError what={t('coachSquad:sentReportsWhat', { name: first })} onRetry={() => { void sent.refetch() }} />
  if (!sent.data?.length) return null
  const id = `sent-reports-${playerId}`
  return <section aria-labelledby={id} className={`${PITCH_CARD} grid gap-2 p-5 sm:p-6`}>
    <h4 id={id} className={SECTION_TITLE}>{t('coachSquad:sentReports')}</h4>
    <ul className="m-0 grid list-none p-0">
      {sent.data.map(r => {
        const month = reportMonth(r.report.report_day)
        return <li key={r.evaluation_id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
          <span className="grid min-w-0 gap-0.5">
            <span className="text-sm font-medium text-ink">{t('coachSquad:sentReportName', { month })}</span>
            <span className="text-xs text-ink-3">{t('coachSquad:reportSent', { date: reportDate(r.sent_at) })}</span>
          </span>
          <Button variant="secondary" size="sm" aria-label={t('coachSquad:openReportName', { name: first, month })}
            onClick={() => onOpen(r.evaluation_id)}>{t('coachSquad:openReport')}</Button>
        </li>
      })}
    </ul>
  </section>
}

/** TRAK-528: one report he was sent, by its report day's evaluation, as it was sent. */
export function SentReport({ playerId, evaluationId, name, coachId }: { playerId: string; evaluationId: string; name: string; coachId: string }) {
  const { t } = useTranslation()
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
  const first = name.split(' ')[0]
  const sent = useQuery({ queryKey: sentReportsKey(coachId, playerId), queryFn: () => loadSentReports(playerId) })
  if (sent.isError) return <LoadError what={t('coachSquad:reportWhat', { name: first })} onRetry={() => { void sent.refetch() }} />
  if (!sent.data) return <LoadingSkeleton label={t('coachSquad:loadingReport', { name: first })} lines={4} />
  const one = sent.data.find(r => r.evaluation_id === evaluationId)
  return one ? <ReportBody report={one.report} name={name} sentAt={one.sent_at} note={one.note} idp={idp} coach={coach} />
    : <p className="text-sm text-ink-2">{t('coachSquad:reportNotFound')}</p>
}

/** The period's matches with a published evaluation: his job, did the job, against what was expected. Without `jobs`
 *  (a parent), against what was expected alone. */
function Matches({ report, jobs }: { report: Report; jobs: boolean }) {
  const { t } = useTranslation()
  return <ul className="m-0 grid list-none p-0">
    {report.matches.map(m => <li key={m.event_id} className="grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-baseline gap-3 border-t border-line py-2.5 first:border-t-0 first:pt-0">
      <span className="whitespace-nowrap text-sm text-ink-3">{reportDate(m.day)}</span>
      <span className="grid min-w-0 gap-0.5">
        <span className="break-words text-sm text-ink">{t(m.home_away === 'away' ? 'coachSquad:reportAt' : 'coachSquad:reportVs', { opponent: m.opponent ?? t('coachSquad:reportOpponent') })}
          {m.our_score != null && m.their_score != null && <span className="text-ink-3"> · {m.our_score}–{m.their_score}</span>}</span>
        {jobs && m.job && <span className="break-words text-xs text-ink-3">{t('coachSquad:reportJob', { job: shownJob(m.job) })}</span>}
      </span>
      {m.played ? <span className="grid justify-items-end text-sm">
          {jobs && m.did_job && <span className="font-medium text-ink">{t(`coachMatches:didJob_${m.did_job}`)}</span>}
          {m.against_expectation && <span className={jobs && m.did_job ? 'text-xs text-ink-3' : 'font-medium text-ink'}>{t(`coachMatches:against_${m.against_expectation}`)}</span>}
        </span>
        : <span className="text-sm text-ink-3">{t('coachSquad:reportDidntPlay')}</span>}
    </li>)}
  </ul>
}

/** Each objective's answer at the last report and now; TRAK-823, with `words`, the coach's beside the player's. */
function Objectives({ report, words }: { report: Report; words: Reader | null }) {
  return <ul className="m-0 grid list-none p-0">
    {report.objectives.map(o => words ? <li key={o.id} className="border-t border-line py-3 first:border-t-0 first:pt-0"><ObjectiveItem o={o} reader={words} /></li>
      : <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-t border-line py-2.5 first:border-t-0 first:pt-0">
      <span className="break-words text-sm font-medium text-ink">{shownObjective(o.title)}</span>
      <span className="text-right text-sm">
        {report.last_report_day && o.at_last_report !== o.now && <span className="text-ink-3">{progressLabel(o.at_last_report ?? 'unrated')} → </span>}
        <span className="font-medium text-ink">{progressLabel(o.now ?? 'unrated')}</span>
      </span>
    </li>)}
  </ul>
}

/** A count as words and a bar: "7 of 8" sessions, or homework done. */
function Counted({ done, total, small = false }: { done: number; total: number; small?: boolean }) {
  const { t } = useTranslation()
  return <div className="grid gap-2">
    <span className={small ? 'text-sm text-ink-2' : 'text-xl font-medium text-ink'}>{t('coachSquad:reportOutOf', { n: done, total })}</span>
    <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-line">
      <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.round(done / total * 100))}%` }} />
    </span>
  </div>
}

/** TRAK-824/826: the homework given with this report, and how much of the last report's was done. */
function Homework({ report }: { report: Report }) {
  const { t } = useTranslation()
  const given = report.homework ?? [], last = report.last_homework ?? []
  const SUB = 'text-sm font-semibold text-ink-3'
  return <div className="grid gap-4">
    {given.length > 0 && <div className="grid gap-2">
      <h4 className={SUB}>{t('coachSquad:reportHomeworkGiven')}</h4>
      <ReportHomework report={report} />
    </div>}
    {last.length > 0 && <div className="grid gap-2">
      <h4 className={SUB}>{t('coachSquad:reportHomeworkLast')}</h4>
      <ul className="m-0 grid list-none divide-y divide-line p-0">
        {last.filter(h => h.total > 0).map((h, i) => <li key={i} className="grid gap-1 py-3 first:pt-0 last:pb-0">
          <span className="break-words text-[15px] font-medium text-ink">{homeworkName(h)}</span>
          <Counted done={h.done} total={h.total} small />
        </li>)}
      </ul>
    </div>}
  </div>
}
