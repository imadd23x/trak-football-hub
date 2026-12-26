/**
 * TRAK-563 (phone review, 23 Nov): on a phone, TRAK-498's round back button read as brackets around an arrow, not as a
 * button. The circle goes: the way back is a plain arrow, and it still goes back to the same place.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CoachTrail } from '../CoachTrail'

afterEach(cleanup)

describe('TRAK-563: the phone back arrow', () => {
  it('is a plain arrow: no border draws a circle round it, and it still goes up to Squad', () => {
    render(<MemoryRouter initialEntries={['/coach/squad/player/p-1']}><CoachTrail current="Paolo Maldini" /></MemoryRouter>)
    // TRAK-982: the arrow is part of one link with the name of the page it goes back to.
    const back = screen.getByRole('link', { name: 'Squad' })
    expect(back).toHaveAttribute('href', '/coach/squad')
    expect(back.className.split(/\s+/)).not.toContain('border')
    expect(back.style.borderColor).toBe('')
  })
})
