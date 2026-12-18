/**
 * TRAK-889 (B2): Squad › Players shows the squad's average in each rating band over each player's latest assessment
 * only, as band words with no number, the lowest band marked. Nobody assessed: empty bars. U12 and under: stages.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SquadAverage } from '@/components/coach/squad/SquadAverage'
import { squadAverage } from '@/lib/squad/attributes'
import type { AssessmentRow } from '@/lib/squad/snapshot'

const row = (id: string, at: string, t: number, ta: number, p: number, a: number, scale = 'bands'): AssessmentRow => ({
  squad_player_id: id, created_at: at, coach_rating: null, work_rate: null, coachability: null,
  technical: t, tactical: ta, physical: p, attitude: a, scale,
})

describe('TRAK-889 squad average', () => {
  it("uses each player's latest assessment only, and marks the lowest band", () => {
    const rows = [
      row('pedri', '2026-12-01T10:00:00Z', 2, 2, 2, 2), // older: ignored
      row('pedri', '2026-12-10T10:00:00Z', 8, 7, 6, 4),
      row('gavi', '2026-12-09T10:00:00Z', 6, 7, 8, 3),
    ]
    const average = squadAverage(rows)
    expect(average.assessed).toBe(2)
    expect(average.bands).toEqual([
      { key: 'technical', value: 7 }, { key: 'tactical', value: 7 }, { key: 'physical', value: 7 }, { key: 'attitude', value: 3.5 },
    ])
    expect(average.lowest).toBe('attitude')
  })

  it('shows words, never numbers, with Lowest on the lowest band', () => {
    render(<SquadAverage total={3} assessments={[row('pedri', '2026-12-10T10:00:00Z', 8, 7, 6, 4), row('gavi', '2026-12-09T10:00:00Z', 6, 7, 8, 3)]} />)
    expect(screen.getByRole('heading', { name: 'Squad average' })).toBeInTheDocument()
    expect(screen.getByText('2 of 3 players assessed')).toBeInTheDocument()
    expect(screen.getAllByText('Good')).toHaveLength(3)
    // 3.5 rounds to 4: Developing.
    expect(screen.getByText('Developing')).toBeInTheDocument()
    expect(screen.getByText('Lowest').closest('span.text-ink-3')?.textContent).toBe('AttitudeLowest')
    // The bars carry no number.
    expect(screen.getByRole('heading').parentElement!.nextElementSibling!.textContent).not.toMatch(/\d/)
  })

  it('nobody assessed: empty bars, no band word, no Lowest', () => {
    render(<SquadAverage total={15} assessments={[]} />)
    expect(screen.getByText('0 of 15 players assessed')).toBeInTheDocument()
    for (const word of ['Exceptional', 'Good', 'Steady', 'Developing', 'Difficult', 'Lowest']) expect(screen.queryByText(word)).toBeNull()
  })

  it("U12 and under: the squad's newest scale wins, shown as stages", () => {
    const rows = [
      row('lamine', '2026-11-01T10:00:00Z', 9, 9, 9, 9), // bands, before the squad moved to stages: left out
      row('lamine', '2026-12-10T10:00:00Z', 2, 1, 1, 0, 'stages'),
      row('cubarsi', '2026-12-11T10:00:00Z', 2, 1, 2, 0, 'stages'),
    ]
    expect(squadAverage(rows)).toMatchObject({ stages: true, assessed: 2, lowest: 'attitude' })
    render(<SquadAverage total={2} assessments={rows} />)
    expect(screen.getByRole('img', { name: 'Technical: Consistent' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Attitude, Lowest: Exploring' })).toBeInTheDocument()
  })
})
