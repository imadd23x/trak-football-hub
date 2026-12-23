import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { EmptyScene } from '../blocks/empty-states/empty-states'
import { FRAMES, KINDS, VIEW } from '../blocks/empty-states/empty-states-art'
import { HomeGreeting } from '@/components/coach/home/HomeGreeting'

// TRAK-994 (Imad, 23 Dec): Matches and Training show "nothing coming up" as Arc's Empty states block does, and Home's
// date line has no time.

describe('TRAK-994: the empty scenes', () => {
  afterEach(cleanup)

  it('the pitch and the cone are drawn from the same ten shapes, so one can morph into the other', () => {
    for (const scene of ['match', 'training'] as const) expect(FRAMES[scene].prims.map(p => p.kind)).toEqual(KINDS)
    // Each shape's spring vector has the same length in both scenes: a mismatch would tear the morph.
    FRAMES.match.prims.forEach((p, i) => expect(FRAMES.training.prims[i]!.geo).toHaveLength(p.geo.length))
    expect(VIEW).toEqual({ width: 320, height: 216 })
  })

  it('a title, the page’s button, and a drawing screen readers skip', () => {
    const { container } = render(<EmptyScene scene="match" title="No match coming up" action={<button type="button">Add a match</button>} />)
    expect(screen.getByRole('heading', { name: 'No match coming up' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add a match' })).toBeInTheDocument()
    const svg = container.querySelector('svg')!
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg.querySelectorAll('path')).toHaveLength(KINDS.length)
    // No helper line under the title (Imad, 11 Nov).
    expect(container.querySelector('p')).toBeNull()
  })

  it('Home names the day without the time', () => {
    render(<HomeGreeting name="Alex Ferguson" day={{ now: new Date(2026, 11, 23, 20, 33).getTime(), today: '2026-12-23' }} />)
    expect(screen.getByText('Wednesday 23 December')).toBeInTheDocument()
    expect(screen.queryByText(/20:33/)).toBeNull()
  })
})
