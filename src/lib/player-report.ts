import { useEffect } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/integrations/supabase/client'
import { dateLocale, i18n } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'
import { scoreToBand } from '@/lib/rating-engine'
import { BANDS, PINE_BANDS, bandConfig, type BandConfig } from '@/lib/types'
import { evaluationDates, rhythmOf, type EvaluationDue } from '@/lib/evaluation'
import type { Progress } from '@/lib/objective-progress'
import type { AttributeKey } from '@/lib/squad/attributes'
import { STAGES, areasOf, isStage, overallOfRow, stageColours, type AreaKey, type Scale } from '@/lib/rating-areas'
import { markOpened, wasOpened } from '@/lib/games/news'
import { trackEvent } from '@/lib/telemetry'
import type { ChapterKey } from '@/lib/report-chapters'

/* TRAK-527 (Reports 4/10, Imad 21 Nov): one player's report for one report day, for the coach. Report days cut the
   season into periods: the season plan's evaluation dates (evaluation.ts), the first period from the season's first
   day. coach_player_report() gathers the period's facts; this file turns them into what the page shows, with the same
   bands as the player's page (scoreToBand, the overall rounded to one decimal as coach_rating is). */

/** TRAK-814: a four-area assessment leaves work rate and coachability empty; `scale` stages is 0 to 2 (U12 and under).
 *  A report sent before TRAK-812 has no scale: six areas, in bands. */
export type ReportRatings = Record<AttributeKey, number | null> & { scale?: 'bands' | 'stages' }
export type ReportAssessment = { id: string; day: string } & ReportRatings
export type ReportMatch = {
  event_id: string; day: string; opponent: string | null; home_away: string | null
  our_score: number | null; their_score: number | null; job: string; played: boolean
  did_job: 'yes' | 'partly' | 'not_yet' | null; against_expectation: 'below' | 'met' | 'above' | null
}
/** TRAK-822: `source` 'player' is the player's own choice; `player_word` is theirs from the self-reflection, if any. */
export type ReportObjective = {
  id: string; title: string; at_last_report: Progress | null; now: Progress | null; source?: string; player_word?: Progress | null
}
export type PlayerReport = {
  squad_player_id: string; player_name: string; squad: string
  season_starts_on: string; period_from: string; report_day: string; last_report_day: string | null
  assessments: ReportAssessment[]; before_season: ReportAssessment | null
  matches: ReportMatch[]; objectives: ReportObjective[]; trainings: { attended: number; total: number }
  /** TRAK-822, absent from reports sent before: the report's scale, the objectives carried into the next period (unmet
   *  and newly added) and that period's dates (null after the season's last report day). */
  scale?: Scale; next_period?: { from: string; to: string } | null
  next_objectives?: { id: string; title: string; source: string }[]
  /** TRAK-823: the season's report days, for the progress chart. */
  report_days?: string[]
  /** TRAK-824, never in the parents' copy: the homework given on this report day, and how much of the last report
   *  day's was done (total = per_week × its weeks). */
  // TRAK-841: a set drill, or the coach's own (title and steps, no drill); reports sent before it have only drills.
  homework?: { id: string; area: string; drill?: string | null; title?: string | null; steps?: string | null; per_week: number; ends_on: string }[]
  last_homework?: { area: string; drill?: string | null; title?: string | null; per_week: number; done: number; total: number }[]
}

export const playerReportKey = (coachId: string | undefined, playerId: string, reportDay: string | null) =>
  ['coach', coachId, 'player-report', playerId, reportDay] as const

export async function loadPlayerReport(playerId: string, reportDay: string, lastReportDay: string | null): Promise<PlayerReport> {
  const { data, error } = await supabase.rpc('coach_player_report', {
    p_squad_player_id: playerId, p_report_day: reportDay, p_last_report_day: lastReportDay ?? undefined,
  })
  if (error) throw error
  return data as unknown as PlayerReport
}

