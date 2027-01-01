import { ResultMark } from '@/components/trak/standard/ResultMark'
import type { ComponentType, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ArrowUpRight, ChartColumn, FileText, Flag, House, Minus, Star, Target, TrafficCone, type LucideProps } from 'lucide-react'
import { PitchIcon } from '@/components/icons/PitchIcon'
import { SECTION_LABEL } from '@/components/trak/standard'
import { useQuery } from '@tanstack/react-query'
import { PlayerFace } from '@/components/trak/PlayerFace'
import { StatusPill } from '@/components/trak/standard/StatusPill'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { LoadError } from '@/components/trak/LoadError'
import { ARRIVE, Bone, BoneText, Outline } from '@/components/trak/Outline'
import { useSquadEvaluations } from '@/components/coach/season-plan/useEvaluation'
import { useFeature } from '@/components/trak/parked'
import { NextObjectives, ObjectiveItem, ReportHomework, nextDates, readerOf, type Reader } from '@/components/player/ReportIdp'
import { MatchTicket } from '@/components/player/story/Matchdays'
import { Overview, takeaway } from '@/components/player/story/Overview'
import { ReportBands } from '@/components/coach/squad/ReportBands'
import { useAuth } from '@/contexts/AuthContext'
import { progressLabel, type Progress } from '@/lib/objective-progress'
import { useTranslation } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'
import { homeworkName } from '@/lib/training/library/homework'
import {
  bandChange, loadPlayerReport, loadSentReports, matchResult, playerReportKey, reportDate, reportDayOf, reportMonth, reportPeriod, reportSummary,
  sentReportsKey, withEntry,
  type PlayerReport as Report, type ReportRatings } from '@/lib/player-report'
import { shownObjective } from '@/lib/objective-words'
import type { ChapterKey } from '@/lib/report-chapters'
import { CARD, CARD_EDGE } from '@/components/trak/standard/SectionCard'

/* TRAK-527 (Reports 4/10, Imad 21 Nov): Squad › a player's page › View report. The report the squad's plan is working
   towards, as it fills up: the coach's alone until Reports 5/10 sends it. The mockup's second report, with the 21 Nov
   decisions: bands as words, matches from published evaluations only; no "Trak suggests", "Read by", pencil on the
   bands, changing a match result, or helper lines. */

const REPORT_CARD = `grid content-start gap-4 ${CARD}`

type Icon = ComponentType<LucideProps>

/** TRAK-883 (coach mockup 12/13, Imad 17 Dec: "i have to squint to see that the headers of each card are the actual
 *  headers"): a card's title is bold, with its icon before it and its count at the right. TRAK-1085: `explore`, the way
 *  into the part's chapter of the story, beside its title. */
function CardHead({ id, icon: Icon, title, end, explore }: { id: string; icon: Icon; title: string; end?: ReactNode; explore?: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-xl bg-raised text-ink"><Icon size={18} strokeWidth={1.75} /></span>
    <h3 id={id} className="min-w-0 break-words text-heading font-semibold text-ink">{title}</h3>
    {explore}
    {end && <span className="ml-auto text-caption text-ink-2">{end}</span>}
  </div>
}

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
  if (!evaluations.ready || (days && !report.data)) return <ReportOutline label={t('coachSquad:loadingReport', { name: first })} />
  // Reports follow the evaluation: a squad whose plan isn't shared, or has no dates, has no report.
  if (!days || !report.data) return <p className="text-caption text-ink-2">{t('coachSquad:noReportYet')}</p>
  return <ReportBody report={report.data} name={name} idp={idp} coach={coach} />
}

/** What report day's Preview adds to the report: the ratings and answers on screen and the note (TRAK-531), the
 *  objectives added and the player's own choice among them (TRAK-823), the homework Send will give (TRAK-826). */
export type ReportEntry = {
  ratings: ReportRatings; progress: Partial<Record<string, Progress>>; note: string; add?: string[]; choice?: string | null; homework?: Report['homework']
}

