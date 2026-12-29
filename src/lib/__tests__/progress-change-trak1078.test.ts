/**
 * TRAK-1078 (Player reports 5/12): the Progress chapter says what changed in one area, from the recorded words only.
 * A first result and an area the last report didn't rate are firsts, never a fall; the other scale is never compared;
 * a four-area report sets the areas it shares against a six-area one (TRAK-814). Synthetic report.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { progressChange, type PlayerReport, type ReportAssessment } from '@/lib/player-report'
import { showLanguage } from '@/lib/i18n'

const four = (day: string, v: Partial<ReportAssessment>): ReportAssessment => ({
  id: `a-${day}`, day, scale: 'bands', work_rate: null, coachability: null, technical: 5, tactical: 5, physical: 5, attitude: 5, ...v,
})
const report = (assessments: ReportAssessment[], last: string | null): PlayerReport => ({
  squad_player_id: 'sq-1078', player_name: 'Max Lee', squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-11-05',
  report_day: '2026-12-02', last_report_day: last, assessments, before_season: null, matches: [], objectives: [],
  trainings: { attended: 0, total: 0 },
})
afterEach(async () => { await showLanguage('en', { remember: false }) })

describe('TRAK-1078: what changed in one area', () => {
  it('a first report is a first result', () => {
    expect(progressChange(report([four('2026-11-20', { tactical: 7 })], null), 'tactical')).toEqual({ way: 'first', now: 'Good' })
  })

  it('an area the last report did not rate is a first result, not a fall', () => {
    const r = report([four('2026-10-30', { tactical: null }), four('2026-11-20', { tactical: 7 })], '2026-11-04')
    expect(progressChange(r, 'tactical')).toEqual({ way: 'first', now: 'Good' })
  })

  it('a band up, the same band and a band down, each against the last report day', () => {
    const r = report([four('2026-10-30', { tactical: 5, technical: 5, physical: 7 }), four('2026-11-20', { tactical: 7, technical: 6, physical: 3 })], '2026-11-04')
    expect(progressChange(r, 'tactical')).toEqual({ way: 'up', now: 'Good', was: 'Steady', since: '2026-11-04' })
    expect(progressChange(r, 'technical')).toEqual({ way: 'same', now: 'Steady', was: 'Steady', since: '2026-11-04' })
    expect(progressChange(r, 'physical')).toEqual({ way: 'down', now: 'Developing', was: 'Good', since: '2026-11-04' })
  })

  it('stages compare by stage, with what the stage means, and no band', () => {
    const r = report([four('2026-10-30', { scale: 'stages', tactical: 1 }), four('2026-11-20', { scale: 'stages', tactical: 2 })], '2026-11-04')
    expect(progressChange(r, 'tactical')).toEqual({ way: 'up', now: 'Consistent', was: 'Emerging', since: '2026-11-04', hint: 'In most games' })
  })

  it('the other scale is never compared', () => {
    const r = report([four('2026-10-30', { scale: 'stages', tactical: 2 }), four('2026-11-20', { tactical: 3 })], '2026-11-04')
    expect(progressChange(r, 'tactical')).toEqual({ way: 'rescaled', now: 'Developing' })
  })

  it('a four-area report sets an area it shares against a six-area one', () => {
    const six = { ...four('2026-10-30', { technical: 5 }), work_rate: 6, coachability: 6, scale: undefined }
    const r = report([six, four('2026-11-20', { technical: 7 })], '2026-11-04')
    expect(progressChange(r, 'technical')).toEqual({ way: 'up', now: 'Good', was: 'Steady', since: '2026-11-04' })
  })

  it('an area with no rating now has nothing to say', () => {
    expect(progressChange(report([four('2026-11-20', {})], null), 'work_rate')).toBeNull()
  })

  it('in Greek, the words are the translated bands', async () => {
    await showLanguage('el', { remember: false })
    const r = report([four('2026-10-30', { tactical: 5 }), four('2026-11-20', { tactical: 7 })], '2026-11-04')
    expect(progressChange(r, 'tactical')).toEqual({ way: 'up', now: 'Καλός', was: 'Σταθερός', since: '2026-11-04' })
  })
})