/** TRAK-1079: a match's result from both scores: W, D or L; null while either is missing, never a 0–0. */
export const matchResult = (m: Pick<ReportMatch, 'our_score' | 'their_score'>) => m.our_score == null || m.their_score == null ? null
  : m.our_score > m.their_score ? 'W' as const : m.our_score < m.their_score ? 'L' as const : 'D' as const

/** TRAK-528 (Reports 5/10): a report as it was sent, the coach's copy (report_for_player). */
export type SentReport = { evaluation_id: string; sent_at: string; report: PlayerReport; note: string }

const latestFirst = (rows: SentReport[]) => rows.sort((a, b) => b.report.report_day.localeCompare(a.report.report_day))

export const familyReportsKey = (childId: string, asPlayer: boolean) => ['family-reports', childId, asPlayer ? 'player' : 'parent'] as const

/** TRAK-529 (Reports 6/10): a child's sent reports, the latest report day first. The player reads his own copy; a
 *  guardian reads the parents' copy (no job or "Did the job?", and only the report's note to the player and parents,
 *  TRAK-531) and never asks for the player's, whose note can be an older message for him alone. */
/** TRAK-530: with the name of the coach who sent it, for the bell. TRAK-820: `locked` while it waits for the
 *  player's self-reflection for its report day (the player's copy only). */
export type FamilyReport = SentReport & { coachName: string | null; locked?: boolean }

/** TRAK-820: the player's reports waiting for their self-reflection. A failed read opens them all: the lock asks for
 *  the self-reflection, it guards nothing. */
async function lockedReports(signal: AbortSignal): Promise<Set<string>> {
  try {
    const { data, error } = await supabase.rpc('my_locked_reports').abortSignal(signal)
    return new Set(error ? [] : data ?? [])
  } catch {
    return new Set()
  }
}

const sentBy = (evaluationId: string, squadPlayerId: string) => `${evaluationId} ${squadPlayerId}`

/** TRAK-1099: the coach's name as each report's assessment kept it (sending the report makes one per player, with the
 *  name). A player can't read the coach's profile (players get no rule on profiles, TRAK-300), but reads his own
 *  assessments, as a guardian does. */
async function sentByNames(sent: SentReport[], squads: string[], signal: AbortSignal): Promise<Map<string, string>> {
  if (!sent.length) return new Map()
  const { data, error } = await supabase.from('coach_assessments').select('evaluation_id, squad_player_id, coach_name_snapshot')
    .in('evaluation_id', [...new Set(sent.map(r => r.evaluation_id))]).in('squad_player_id', squads).abortSignal(signal).retry(false)
  if (error) throw error
  return new Map((data ?? []).flatMap(a => a.evaluation_id && a.coach_name_snapshot?.trim()
    ? [[sentBy(a.evaluation_id, a.squad_player_id), a.coach_name_snapshot.trim()] as const] : []))
}

export async function loadFamilyReports(childId: string, asPlayer: boolean, signal: AbortSignal): Promise<FamilyReport[]> {
  const squads = await supabase.from('squad_players').select('id').eq('linked_player_id', childId).abortSignal(signal)
  if (squads.error) throw squads.error
  const ids = (squads.data ?? []).map(row => row.id)
  if (!ids.length) return []
  const [{ data, error }, locked] = await Promise.all([asPlayer
    ? supabase.from('report_for_player').select('evaluation_id, sent_at, report, note').in('squad_player_id', ids).abortSignal(signal)
    : supabase.from('report_for_family').select('evaluation_id, sent_at, report, note').in('squad_player_id', ids).abortSignal(signal),
  asPlayer ? lockedReports(signal) : new Set<string>()])
  if (error) throw error
  const sent = latestFirst(data as unknown as SentReport[])
  // A failed read of the name leaves "your coach", never hides a report.
  const names = await sentByNames(sent, ids, signal).catch(() => new Map<string, string>())
  return sent.map(r => ({ ...r, coachName: names.get(sentBy(r.evaluation_id, r.report.squad_player_id)) ?? null, locked: locked.has(r.evaluation_id) }))
}

