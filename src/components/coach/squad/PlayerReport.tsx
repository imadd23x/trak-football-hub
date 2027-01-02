import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SECTION_LABEL } from '@/components/trak/standard'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { ARRIVE, Bone, BoneText, Outline } from '@/components/trak/Outline'
import { useSquadEvaluations } from '@/components/coach/season-plan/useEvaluation'
import { useAcademyName } from '@/components/coach/training/useTraining'
import { useFeature } from '@/components/trak/parked'
import { readerOf } from '@/components/player/ReportIdp'
import { CoachQuote, FullReportHead, FullReportParts, type ReportAbout } from '@/components/player/story/FullReport'
import { useAuth } from '@/contexts/AuthContext'
import type { Progress } from '@/lib/objective-progress'
import { useTranslation } from '@/lib/i18n'
import {
  loadPlayerReport, loadSentReports, playerReportKey, reportDate, reportDayOf, reportMonth, reportPeriod, sentReportsKey, withEntry,
  type PlayerReport as Report, type ReportRatings } from '@/lib/player-report'
import type { ChapterKey } from '@/lib/report-chapters'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-527 (Reports 4/10, Imad 21 Nov): Squad › a player's page › View report. The report the squad's plan is working
   towards, as it fills up: the coach's alone until Reports 5/10 sends it. The mockup's second report, with the 21 Nov
   decisions: bands as words, matches from published evaluations only; no "Trak suggests", "Read by", pencil on the
   bands, changing a match result, or helper lines. */

export function PlayerReport({ playerId, name, squad, coachId, about }: { playerId: string; name: string; squad: string | null; coachId: string; about?: ReportAbout }) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const evaluations = useSquadEvaluations(coachId, squad ? [squad] : [])
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
  const academy = useAcademyName().data
  const mine = evaluations.list.find(e => e.squad === squad)
  const days = mine ? reportDayOf(mine.plan, mine.due, mine.sentDays) : null
  const report = useQuery({
    queryKey: playerReportKey(coachId, playerId, days?.reportDay ?? null),
    queryFn: () => loadPlayerReport(playerId, days!.reportDay, days!.lastReportDay),
    enabled: !!days,
  })

  if (evaluations.failed || report.isError) return <LoadError what={t('coachSquad:reportWhat', { name: first })}
    onRetry={() => { evaluations.retry(); void report.refetch() }} />
  if (!evaluations.ready || (days && !report.data)) return <ReportOutline note={false} label={t('coachSquad:loadingReport', { name: first })} />
  // Reports follow the evaluation: a squad whose plan isn't shared, or has no dates, has no report.
  if (!days || !report.data) return <p className="text-caption text-ink-2">{t('coachSquad:noReportYet')}</p>
  return <ReportBody report={report.data} name={name} idp={idp} coach={coach} about={{ academy, ...about }} />
}

/** What report day's Preview adds to the report: the ratings and answers on screen and the note (TRAK-531), the
 *  objectives added and the player's own choice among them (TRAK-823), the homework Send will give (TRAK-826). */
export type ReportEntry = {
  ratings: ReportRatings; progress: Partial<Record<string, Progress>>; note: string; add?: string[]; choice?: string | null; homework?: Report['homework']
}

/** TRAK-908 (Reports 4/4): report day's pop-up, a card on a laptop and the whole screen on a phone. With `entry`, Preview:
 *  the report as Send will store it. Without, the report sent on `reportDay`, with its Sent date. The pop-up's head says
 *  whose report it is and its period, so the report starts at its tiles. */
export function ReportPopup({ open, onClose, playerId, name, coachId, reportDay, lastReportDay, entry, about }: {
  open: boolean; onClose: () => void; playerId: string; name: string; coachId: string; reportDay: string; lastReportDay: string | null
  entry?: ReportEntry
  /** TRAK-1120: the player's position and number from report day's roster, for the report's head, as on Squad. */
  about?: ReportAbout
}) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
  const academy = useAcademyName(open).data
  const draft = useQuery({ queryKey: playerReportKey(coachId, playerId, reportDay), queryFn: () => loadPlayerReport(playerId, reportDay, lastReportDay), enabled: open && !!entry })
  const sent = useQuery({ queryKey: sentReportsKey(coachId, playerId), queryFn: () => loadSentReports(playerId), enabled: open && !entry })
  const query = entry ? draft : sent
  const one = entry ? undefined : sent.data?.find(r => r.report.report_day === reportDay)
  const report = entry ? draft.data && withEntry(draft.data, entry.ratings, entry.progress, entry.add ?? [], entry.choice, entry.homework) : one?.report
  return <BottomSheet className="arc" open={open} onOpenChange={next => { if (!next) onClose() }} wide detents={[1]}
    title={t('coachSquad:reportOf', { name: first, month: reportMonth(reportDay) })}
    // TRAK-1121: while it loads, the period's line is held, so the report doesn't drop by it when it comes.
    description={report ? reportPeriod(report.period_from, report.report_day) : query.isPending ? ' ' : undefined}
    aside={one && <StatusPill tone="done">{t('coachSquad:reportSent', { date: reportDate(one.sent_at) })}</StatusPill>}>
    {query.isError ? <LoadError what={t('coachSquad:reportWhat', { name: first })} onRetry={() => { void query.refetch() }} />
      : !query.data ? <ReportOutline bare note={entry ? !!entry.note.trim() : true} label={t('coachSquad:loadingReport', { name: first })} />
      : report ? <ReportBody report={report} name={name} sentAt={one?.sent_at} note={entry ? entry.note : one?.note} idp={idp} coach={coach} about={{ academy, ...about }} bare />
      : <p className="text-caption text-ink-2">{t('coachSquad:reportNotFound')}</p>}
  </BottomSheet>
}

