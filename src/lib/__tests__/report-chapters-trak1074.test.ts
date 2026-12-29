import { afterEach, describe, expect, it } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { reportChapters, type ReportChapter } from '@/lib/report-chapters'
import type { FamilyReport, PlayerReport, ReportMatch } from '@/lib/player-report'

/* TRAK-1074 (Player reports 1/12): a sent report as the chapters its reader can open. Synthetic records only. */

const on = { on: true, known: true }
const six = (v: number) => ({ work_rate: v, tactical: v, attitude: v, technical: v, physical: v, coachability: v })
const four = (v: number, scale: 'bands' | 'stages' = 'bands') =>
  ({ work_rate: null, coachability: null, tactical: v, attitude: v, technical: v, physical: v, scale })
const match = (id: string, played: boolean, did_job: ReportMatch['did_job']): ReportMatch => ({
  event_id: id, day: '2026-11-08', opponent: 'Synthetic FC', home_away: 'home', our_score: 2, their_score: 1,
  job: 'Win the ball back', played, did_job: played ? did_job : null, against_expectation: played ? 'met' : null,
})
const report: PlayerReport = {
  squad_player_id: 's', player_name: 'Alex Costa', squad: 'U16', season_starts_on: '2026-09-01',
  period_from: '2026-10-26', report_day: '2026-12-06', last_report_day: '2026-10-25',
  assessments: [{ id: 'oct', day: '2026-10-20', ...four(5) }, { id: 'dec', day: '2026-12-01', ...four(7) }],
  before_season: null,
  matches: [match('m1', true, 'yes'), match('m2', true, 'partly'), match('m3', false, null)],
  objectives: [{ id: 'o1', title: 'Scan before receiving', at_last_report: 'not_yet', now: 'on_track' },
    { id: 'o2', title: 'Call for the ball', at_last_report: null, now: 'not_yet' }],
  trainings: { attended: 0, total: 4 },
  scale: 'bands', next_period: { from: '2026-12-07', to: '2027-01-17' },
  next_objectives: [{ id: 'o2', title: 'Call for the ball', source: 'own' }],
  homework: [{ id: 'h1', area: 'technical', drill: 'wall-passes', per_week: 3, ends_on: '2027-01-17' }],
  last_homework: [{ area: 'technical', drill: 'wall-passes', per_week: 2, done: 5, total: 12 }],
}
const sent = (r: Partial<PlayerReport> = {}, more: Partial<FamilyReport> = {}): FamilyReport => ({
  evaluation_id: 'e1', sent_at: '2026-12-06T18:00:00Z', note: 'Brave passing all month.', coachName: 'Maya Reed',
  report: { ...report, ...r }, ...more,
})
const keys = (chapters: ReportChapter[]) => chapters.map(c => c.key)
const chapter = <K extends ReportChapter['key']>(chapters: ReportChapter[], key: K) =>
  chapters.find((c): c is Extract<ReportChapter, { key: K }> => c.key === key)

afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-1074 the chapters', () => {
  it('runs Overview, Progress, Matchdays, Training, Coach’s note, Up next, with labels', () => {
    const chapters = reportChapters(sent(), on)
    expect(keys(chapters)).toEqual(['overview', 'progress', 'matchdays', 'training', 'coach', 'next'])
    expect(chapters.map(c => c.label)).toEqual(['Overview', 'Progress', 'Matchdays', 'Training', 'Coach’s note', 'Up next'])
  })

  it('has none while the report waits for the self-reflection or the idp switch has not answered', () => {
    expect(reportChapters(sent({}, { locked: true }), on)).toEqual([])
    expect(reportChapters(sent(), { on: false, known: false })).toEqual([])
  })

  it('keeps a start and a finish when nothing optional is there (sparse legacy report, blank note)', () => {
    const legacy = sent({ assessments: [], matches: [], objectives: [], trainings: { attended: 0, total: 0 },
      scale: undefined, next_period: undefined, next_objectives: undefined, homework: undefined, last_homework: undefined }, { note: '  \n ' })
    const chapters = reportChapters(legacy, on)
    expect(keys(chapters)).toEqual(['overview', 'next'])
    expect(chapter(chapters, 'overview')?.final).toBeNull()
    expect(chapter(chapters, 'next')).toMatchObject({ period: null, objectives: null, homework: null })
  })
})

describe('TRAK-1074 periods', () => {
  it('marks the first period, with no comparison yet', () => {
    const chapters = reportChapters(sent({ last_report_day: null, period_from: '2026-09-01', assessments: [{ id: 'd', day: '2026-12-01', ...four(7) }] }), on)
    expect(chapter(chapters, 'overview')).toMatchObject({ first: true, final: false, from: '2026-09-01', to: '2026-12-06' })
    expect(chapter(chapters, 'progress')).toMatchObject({ areas: 4, up: null, down: null })
  })

  it('marks the final period, with nothing carried into a next one', () => {
    const chapters = reportChapters(sent({ next_period: null }), on)
    expect(chapter(chapters, 'overview')?.final).toBe(true)
    expect(chapter(chapters, 'next')).toMatchObject({ period: null, objectives: null, homework: 1 })
  })
})