/** TRAK-530: the bell's title for a sent report, as for an assessment (TRAK-202). */
export function reportAlertTitle(coachName: string | null | undefined): string {
  const name = coachName?.trim()
  return name && name !== 'Coach' ? i18n.t('family:reportFrom', { name }) : i18n.t('family:reportFromYourCoach')
}

/** TRAK-530: the latest sent report as a bell alert, read once the report has shown on this device. */
export function reportAlert(report: FamilyReport, readerId: string, childId: string, as: 'player' | 'parent') {
  return {
    id: `report-${report.evaluation_id}`, title: reportAlertTitle(report.coachName), date: report.sent_at,
    month: reportMonth(report.report.report_day), path: `/${as}/report/${encodeURIComponent(report.evaluation_id)}`,
    read: wasOpened(readerId, childId, 'report', report.evaluation_id, report.sent_at),
  }
}

/** A sent report showing (its page, or TRAK-700's pop-up): it's opened on this device for "New", marked no earlier than
 *  its sending so a phone whose clock runs slow still clears it, and the open counts for the pilot (J7, TRAK-530), by
 *  the report day's assessment. */
export function useReportShown(one: SentReport | undefined, readerId: string, childId: string, as: 'player' | 'parent') {
  useEffect(() => {
    if (one) markOpened(readerId, childId, 'report', one.evaluation_id, Math.max(Date.now(), Date.parse(one.sent_at)))
  }, [one, readerId, childId])
  const shownId = one?.evaluation_id
  useEffect(() => {
    if (!one) return
    void trackEvent(as === 'player' ? 'feedback_opened' : 'assessment_viewed', {
      assessment_id: one.report.assessments.find(a => a.day === one.report.report_day)?.id ?? null, evaluation_id: one.evaluation_id })
  }, [shownId]) // eslint-disable-line react-hooks/exhaustive-deps
}

const opened = (rows: FamilyReport[]) => rows.filter(r => !r.locked)
const waiting = (rows: FamilyReport[]) => rows.filter(r => r.locked)
const familyReports = (childId: string | undefined, asPlayer: boolean, select: (rows: FamilyReport[]) => FamilyReport[]) => ({
  queryKey: familyReportsKey(childId ?? '', asPlayer),
  queryFn: ({ signal }: { signal: AbortSignal }) => loadFamilyReports(childId!, asPlayer, signal),
  enabled: !!childId,
  select,
})

/** Home's Latest report and the report's page share one read. TRAK-820: a report waiting for the self-reflection is
 *  left out everywhere (the level, My card, the bell), and only Home and Reports show it, locked (useLockedReports). */
export const useFamilyReports = (childId: string | undefined, asPlayer: boolean) => useQuery(familyReports(childId, asPlayer, opened))

/** TRAK-820: the player's reports waiting for their self-reflection, the latest report day first. */
export const useLockedReports = (childId: string | undefined) => useQuery(familyReports(childId, true, waiting))

export const sentReportsKey = (coachId: string | undefined, playerId: string) => ['coach', coachId, 'sent-reports', playerId] as const

/** The player's sent reports, the latest report day first. */
export async function loadSentReports(playerId: string): Promise<SentReport[]> {
  const { data, error } = await supabase.from('report_for_player').select('evaluation_id, sent_at, report, note').eq('squad_player_id', playerId)
  if (error) throw error
  return latestFirst(data as unknown as SentReport[])
}

/** The report a squad's plan is working towards: the date that's due, or else the next one (the season's last once
 *  none is left), and the last report actually sent before it (`sentDays`, the published evaluations' dates), as
 *  send_reports counts. Not the rhythm's date before it: a rhythm changed mid-season no longer matches the days sent
 *  (TRAK-545). None sent, and the report runs from the season's first day. Null without a date. */