/** Who reads a report: the coach; the player, his own copy (TRAK-529); a parent, the parents' copy, which never shows
 *  the job or "Did the job?", whatever the copy holds (TRAK-319). Its note is the report's, to the player and parents. */
export type ReportReader = 'coach' | 'player' | 'parent'

/** A report: as it fills up, or, with `sentAt`, as it was sent (TRAK-528); with the note to the player and parents.
 *  TRAK-1084 (Player reports 11/12): the same body for the coach, the player and a parent, in the story's order. The
 *  parents' copy never shows a job, "Did the job?" or homework, whatever the copy holds (TRAK-319, TRAK-826).
 *  TRAK-1118 (Report look 11/11, Tarek 1 Jan): the report mockup's Full report for every reader, in the report palette:
 *  the head on pine (FullReportHead), the coach’s note on iris, then the parts on paper cards, two columns from 640 px
 *  of page. With `idp`, the objectives show the player's word beside the coach's (`coach`, his name) and Up next the
 *  next objectives. `about`, what the page knows of the player (academy, position, number). */
export function ReportBody({ report, name, sentAt, note, reader = 'coach', idp = false, coach, bare = false, explore, about }: {
  report: Report; name: string; sentAt?: string; note?: string; reader?: ReportReader; idp?: boolean; coach?: string | null
  /** TRAK-908: in a pop-up whose head already says whose report it is and its Sent date. */
  bare?: boolean
  /** TRAK-1085, the player's Full report only: where a part's chapter opens in the story; null where it has none. */
  explore?: (chapter: ChapterKey) => string | null
  about?: ReportAbout
}) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const words = readerOf(reader, name, coach)
  const jobs = reader !== 'parent'
  const said = note?.trim()
  const empty = !report.assessments.length && !report.matches.length && !report.objectives.length && !report.trainings.total && !said
  return <div className={`report-palette grid min-w-0 gap-4 text-ink [container-type:inline-size] ${ARRIVE}`}>
    {reader === 'coach' && !bare && <div>{sentAt
      ? <StatusPill tone="done">{t('coachSquad:reportSent', { date: reportDate(sentAt) })}</StatusPill>
      : <StatusPill tone="needs">{t('coachSquad:reportInProgress', { date: reportDate(report.report_day) })}</StatusPill>}</div>}
    <FullReportHead report={report} about={about} />
    {said && <CoachQuote note={said} coach={words.coach} />}
    <FullReportParts report={report} reader={reader} words={words} first={first} idp={idp} jobs={jobs} sentAt={sentAt} explore={explore} />
    {empty && <p className="text-caption text-ink-2">{t('coachSquad:reportNothingYet')}</p>}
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
  return <section aria-labelledby={id} className={`${CARD} grid gap-2`}>
    <h4 id={id} className={SECTION_LABEL}>{t('coachSquad:sentReports')}</h4>
    <ul className="m-0 grid list-none p-0">
      {sent.data.map(r => {
        const month = reportMonth(r.report.report_day)
        return <li key={r.evaluation_id} className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
          <span className="grid min-w-0 gap-0.5">
            <span className="text-caption font-medium text-ink">{t('coachSquad:sentReportName', { month })}</span>
            <span className="text-note text-ink-3">{t('coachSquad:reportSent', { date: reportDate(r.sent_at) })}</span>
          </span>
          <Button variant="secondary" size="sm" aria-label={t('coachSquad:openReportName', { name: first, month })}
            onClick={() => onOpen(r.evaluation_id)}>{t('coachSquad:openReport')}</Button>
        </li>
      })}
    </ul>
  </section>
}