describe('TRAK-1074 progress keeps each scale', () => {
  it('counts what moved since the last report, four areas or a historic six', () => {
    expect(chapter(reportChapters(sent(), on), 'progress')).toMatchObject({ scale: 'bands', areas: 4, up: 4, down: 0 })
    const historic = sent({ scale: undefined, assessments: [{ id: 'a', day: '2026-10-01', ...six(7) }, { id: 'b', day: '2026-12-01', ...six(5) }] })
    expect(chapter(reportChapters(historic, on), 'progress')).toMatchObject({ scale: 'bands', areas: 6, up: 0, down: 6 })
  })

  it('compares stages with stages, never with bands', () => {
    const stages = sent({ assessments: [{ id: 'a', day: '2026-10-01', ...four(0, 'stages') }, { id: 'b', day: '2026-12-01', ...four(1, 'stages') }] })
    expect(chapter(reportChapters(stages, on), 'progress')).toMatchObject({ scale: 'stages', up: 4, down: 0 })
    const across = sent({ assessments: [{ id: 'a', day: '2026-10-01', ...four(5) }, { id: 'b', day: '2026-12-01', ...four(1, 'stages') }] })
    expect(chapter(reportChapters(across, on), 'progress')).toMatchObject({ scale: 'stages', up: null, down: null })
  })
})

describe('TRAK-1074 zero is not missing', () => {
  it('counts a fixture the player missed as one he did not play, and jobs only of the ones played', () => {
    expect(chapter(reportChapters(sent(), on), 'matchdays')).toEqual(expect.objectContaining({
      played: { done: 2, of: 3 }, jobs: { done: 1, of: 2 } }))
  })

  it('shows no trainings attended of four, and no Training chapter without trainings, practice or objectives', () => {
    expect(chapter(reportChapters(sent(), on), 'training')).toMatchObject({
      trainings: { done: 0, of: 4 }, practice: { done: 5, of: 12 }, objectives: { done: 1, of: 2 } })
    const none = sent({ trainings: { attended: 0, total: 0 }, objectives: [], last_homework: [] })
    expect(keys(reportChapters(none, on))).not.toContain('training')
  })

  it('keeps the homework done since last time apart from the homework given now', () => {
    const chapters = reportChapters(sent({ homework: [] }), on)
    expect(chapter(chapters, 'training')?.practice).toEqual({ done: 5, of: 12 })
    expect(chapter(chapters, 'next')?.homework).toBe(0)
  })
})

describe('TRAK-1074 only what the reader may see', () => {
  it('gives the parents’ copy no jobs and no homework counts, as it holds none', () => {
    const { homework: _h, last_homework: _l, ...rest } = report
    const parents: FamilyReport = { ...sent(), report: { ...rest, matches: report.matches.map(({ job: _j, did_job: _d, ...m }) => m as ReportMatch) } }
    const chapters = reportChapters(parents, on)
    expect(chapter(chapters, 'matchdays')).toMatchObject({ played: { done: 2, of: 3 }, jobs: null })
    expect(chapter(chapters, 'training')?.practice).toBeNull()
    expect(chapter(chapters, 'next')?.homework).toBeNull()
  })

  it('leaves the idp parts out when the switch is off', () => {
    const chapters = reportChapters(sent(), { on: false, known: true })
    expect(chapter(chapters, 'training')?.practice).toBeNull()
    expect(chapter(chapters, 'next')).toMatchObject({ objectives: null, homework: null, period: report.next_period })
  })
})

describe('TRAK-1074 read only', () => {
  it('changes neither the report nor a resend of it, and marks nothing opened', () => {
    localStorage.clear()
    const first = sent({}, { note: '' })
    const resend = { ...first, sent_at: '2026-12-08T09:00:00Z', note: 'Added after training: well done.' }
    const snapshot = structuredClone([first, resend])
    expect(keys(reportChapters(first, on))).not.toContain('coach')
    expect(keys(reportChapters(resend, on))).toContain('coach')
    expect([first, resend]).toEqual(snapshot)
    expect(localStorage.length).toBe(0)
  })

  it('names the chapters in Greek', async () => {
    await showLanguage('el')
    expect(reportChapters(sent(), on).map(c => c.label)).toEqual(['Επισκόπηση', 'Πρόοδος', 'Αγώνες', 'Προπόνηση', 'Σημείωμα του προπονητή', 'Επόμενα'])
  })
})