export function reportDayOf(plan: { starts_on: string | null; ends_on: string | null; eval_every?: string | null },
  due: EvaluationDue, sentDays: readonly string[]): { reportDay: string; lastReportDay: string | null } | null {
  const dates = evaluationDates({ startsOn: plan.starts_on, endsOn: plan.ends_on, ...rhythmOf(plan) })
  const reportDay = due.dueOn ?? due.next ?? dates.at(-1) ?? null
  if (!reportDay) return null
  return { reportDay, lastReportDay: [...sentDays].filter(d => d < reportDay).sort().at(-1) ?? null }
}

/** TRAK-531: Preview on report day, the report as Send will store it: the ratings on screen as the report day's
 *  assessment, and each objective's answer on screen as its answer now. TRAK-826: `homework`, the homework Send will
 *  give. */
export function withEntry(report: PlayerReport, ratings: ReportRatings, progress: Partial<Record<string, Progress>>,
  add: string[] = [], choice?: string | null, homework?: PlayerReport['homework']): PlayerReport {
  return {
    ...report,
    ...(homework && { homework }),
    assessments: [...report.assessments, { id: 'preview', day: report.report_day, ...ratings }],
    objectives: report.objectives.map(o => ({ ...o, now: progress[o.id] ?? o.now })),
    // TRAK-823: the next period's objectives as Send will leave them: Met ones off, the added ones on (the player's
    // own choice marked, as publish marks it).
    ...(report.next_objectives && { next_objectives: [
      ...report.next_objectives.filter(o => progress[o.id] !== 'met'),
      ...add.map((title, i) => ({ id: `add-${i}`, title, source: title.toLowerCase() === choice?.toLowerCase() ? 'player' : 'own' })),
    ] }),
  }
}

/** The overall of the areas it holds, as coach_rating; null in stages, which have no band. */
export const overallOf = (r: ReportRatings): number | null => overallOfRow(r)
export const inStages = (r: ReportRatings | null | undefined) => r?.scale === 'stages'
export const bandOfScore = (score: number): BandConfig => bandConfig(scoreToBand(score))

/** His six ratings on `day`: the latest assessment on or before it, from before the season if none since. */
export function ratingsOn(report: PlayerReport, day: string): ReportAssessment | null {
  const all = [...(report.before_season ? [report.before_season] : []), ...report.assessments]
  return all.filter(a => a.day <= day).at(-1) ?? null
}

/** TRAK-529: the areas whose band went up since the last report, in the radar's order. None at the first report.
 *  TRAK-814: only the areas both hold, on one scale; in stages, a stage up. */
export const movedUp = (now: ReportRatings, before: ReportRatings | null): AttributeKey[] => moved(now, before, 1)
function moved(now: ReportRatings, before: ReportRatings | null, way: 1 | -1): AttributeKey[] {
  if (!before || inStages(now) !== inStages(before)) return []
  const level = (value: number) => (inStages(now) ? value : bandOfScore(value).minScore)
  return areasOf(now).filter(key => {
    const a = now[key], b = before[key]
    return typeof a === 'number' && typeof b === 'number' && Math.sign(level(a) - level(b)) === way
  })
}

const onTrack = (status: Progress | null) => status === 'on_track' || status === 'met'

const bandOrNull = (r: ReportRatings | null) => { const overall = r ? overallOf(r) : null; return overall == null ? null : bandOfScore(overall) }

/** The four tiles and the two sets of bands. */
export function reportSummary(report: PlayerReport) {
  const now = ratingsOn(report, report.report_day)
  const before = report.last_report_day ? ratingsOn(report, report.last_report_day) : null
  const played = report.matches.filter(m => m.played)
  return {
    now, before,
    overall: bandOrNull(now),
    overallBefore: bandOrNull(before),
    jobs: { done: played.filter(m => m.did_job === 'yes').length, played: played.length },
    objectives: { onTrack: report.objectives.filter(o => onTrack(o.now)).length, total: report.objectives.length },
    trainings: report.trainings,
  }
}

