/**
 * TRAK-1111 (Report look 4/11, index TRAK-1107): the story's Overview as the report mockup's cover. On the slide: the
 * kicker mark and the period ("26 Oct – 6 Dec 2026"), "Your game, Alex." in kit capitals with the name on its own line
 * in lime over the scribble, the opening line, the jersey poster, then Start my story. The opening line is a set phrase
 * from the ratings: the areas that moved up, the welcome on a first report, "You held your level" when nothing moved.
 * The jersey keeps the surname and the roster number, or a bare back with none. Sizes at 320 px are the harness's to
 * check (jsdom has no layout). Synthetic names.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Overview, takeaway } from '@/components/player/story/Overview'
import type { FamilyReport, ReportAssessment } from '@/lib/player-report'

let shirt: number | null = 8
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'player-1111' } }) }))
vi.mock('@/lib/player-shirt', () => ({ usePlayerShirt: () => ({ data: { shirt } }) }))

const rated = (day: string, v: number, physical = v): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: null, coachability: null, tactical: v, attitude: v, technical: v, physical })
/** October's report, then December's: three areas a band up, the overall band the same. `held`: nothing moved. */
const one = ({ first = false, held = false } = {}): FamilyReport => ({
  evaluation_id: 'ev-1111', sent_at: '2026-12-06T18:00:00Z', note: '', coachName: null,
  report: {
    squad_player_id: 'sq-1111', player_name: 'Alex Costa', squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-10-26',
    report_day: '2026-12-06', last_report_day: first ? null : '2026-10-25', before_season: null,
    assessments: [...(first ? [] : [rated('2026-10-25', held ? 7 : 5, held ? 4 : 5)]), rated('2026-12-06', 7, 4)],
    matches: [], objectives: [], trainings: { attended: 0, total: 0 },
  },
} as unknown as FamilyReport)

afterEach(() => { cleanup(); shirt = 8 })

describe('TRAK-1111: the report cover', () => {
  it('the period, the headline with the name in lime over the scribble, the opening line, the jersey, then Start my story', () => {
    const { container } = render(<Overview one={one()} actions={<button type="button">Start my story</button>} />)
    const cover = container.querySelector('[data-story="overview"]')!
    expect(cover).toHaveTextContent('26 Oct – 6 Dec 2026')
    const title = screen.getByRole('heading', { name: 'Your game, Alex.' })
    expect(title).toHaveClass('kit-cover')
    const name = title.querySelector('.text-report-lime')!
    expect(name).toHaveTextContent('Alex.')
    expect(name.querySelector('[data-scribble]')).not.toBeNull()
    const line = screen.getByText('You moved up in Tactical, Attitude, Technical.')
    const poster = cover.querySelector('[data-poster="jersey"]')!
    const start = screen.getByRole('button', { name: 'Start my story' })
    // In the cover, in the mockup's order.
    expect(cover).toContainElement(start)
    expect(line.compareDocumentPosition(poster) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(poster.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(poster.querySelector('[data-surname]')).toHaveTextContent('COSTA')
    expect(poster).toHaveTextContent('8')
  })

  it('a first report opens on the welcome; a report where nothing moved says so to the player, not the family', () => {
    render(<Overview one={one({ first: true })} />)
    expect(screen.getByText('Here’s how this period went.')).toBeInTheDocument()
    cleanup()
    render(<Overview one={one({ held: true })} />)
    expect(screen.getByText('You held your level this period.')).toBeInTheDocument()
    // The coach's and the family's copies keep their band line (TRAK-1084).
    expect(takeaway(one({ held: true }), 'Alex')).toBe('Same as in October')
  })

  it('no roster number: a bare back, the surname still on it', () => {
    shirt = null
    const { container } = render(<Overview one={one()} />)
    const poster = container.querySelector('[data-poster="jersey"]')!
    expect(poster.querySelector('[data-surname]')).toHaveTextContent('COSTA')
    expect(poster.textContent).not.toMatch(/\d/)
  })

  it('the Full report: the same cover on its own pine card, with no next step', () => {
    const { container } = render(<Overview one={one()} card />)
    const cover = container.querySelector('[data-story="overview"]')!
    expect(cover).toHaveClass('bg-report-pine')
    expect(screen.getByRole('heading', { name: 'Your game, Alex.' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
