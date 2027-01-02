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
  if (!evaluations.ready || (days && !report.data)) return <ReportOutline label={t('coachSquad:loadingReport', { name: first })} />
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
    description={report ? reportPeriod(report.period_from, report.report_day) : undefined}
    aside={one && <StatusPill tone="done">{t('coachSquad:reportSent', { date: reportDate(one.sent_at) })}</StatusPill>}>
    {query.isError ? <LoadError what={t('coachSquad:reportWhat', { name: first })} onRetry={() => { void query.refetch() }} />
      : !query.data ? <ReportOutline label={t('coachSquad:loadingReport', { name: first })} />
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

const TILE_GRID = 'grid grid-cols-2 gap-3 tablet:gap-4 [&>*:last-child:nth-child(odd)]:col-span-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none xl:[&>*:last-child:nth-child(odd)]:col-span-1'

/** TRAK-884: the report's outline while it loads: its header card, the four tiles, Rating bands, then its cards in pairs.
 *  `bare`: without the header card, where the page has its own (ReportBody's `bare`). */
export const ReportOutline = ({ label, bare }: { label: string; bare?: boolean }) => <Outline label={label}><ReportBones bare={bare} /></Outline>
/** Its blocks alone, for a page whose header has its own (FamilyPageOutline). `tiles`: three without homework, as on a
 *  parent's copy. */
export function ReportBones({ bare = false, tiles = 4 }: { bare?: boolean; tiles?: number }) {
  const head = <div className="flex items-center gap-3"><Bone className="size-9 flex-none rounded-xl" /><BoneText className="w-40 text-heading" /></div>
  // Overall, trainings, matches (with its results' squares) and homework.
  const tile = (i: number) => <div key={i} className={`grid content-start gap-3 ${CARD}`}>
    <div className="grid justify-items-start gap-2 tablet:flex tablet:items-center tablet:gap-2.5"><Bone className="size-8 rounded-xl" /><BoneText className="w-20 text-body" /></div>
    {i ? <Bone className="h-[45px] w-20" /> : <BoneText className="w-24 text-title leading-tight" />}
    {i === 2 ? <span className="flex gap-1">{[0, 1, 2].map(n => <Bone key={n} className="size-7 rounded-md" />)}</span> : i > 0 && <Bone className="h-1.5 w-full" />}
    <BoneText className="w-24 text-caption" />
  </div>
  return <div className="grid gap-4">
    {!bare && <div className={`${CARD} flex flex-wrap items-center gap-4`}>
      <Bone className="size-14 flex-none rounded-full" />
      <div className="grid min-w-0 flex-1 gap-2"><Bone className="h-6 w-64 max-w-full" /><Bone className="h-4 w-44" /></div>
      <div className="w-full laptop:w-auto"><Bone className="h-7 w-24 rounded-full" /></div>
    </div>}
    <div className={TILE_GRID}>{[0, 1, 2, 3].slice(0, tiles).map(tile)}</div>
    <div className={`overflow-hidden ${CARD_EDGE}`}>
      <div className="border-b border-line p-5 laptop:px-6">{head}</div>
      <div className="grid grid-cols-2 gap-px border-b border-line bg-line tablet:auto-cols-fr tablet:grid-flow-col tablet:grid-cols-none">
        {[0, 1, 2, 3].map(i => <div key={i} className="grid gap-1 bg-surface px-4 py-3"><BoneText className="w-20 text-meta" /><BoneText className="w-24 text-heading" /></div>)}
      </div>
      <div className="grid gap-3 p-5 laptop:p-6"><BoneText className="w-32 text-body" /><Bone className="h-[184px] w-full" /></div>
    </div>
    <div className="grid gap-4 laptop:grid-cols-2">{[0, 1, 2, 3].map(i => <div key={i} className={`${CARD} grid content-start gap-4`}>
      {head}{[0, 1].map(j => <div key={j} className="grid gap-2"><BoneText className={`text-body ${j ? 'w-40' : 'w-52'}`} /><Bone className="h-1.5 w-full" /><BoneText className="w-44 text-caption" /></div>)}
    </div>)}</div>
  </div>
}