/** TRAK-908 (Reports 4/4): report day's pop-up, a card on a laptop and the whole screen on a phone. With `entry`, Preview:
 *  the report as Send will store it. Without, the report sent on `reportDay`, with its Sent date. The pop-up's head says
 *  whose report it is and its period, so the report starts at its tiles. */
export function ReportPopup({ open, onClose, playerId, name, coachId, reportDay, lastReportDay, entry }: {
  open: boolean; onClose: () => void; playerId: string; name: string; coachId: string; reportDay: string; lastReportDay: string | null
  entry?: ReportEntry
}) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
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
      : report ? <ReportBody report={report} name={name} sentAt={one?.sent_at} note={entry ? entry.note : one?.note} idp={idp} coach={coach} bare />
      : <p className="text-caption text-ink-2">{t('coachSquad:reportNotFound')}</p>}
  </BottomSheet>
}

/** Who reads a report: the coach; the player, his own copy (TRAK-529); a parent, the parents' copy, which never shows
 *  the job or "Did the job?", whatever the copy holds (TRAK-319). Its note is the report's, to the player and parents. */
export type ReportReader = 'coach' | 'player' | 'parent'

/** A report: as it fills up, or, with `sentAt`, as it was sent (TRAK-528); with the note to the player and parents. A
 *  family's page has its own header (TRAK-529), so the body starts at the ratings. TRAK-823: with `idp`, the objectives
 *  show the player's word beside the coach's (`coach`, his name), and Next period's objectives follow.
 *  TRAK-843 (Imad 15 Dec): laid out like Arc's Metrics dashboard: the header, then a tile per rating band over one chart
 *  (ReportBands), then an even grid of the parts, each only when it has something to show. Two columns on a laptop,
 *  one on a phone; the cards of a row are as tall as each other, and an odd last card takes the whole row.
 *  TRAK-1084 (Player reports 11/12, index TRAK-1073): the same body for the coach, the player and a parent, read in the
 *  story's order and by its chapters' names: the one line the sent facts support (takeaway, worded for its reader; the
 *  player's under his period and jersey, as the story opens), Progress, then Matchdays (every match's ticket, across the
 *  page), Training (the objectives and the last homework done), the coach's note and Up next (the next objectives and
 *  the homework set). The parents' copy never shows a job, "Did the job?" or homework, whatever the copy holds. */