/** TRAK-698: the overall band against the report before ("Up from Steady in October"): its way, that report's band and
 *  month. Null at the first report. */
export function bandChange(report: PlayerReport): { way: 'up' | 'down' | 'same'; before: BandConfig; month: string } | null {
  const { overall, overallBefore } = reportSummary(report)
  if (!overall || !overallBefore || !report.last_report_day) return null
  const way = overall.minScore > overallBefore.minScore ? 'up' : overall.minScore < overallBefore.minScore ? 'down' : 'same'
  return { way, before: overallBefore, month: reportMonth(report.last_report_day) }
}

/** TRAK-1085: a report's story, opening on `chapter` (Overview when the report has no such chapter). */
export const storyPath = (id: string, chapter?: ChapterKey) =>
  `/player/development/reports/${encodeURIComponent(id)}${chapter ? `?chapter=${chapter}` : ''}`
/** TRAK-764: a report's Full report, the coach's report as sent, the player's copy. TRAK-1085: `from`, the story's
 *  chapter it was opened on, which its Back returns to. */
export const fullReportPath = (id: string, from?: ChapterKey) =>
  `/player/development/reports/${encodeURIComponent(id)}/full${from ? `?chapter=${from}` : ''}`

/** The month a report is named for (the report day's), and a day as the report shows it ("29 Nov"). */
export const reportMonth = (day: string) => format(parseISO(day), 'LLLL', { locale: dateLocale() })
export const reportDate = (day: string) => format(parseISO(day), 'd MMM', { locale: dateLocale() })
/** TRAK-817 (IDP 7/27): "Report period 9 Nov to 20 Dec". A period runs from the day after the last report day, or the
 *  season's first day, to this report day, as coach_player_report() counts it. */
export const reportPeriod = (from: string, to: string) => i18n.t('common:reportPeriod', { from: reportDate(from), to: reportDate(to) })
/** TRAK-1111: a report kicker's dates, as the mockup writes them: "26 Oct – 6 Dec 2026" (the start's year too when it
 *  differs). Overview's period, Up next's next period (TRAK-1116). */
export function periodDates(from: string, to: string) {
  const year = (day: string) => format(parseISO(day), 'yyyy', { locale: dateLocale() })
  return `${reportDate(from)}${year(from) === year(to) ? '' : ` ${year(from)}`} – ${reportDate(to)} ${year(to)}`
}
export const periodFrom = (lastReportDay: string | null, seasonStart: string) =>
  lastReportDay ? format(addDays(parseISO(lastReportDay), 1), 'yyyy-MM-dd') : seasonStart

/* TRAK-732 (Player look 9/15, index TRAK-723): Reports in the look. */

/** The latest report with ratings (they come newest first): its band, and the line against the report before ("Up from
 *  Steady in October"), or null at the first report. */
export function levelOf(reports: Pick<FamilyReport, 'report'>[]) {
  const latest = reports.find(r => ratingsOn(r.report, r.report.report_day))
  // TRAK-814: stages have no band, so no level.
  const band = latest ? reportSummary(latest.report).overall : null
  if (!latest || !band) return null
  const change = bandChange(latest.report)
  const line = change ? i18n.t(`common:level${change.way === 'up' ? 'Up' : change.way === 'down' ? 'Down' : 'Same'}`, { band: bandWord(change.before.word), month: change.month }) : null
  return { band, way: change?.way ?? null, line }
}

/** A band's step out of five: Difficult one, Exceptional five, as the band bar's steps. */
export const bandStep = (band: BandConfig) => BANDS.length - BANDS.findIndex(b => b.word === band.word)

/** This season, one column per report with ratings, oldest first: its band, its step and its month ("Nov"). */
export function seasonColumns(reports: FamilyReport[]) {
  return reports.flatMap(r => {
    const now = ratingsOn(r.report, r.report.report_day)
    const overall = now ? overallOf(now) : null
    if (overall == null) return []
    const band = bandOfScore(overall)
    return [{ id: r.evaluation_id, band, step: bandStep(band), month: format(parseISO(r.report.report_day), 'LLL', { locale: dateLocale() }) }]
  }).reverse()
}

