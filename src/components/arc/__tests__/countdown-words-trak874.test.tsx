import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Countdown } from '../countdown/countdown'

// TRAK-874 (9l, 17 Dec): the large countdown on the match and training photo cards names its units in the page's
// language. English stays as it was.
const DAY = 86_400_000

describe('TRAK-874: the countdown speaks the page language', () => {
  afterEach(cleanup)

  it('English by default: Days, Hours, Minutes, Seconds', () => {
    render(<Countdown target={Date.now() + 2 * DAY} label="Kick-off in" />)
    for (const word of ['Days', 'Hours', 'Minutes', 'Seconds']) expect(screen.getByText(word)).toBeInTheDocument()
  })

  it('Greek: Ημέρες, Ώρες, Λεπτά, Δευτερόλεπτα', () => {
    render(<Countdown target={Date.now() + 2 * DAY} label="Σέντρα σε" locale="el" />)
    for (const word of ['Ημέρες', 'Ώρες', 'Λεπτά', 'Δευτερόλεπτα']) expect(screen.getByText(word)).toBeInTheDocument()
    expect(screen.queryByText('Days')).toBeNull()
  })
})