export function ReportBody({ report, name, sentAt, note, reader = 'coach', idp = false, coach, bare = false, explore }: {
  report: Report; name: string; sentAt?: string; note?: string; reader?: ReportReader; idp?: boolean; coach?: string | null
  /** TRAK-908: in a pop-up whose head already says whose report it is, the period and the Sent date. */
  bare?: boolean
  /** TRAK-1085, the player's Full report only: where a part's chapter opens in the story; null where it has none. */
  explore?: (chapter: ChapterKey) => string | null
}) {
  const { t } = useTranslation()
  const first = name.split(' ')[0]
  const words = idp ? readerOf(reader, name, coach) : null
  const dates = idp ? nextDates(report) : null
  const s = reportSummary(report)
  // TRAK-826: homework and match jobs never show on the parents' copy, whatever the copy holds (TRAK-319).
  const jobs = reader !== 'parent'
  const said = note?.trim()
  const month = reportMonth(report.report_day)
  const line = takeaway({ report }, reader === 'player' ? undefined : first)
  const given = jobs ? report.homework ?? [] : []
  const done = jobs ? (report.last_homework ?? []).filter(h => h.total > 0) : []
  const exploreOf = (chapter: ChapterKey, label: string) => {
    const to = explore?.(chapter)
    return to ? <Link to={to} aria-label={t('common:storyExploreName', { chapter: label })}
      className="-my-1 inline-flex min-h-11 items-center gap-1 rounded-md text-caption font-medium text-ink-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {t('common:storyExplore')}<ArrowUpRight size={16} aria-hidden="true" /></Link> : null
  }
  const part = (key: ChapterKey, icon: Icon, title: string, end: string | null, body: ReactNode, label = title) => {
    const id = `${key}-${report.squad_player_id}`
    return <section key={key} aria-labelledby={id} className={REPORT_CARD}>
      <CardHead id={id} icon={icon} title={title} end={end} explore={exploreOf(key, label)} />
      {body}
    </section>
  }
  // A part with two lists names each; with one, the card's title is enough.
  const lists = (...items: [string, ReactNode][]) => {
    const shown = items.filter(([, list]) => list)
    return shown.length > 1 ? <div className="grid gap-4">{shown.map(([title, list]) => <div key={title} className="grid gap-2">
      <h4 className="text-caption font-semibold text-ink-3">{title}</h4>{list}</div>)}</div> : shown[0]?.[1]
  }
  // TRAK-883: trainings, and how many matches he played, are the tiles' to say; the cards don't say them again.
  const parts = [
    (report.objectives.length > 0 || done.length > 0) && part('training', Target, t('common:chapterTraining'),
      report.objectives.length ? t('coachSquad:reportOnTrackOf', { n: s.objectives.onTrack, total: s.objectives.total }) : null,
      lists([t('coachSquad:reportObjectivesTitle'), report.objectives.length > 0 && <Objectives report={report} words={words} />],
        [t('common:homePracticeDone'), done.length > 0 && <HomeworkDone done={done} />])),
    said && part('coach', FileText, reader === 'player' ? t('common:fromYourCoach') : t('common:chapterCoach'), null,
      <p className="whitespace-pre-line break-words text-body leading-relaxed text-ink">{said}</p>, t('common:chapterCoach')),
    ((dates && words) || given.length > 0) && part('next', Flag, t('common:chapterNext'), dates,
      lists([t('common:nextObjectives'), !!dates && !!words && <NextObjectives report={report} reader={words} />],
        [t('coachSquad:reportHomeworkGiven'), given.length > 0 && <ReportHomework report={report} />])),
  ].filter(Boolean)

  return <div className={`grid gap-4 ${ARRIVE}`}>
    {reader === 'coach' && !bare && <article aria-label={t('coachSquad:reportOf', { name: first, month })} className={REPORT_CARD}>
      <div className="flex flex-wrap items-center gap-4">
        <PlayerFace name={name} size="lg" />
        <div className="grid min-w-0 flex-1 gap-1">
          <h2 className="break-words text-card font-medium text-ink">{t('coachSquad:reportOf', { name: first, month })}</h2>
          <p className="text-caption text-ink-2">{reportPeriod(report.period_from, report.report_day)}</p>
        </div>
        {/* On a phone the state sits on its own line under the title; on a laptop, at the card's right. */}
        <div className="w-full laptop:w-auto">{sentAt
          ? <StatusPill tone="done">{t('coachSquad:reportSent', { date: reportDate(sentAt) })}</StatusPill>
          : <StatusPill tone="needs">{t('coachSquad:reportInProgress', { date: reportDate(report.report_day) })}</StatusPill>}</div>
      </div>
      {line && <p className="m-0 text-body font-medium text-ink">{line}</p>}
    </article>}
    {reader === 'player' ? <Overview one={{ report }} actions={null} />
      : (reader === 'parent' || bare) && line && <p className="m-0 text-heading font-medium text-ink">{line}</p>}
    <Tiles report={report} jobs={jobs} />
    <ReportBands report={report} overall={false}
      head={<CardHead id={`bands-${report.squad_player_id}`} icon={ChartColumn} title={t('common:chapterProgress')}
        explore={exploreOf('progress', t('common:chapterProgress'))} />} />
    {report.matches.length > 0 && part('matchdays', PitchIcon, t('common:chapterMatchdays'), null,
      <ul className="m-0 grid list-none gap-3 p-0 tablet:grid-cols-2 xl:grid-cols-3">
        {report.matches.map(m => <li key={m.event_id} className="grid content-start rounded-xl border border-line">
          <MatchTicket m={m} jobs={jobs} reader={reader} sentAt={sentAt} as="h4" compact />
        </li>)}
      </ul>)}
    {parts.length > 0 && <div className="grid gap-4 laptop:grid-cols-2 laptop:[&>*:last-child:nth-child(odd)]:col-span-2">{parts}</div>}
    {!s.now && !parts.length && !report.matches.length && <p className="text-caption text-ink-2">{t('coachSquad:reportNothingYet')}</p>}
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
export function SentReport({ playerId, evaluationId, name, coachId }: { playerId: string; evaluationId: string; name: string; coachId: string }) {
  const { t } = useTranslation()
  const idp = useFeature('idp')
  const coach = useAuth().profile?.full_name
  const first = name.split(' ')[0]
  const sent = useQuery({ queryKey: sentReportsKey(coachId, playerId), queryFn: () => loadSentReports(playerId) })
  if (sent.isError) return <LoadError what={t('coachSquad:reportWhat', { name: first })} onRetry={() => { void sent.refetch() }} />
  if (!sent.data) return <ReportOutline label={t('coachSquad:loadingReport', { name: first })} />
  const one = sent.data.find(r => r.evaluation_id === evaluationId)
  return one ? <ReportBody report={one.report} name={name} sentAt={one.sent_at} note={one.note} idp={idp} coach={coach} />
    : <p className="text-caption text-ink-2">{t('coachSquad:reportNotFound')}</p>
}

/** TRAK-883 (coach mockup 12/13): the report at a glance, four tiles at the top: the overall band against the last
 *  report, trainings attended, matches played (TRAK-902) and homework done. A tile shows
 *  only when the report has its numbers; the parents' copy has no homework (TRAK-826). */
function Tiles({ report, jobs }: { report: Report; jobs: boolean }) {
  const { t } = useTranslation()
  const s = reportSummary(report)
  const change = bandChange(report)
  const played = report.matches.filter(m => m.played).length
  const last = (report.last_homework ?? []).filter(h => h.total > 0)
  const hw = { done: last.reduce((n, h) => n + h.done, 0), total: last.reduce((n, h) => n + h.total, 0) }
  const results = report.matches.flatMap(m => { const letter = matchResult(m); return letter ? [{ id: m.event_id, letter }] : [] })
  const Way = change && { up: ArrowUp, down: ArrowDown, same: Minus }[change.way]
  const tiles = [
    s.overall && <Tile key="overall" id={`overall-tile-${report.squad_player_id}`} icon={Star} title={t('coachSquad:reportOverall')}>
      <p className="min-w-0 text-title font-semibold leading-tight text-ink">{bandWord(s.overall.word)}</p>
      {change && Way && <p className="flex items-start gap-1 text-caption text-ink-2">
        {/* 3b: up is green; down and level stay grey. */}
        <Way size={15} strokeWidth={2} aria-hidden="true" className={`mt-0.5 flex-none ${change.way === 'up' ? 'text-success' : 'text-ink-3'}`} />
        {change.way === 'same' ? t('coachSquad:reportSame') : t(change.way === 'up' ? 'coachSquad:reportUp' : 'coachSquad:reportDown', { band: bandWord(change.before.word) })}
      </p>}
    </Tile>,
    s.trainings.total > 0 && <Tile key="trainings" id={`trainings-tile-${report.squad_player_id}`} icon={TrafficCone} title={t('nav:trainings')}>
      <Figure n={s.trainings.attended} total={s.trainings.total} bar label={t('coachSquad:reportTileAttended')} />
    </Tile>,
    report.matches.length > 0 && <Tile key="matches" id={`matches-tile-${report.squad_player_id}`} icon={PitchIcon} title={t('nav:matches')}>
      {/* TRAK-902 (Imad, 18 Dec): the matches he played in, on every copy; whether he did his job is Match by match's. */}
      <Figure n={played} total={report.matches.length} label={t('coachSquad:reportTilePlayed')}>
        {/* The results as the squares the player's Matches has; the scores are on the Matchdays tickets. */}
        {results.length > 0 && <span aria-hidden="true" className="flex flex-wrap gap-1">
          {results.map(r => <ResultMark key={r.id} letter={r.letter} />)}
        </span>}
      </Figure>
    </Tile>,
    jobs && hw.total > 0 && <Tile key="homework" id={`homework-tile-${report.squad_player_id}`} icon={House} title={t('common:homework')}>
      <Figure n={hw.done} total={hw.total} bar label={t('coachSquad:reportTileSessions')} />
    </Tile>,
  ].filter(Boolean)
  if (!tiles.length) return null
  // Two across on a phone and a laptop, the last one across both when the count is odd; four in a row from 1,280 px.
  return <div className={TILE_GRID}>{tiles}</div>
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

function Tile({ id, icon: Icon, title, children }: { id: string; icon: Icon; title: string; children: ReactNode }) {
  // A group, not a region: the cards below are the report's parts, and one of them has the same name.
  return <div role="group" aria-labelledby={id} className={`grid min-w-0 content-start gap-3 ${CARD}`}>
    {/* On a phone the icon sits above the title, so a long word ("Προπονήσεις") is never split. */}
    <div className="grid min-w-0 justify-items-start gap-2 tablet:flex tablet:items-center tablet:gap-2.5">
      <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-xl bg-raised text-ink"><Icon size={17} strokeWidth={1.75} /></span>
      <h3 id={id} className="min-w-0 text-body font-semibold text-ink">{title}</h3>
    </div>
    {children}
  </div>
}

/** A tile's number, "7 / 8", read as "7 of 8"; a bar under it where it's a share, then what it counts. */
function Figure({ n, total, bar = false, label, children }: { n: number; total: number; bar?: boolean; label: string; children?: ReactNode }) {
  const { t } = useTranslation()
  return <>
    <p className="text-ink">
      <span aria-hidden="true" className="font-kit kit-card leading-none">{n}<span className="kit-row text-ink-2"> / {total}</span></span>
      <span className="sr-only">{t('coachSquad:reportOutOf', { n, total })}</span>
    </p>
    {bar && <Bar done={n} total={total} />}
    {children}
    <p className="text-caption text-ink-2">{label}</p>
  </>
}

function Bar({ done, total }: { done: number; total: number }) {
  return <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-line">
    <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.round(done / total * 100))}%` }} />
  </span>
}

/** Each objective's answer at the last report and now; TRAK-823, with `words`, the coach's beside the player's. */
function Objectives({ report, words }: { report: Report; words: Reader | null }) {
  return <ul className="m-0 grid list-none p-0">
    {report.objectives.map(o => words ? <li key={o.id} className="border-t border-line py-3 first:border-t-0 first:pt-0"><ObjectiveItem o={o} reader={words} /></li>
      : <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-t border-line py-2.5 first:border-t-0 first:pt-0">
      <span className="break-words text-caption font-medium text-ink">{shownObjective(o.title)}</span>
      <span className="text-right text-caption">
        {report.last_report_day && o.at_last_report !== o.now && <span className="text-ink-3">{progressLabel(o.at_last_report ?? 'unrated')} → </span>}
        <span className="font-medium text-ink">{progressLabel(o.now ?? 'unrated')}</span>
      </span>
    </li>)}
  </ul>
}

/** A count as words and a bar: "7 of 8" sessions, or homework done. */
function Counted({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation()
  return <div className="grid gap-2">
    <span className="text-caption text-ink-2">{t('coachSquad:reportOutOf', { n: done, total })}</span>
    <Bar done={done} total={total} />
  </div>
}

/** TRAK-824/826: how much of the last report's homework was done, drill by drill (TRAK-1084: under Training). */
function HomeworkDone({ done }: { done: NonNullable<Report['last_homework']> }) {
  return <ul className="m-0 grid list-none divide-y divide-line p-0">
    {done.map((h, i) => <li key={i} className="grid gap-1 py-3 first:pt-0 last:pb-0">
      <span className="break-words text-body font-medium text-ink">{homeworkName(h)}</span>
      <Counted done={h.done} total={h.total} />
    </li>)}
  </ul>
}
