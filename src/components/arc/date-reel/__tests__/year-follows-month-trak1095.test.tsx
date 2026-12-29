import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DateReel } from '../date-reel'

/**
 * TRAK-1095: on 29 December, turning the month to January is next January, not one eleven months ago that springs back
 * to today. Turning it back brings this year back, unless the year was turned by hand. (Off screen, every turn lands at once.)
 */

afterEach(cleanup)

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d)
function reel(min: Date, start: Date, max?: Date) {
  const onChange = vi.fn()
  render(<DateReel mode="date" intro={false} locale="en-GB" today={min} minDate={min} maxDate={max} defaultValue={start} onChange={onChange} presets={false} />)
  const turn = (name: string, steps: number) => {
    for (let i = 0; i < Math.abs(steps); i++) fireEvent.keyDown(screen.getByRole('spinbutton', { name }), { key: steps > 0 ? 'ArrowDown' : 'ArrowUp' })
  }
  const shown = () => ['Day of month', 'Month', 'Year'].map(name => screen.getByRole('spinbutton', { name }).getAttribute('aria-valuetext')).join(' ')
  return { turn, shown, onChange }
}

describe('TRAK-1095: the year follows the month', () => {
  it('January, turned to in December, is next January', () => {
    const { turn, shown, onChange } = reel(at(2026, 12, 29), at(2026, 12, 30))
    turn('Month', 1)
    expect(shown()).toBe('30 January 2027')
    expect(onChange).toHaveBeenLastCalledWith(at(2027, 1, 30))
    turn('Day of month', -25)
    expect(shown()).toBe('5 January 2027')
  })

  it('back in December it is this December again', () => {
    const { turn, shown } = reel(at(2026, 12, 29), at(2026, 12, 30))
    turn('Month', 1)
    turn('Month', -1)
    expect(shown()).toBe('30 December 2026')
  })

  it('a year turned by hand stays', () => {
    const { turn, shown } = reel(at(2026, 12, 29), at(2026, 12, 30))
    turn('Year', 1)
    turn('Month', 1)
    turn('Month', -1)
    expect(shown()).toBe('30 December 2027')
  })

  it('a day over in this month still springs back to today', () => {
    const { turn, shown } = reel(at(2026, 12, 29), at(2026, 12, 30))
    turn('Day of month', -5)
    expect(shown()).toBe('29 December 2026')
  })

  it('a month still to come stays in this year', () => {
    const { turn, shown } = reel(at(2026, 10, 10), at(2026, 10, 11))
    turn('Month', 2)
    expect(shown()).toBe('11 December 2026')
  })

  it('never goes past the last day allowed', () => {
    const { turn, shown } = reel(at(2026, 10, 10), at(2026, 10, 11), at(2026, 12, 31))
    turn('Month', -1)
    expect(shown()).toBe('10 October 2026')
  })
})