/** TRAK-528: one report he was sent, by its report day's evaluation, as it was sent. */
export function SentReport({ playerId, evaluationId, name, coachId, about }: { playerId: string; evaluationId: string; name: string; coachId: string; about?: ReportAbout }) {
  const { t } = useTranslation()
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
  const academy = useAcademyName().data
  const first = name.split(' ')[0]
  const sent = useQuery({ queryKey: sentReportsKey(coachId, playerId), queryFn: () => loadSentReports(playerId) })
  if (sent.isError) return <LoadError what={t('coachSquad:reportWhat', { name: first })} onRetry={() => { void sent.refetch() }} />
  if (!sent.data) return <ReportOutline label={t('coachSquad:loadingReport', { name: first })} />
  const one = sent.data.find(r => r.evaluation_id === evaluationId)
  return one ? <ReportBody report={one.report} name={name} sentAt={one.sent_at} note={one.note} idp={idp} coach={coach} about={{ academy, ...about }} />
    : <p className="text-caption text-ink-2">{t('coachSquad:reportNotFound')}</p>
}

/** TRAK-884: the report's outline while it loads. TRAK-1121: in TRAK-1118's shape. `bare`: without the Sent pill, where
 *  the page's own header says it (ReportBody's `bare`). */
export const ReportOutline = ({ label, bare, note }: { label: string; bare?: boolean; note?: boolean }) =>
  <Outline label={label}><ReportBones bare={bare} note={note} /></Outline>
/** Its blocks alone, for a page whose header has its own (FamilyPageOutline): the head on pine, the coach's quote, then
 *  the paper cards, two columns from 640 px of report with Next up across both, sized as FullReport.tsx sizes them.
 *  `homework`: the drill and At home lines, which a parent's copy never has. `note`: the coach's quote; a sent report
 *  usually has one, a report still being written (Squad's, an empty Preview) has none. */
export function ReportBones({ bare = false, homework = true, note = true }: { bare?: boolean; homework?: boolean; note?: boolean }) {
  const sheet = (key: string, rows: ReactNode, wide = false) => <div key={key}
    className={`${CARD} min-w-0 ${wide ? '[@container(min-width:640px)]:col-span-2' : ''}`}>
    <div className="mb-3 flex min-h-11 items-center"><BoneText className="w-32 text-card" /></div>
    {rows}
  </div>
  const line = (i: number) => <div key={i} className="mt-4 grid gap-2 border-t border-line pt-4"><BoneText className="w-44 text-body" /><BoneText className="w-56 text-caption" /></div>
  return <div className="grid min-w-0 gap-4 [container-type:inline-size]">
    {!bare && <Bone className="h-7 w-44 rounded-full" />}
    <div className={`${CARD_EDGE} flex min-h-[182px] items-center p-5 [container-type:inline-size] laptop:min-h-[240px] laptop:px-[5%] laptop:py-10`}>
      <div className="grid w-[62%] laptop:w-[52%]">
        <BoneText className="w-32 text-note leading-tight" />
        {/* In the head's 62% on a phone, a name and its facts each fill two lines; on a laptop, one. */}
        <BoneText className="mt-3 w-full font-kit kit-headline laptop:mt-5" /><BoneText className="w-4/5 font-kit kit-headline laptop:hidden" />
        <BoneText className="mt-2 w-full text-caption laptop:text-body" /><BoneText className="w-1/2 text-caption laptop:hidden" />
      </div>
    </div>
    {note && <div className={`${CARD_EDGE} flex items-center gap-4 p-5 laptop:gap-6 laptop:px-[5%] laptop:py-[30px]`}>
      <Bone className="size-[52px] shrink-0 rounded-xl laptop:size-16" />
      <div className="grid min-w-0 flex-1 gap-2">
        <BoneText className="w-full text-heading leading-[1.35]" />
        <BoneText className="w-28 text-caption" />
      </div>
    </div>}
    <div className="grid gap-4 [@container(min-width:640px)]:grid-cols-2">
      {sheet('progress', [0, 1, 2, 3, 4].map(i => <div key={i} className="flex items-center justify-between gap-3 border-t border-line py-3">
        <BoneText className="w-24 text-body" /><BoneText className="w-20 text-body" /></div>))}
      {sheet('training', <>
        {/* Trainings attended: the count, its words, its ticks across the card. */}
        <div className="grid gap-2"><Bone className="h-10 w-16" /><BoneText className="w-32 text-caption" /><Bone className="h-3 w-full" /></div>
        {homework && <BoneText className="mt-3.5 w-4/5 text-body" />}
      </>)}
      {sheet('matchdays', <><BoneText className="w-52 text-body" />{[0, 1].map(line)}</>)}
      {sheet('worked', [0, 1].map(line))}
      {sheet('next', <><BoneText className="mb-3 w-44 text-body" />{[0, 1].map(line)}{homework && <BoneText className="mt-4 w-3/5 text-body" />}</>, true)}
    </div>
  </div>
}