/** TRAK-733: the areas whose band went down since the last report, in the radar's order. None at the first report. */
export const movedDown = (now: ReportRatings, before: ReportRatings | null): AttributeKey[] => moved(now, before, -1)

/** TRAK-1078 (Player reports 5/12): one area's recorded change, for the story's Progress, in words only: its word now
 *  and, on the same scale, its word on the last report day. The first report, or an area the last report didn't rate,
 *  is a first result, never a fall; the other scale (stages or bands) is never compared. A stage adds what it means. */
export type ProgressChange = { way: 'first' | 'rescaled'; now: string; hint?: string }
  | { way: 'up' | 'same' | 'down'; now: string; was: string; since: string; hint?: string }

const rated = (a: ReportAssessment | null, key: AreaKey) => {
  const v = a?.[key]
  return typeof v === 'number' && Number.isFinite(v) && (!inStages(a) || isStage(v)) ? v : null
}

export function progressChange(report: PlayerReport, key: AreaKey): ProgressChange | null {
  const now = ratingsOn(report, report.report_day), v = rated(now, key)
  if (v == null) return null
  const stages = inStages(now)
  const word = (x: number) => (stages ? i18n.t(STAGES[x]!.word) : bandWord(bandOfScore(x).word))
  const hint = stages ? { hint: i18n.t(STAGES[v]!.hint) } : {}
  const since = report.last_report_day
  const was = since ? ratingsOn(report, since) : null
  if (was && inStages(was) !== stages) return { way: 'rescaled', now: word(v), ...hint }
  const b = rated(was, key)
  if (b == null || !since) return { way: 'first', now: word(v), ...hint }
  const level = (x: number) => (stages ? x : bandOfScore(x).minScore)
  const way = level(v) > level(b) ? 'up' : level(v) < level(b) ? 'down' : 'same'
  return { way, now: word(v), was: word(b), since, ...hint }
}

/** TRAK-1117, TRAK-1118: each skill this report rated, in the radar's order: its change (progressChange, its word now
 *  and before) and its band's (or U12 stage's) dot colour. The report's card and the Full report's Progress. */
export function skillBands(report: PlayerReport) {
  const now = ratingsOn(report, report.report_day)
  if (!now) return []
  const stages = inStages(now)
  return areasOf(now).flatMap(key => {
    const change = progressChange(report, key), v = now[key]
    if (!change || typeof v !== 'number') return []
    const band = (stages ? stageColours(v) : bandOfScore(v)).word as keyof typeof PINE_BANDS
    return [{ key, change, colour: PINE_BANDS[band].color }]
  })
}

/** TRAK-733 (Player look 10/15): a report's story on a phone: Your level, Your game, What you did, then From your coach
 *  when the coach wrote a message. */
export type StoryStep = 'level' | 'game' | 'did' | 'coach' | 'progress' | 'objectives' | 'homework' | 'next'
/** TRAK-823: with idp the story opens on progress, then the objectives, the coach's message, the homework (TRAK-827)
 *  and the next period's objectives, each only when the report has it. */
export const storySteps = (note: string, idp?: PlayerReport): StoryStep[] => {
  const coach = note.trim() ? ['coach' as const] : []
  if (!idp) return ['level', 'game', 'did', ...coach]
  return ['progress', ...(idp.objectives.length ? ['objectives' as const] : []), ...coach,
    ...(idp.homework?.length ? ['homework' as const] : []),
    ...(idp.next_period && idp.next_objectives?.length ? ['next' as const] : [])]
}
/** The step after a tap or an arrow key: on or back, within the story. */
export const stepAfter = (at: number, way: 1 | -1, count: number) => Math.min(count - 1, Math.max(0, at + way))
