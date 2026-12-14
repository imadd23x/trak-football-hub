/**
 * TRAK-814 and TRAK-815 (IDP 4/27, 5/27): every screen shows the areas an assessment holds. Six for one saved before
 * the idp switch, the four rating bands for one after, and the four in three stages for U12 and under, where there is
 * no overall band. The overall is the average of the areas it holds, as the stored coach_rating.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CoachAssessmentCard, type CoachAssessment } from '@/components/coach/CoachAssessmentCard'
import { BandBars } from '@/components/player/LatestEvaluation'
import { ParentAssessmentBands } from '@/components/parent/ParentFamily'
import type { ParentAssessment } from '@/lib/parent-assessments'
import { areasOf, overallOfRow } from '@/lib/rating-areas'
import { levelOf, movedDown, movedUp, overallOf, reportSummary, seasonColumns, type FamilyReport, type PlayerReport, type ReportAssessment } from '@/lib/player-report'
import { attributeHeatmap, weekStarts } from '@/lib/squad/attributes'
import type { AssessmentRow } from '@/lib/squad/snapshot'

const six = { work_rate: 8, tactical: 7, attitude: 8, technical: 7, physical: 7, coachability: 8 }
const four = { work_rate: null, coachability: null, technical: 8, tactical: 5, physical: 5, attitude: 6, scale: 'bands' as const }
const stages = { work_rate: null, coachability: null, technical: 2, tactical: 1, physical: 1, attitude: 0, scale: 'stages' as const }

describe('TRAK-814 the areas a row holds, and its overall', () => {
  it('six, four or four in stages', () => {
    expect(areasOf(six)).toEqual(['work_rate', 'technical', 'physical', 'coachability', 'attitude', 'tactical'])
    expect(areasOf(four)).toEqual(['technical', 'tactical', 'physical', 'attitude'])
    expect(areasOf(stages)).toEqual(['technical', 'tactical', 'physical', 'attitude'])
  })

  it('the overall averages the areas it holds, as coach_rating; stages have none', () => {
    expect(overallOfRow(six)).toBe(7.5)
    expect(overallOfRow(four)).toBe(6)
    expect(overallOfRow(stages)).toBeNull()
  })
})

const at = (day: string, r: object): ReportAssessment => ({ id: day, day, ...r }) as ReportAssessment
const report = (assessments: ReportAssessment[], last: string | null = null): PlayerReport => ({
  squad_player_id: 'p', player_name: 'Bukayo Saka', squad: 'U12', season_starts_on: '2026-09-01', period_from: '2026-11-01',
  report_day: '2026-12-13', last_report_day: last, assessments, before_season: null, matches: [], objectives: [],
  trainings: { attended: 0, total: 0 },
})
const sent = (r: PlayerReport): FamilyReport => ({ evaluation_id: r.report_day, sent_at: `${r.report_day}T10:00:00Z`, report: r, note: '', coachName: null })

describe('TRAK-814 a report in four areas or stages', () => {
  it('four: the overall band is the four’s; what moved compares only the four', () => {
    const r = report([at('2026-10-30', six), at('2026-12-10', four)], '2026-10-31')
    const s = reportSummary(r)
    expect(overallOf(s.now!)).toBe(6)
    expect(s.overall?.word).toBe('Steady')
    // Technical 7 → 8 is Good → Good; tactical 7 → 5 is Good → Steady; attitude 8 → 6 is Good → Steady.
    expect(movedUp(s.now!, s.before)).toEqual([])
    expect(movedDown(s.now!, s.before)).toEqual(['tactical', 'physical', 'attitude'])
  })

  it('stages: no overall band, no level, no column; a stage up is moved up', () => {
    const r = report([at('2026-10-30', { ...stages, technical: 1 }), at('2026-12-10', stages)], '2026-10-31')
    const s = reportSummary(r)
    expect(s.overall).toBeNull()
    expect(movedUp(s.now!, s.before)).toEqual(['technical'])
    expect(levelOf([sent(r)])).toBeNull()
    expect(seasonColumns([sent(r)])).toEqual([])
  })

  it('stages against bands moves nothing', () => {
    const r = report([at('2026-10-30', six), at('2026-12-10', stages)], '2026-10-31')
    const s = reportSummary(r)
    expect(movedUp(s.now!, s.before)).toEqual([])
    expect(movedDown(s.now!, s.before)).toEqual([])
  })
})

const card = (a: Partial<CoachAssessment>) => render(<MemoryRouter><CoachAssessmentCard assessment={{
  id: 'as-814', created_at: '2026-12-10T10:00:00Z', published_at: '2026-12-10T10:00:00Z', ...six, ...a } as CoachAssessment} /></MemoryRouter>)

describe('TRAK-814 the coach’s assessment card', () => {
  it('six bars for an older assessment, with its band', () => {
    const { container } = card({})
    expect(container.textContent).toContain('Work Rate')
    expect(container.textContent).toContain('Coachability')
    expect(screen.getAllByText('Good').length).toBeGreaterThan(0)
  })

  it('four bars for a four-area one, and the band of the four', () => {
    const { container } = card(four)
    expect(container.textContent).not.toContain('Work Rate')
    expect(container.textContent).not.toContain('Coachability')
    // The overall, 6.0, is Steady, the pill's word.
    expect(screen.getAllByText('Steady').length).toBeGreaterThan(0)
  })

  it('stages: three steps each with its word, and no band', () => {
    card(stages)
    expect(screen.getByRole('img', { name: 'Technical: Consistent' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Attitude: Exploring' })).toBeInTheDocument()
    expect(screen.queryByText('Not assessed')).toBeNull()
    for (const band of ['Exceptional', 'Good', 'Steady', 'Developing', 'Difficult']) expect(screen.queryByText(band)).toBeNull()
  })
})

describe('TRAK-815 the player’s and the parent’s bars', () => {
  it('the player’s bars: four as the coach rates them; stages as three steps', () => {
    const { container, unmount } = render(<BandBars assessment={four} />)
    expect([...container.querySelectorAll('span.text-ink-3')].map(el => el.textContent)).toEqual(['Technical', 'Tactical', 'Physical', 'Attitude'])
    unmount()
    render(<BandBars assessment={stages} />)
    expect(screen.getByRole('img', { name: 'Tactical: Emerging' })).toBeInTheDocument()
  })

  it('the parent’s bands: stages as three steps, nothing "Not assessed"', () => {
    render(<ParentAssessmentBands assessment={{ id: 'a', created_at: '2026-12-10', coach_rating: null, coach_user_id: null, ...stages } as ParentAssessment} />)
    expect(screen.getByRole('img', { name: 'Physical: Emerging' })).toBeInTheDocument()
    expect(screen.queryByText('Not assessed')).toBeNull()
  })
})

const WEEKS = weekStarts('2026-12-14')
const row = (id: string, date: string, r: object): AssessmentRow => ({ squad_player_id: id, coach_rating: null, created_at: `${date}T10:00:00Z`, ...r }) as AssessmentRow

describe('TRAK-814 Squad’s attributes map', () => {
  it('a squad on four shows four rows', () => {
    const rows = attributeHeatmap([row('a', '2026-12-08', four), row('b', '2026-12-09', four)], WEEKS, d => d.slice(0, 10))
    expect(rows.map(r => r.key).sort()).toEqual(['attitude', 'physical', 'tactical', 'technical'])
    expect(rows.every(r => !r.stages)).toBe(true)
  })

  it('a squad on stages maps its stages, 0 to 2, and leaves older band rows off', () => {
    const rows = attributeHeatmap([row('a', '2026-11-20', six), row('a', '2026-12-08', stages), row('b', '2026-12-09', { ...stages, technical: 0 })],
      WEEKS, d => d.slice(0, 10))
    const technical = rows.find(r => r.key === 'technical')!
    expect(technical.stages).toBe(true)
    // 8 and 9 Dec are in the week of 7 Dec: Consistent (2) and Exploring (0).
    expect(technical.weeks.at(-2)).toBe(1)
    expect(technical.range).toEqual({ min: 0, max: 2, wide: true })
    expect(rows.find(r => r.key === 'work_rate')).toBeUndefined()
  })
})
