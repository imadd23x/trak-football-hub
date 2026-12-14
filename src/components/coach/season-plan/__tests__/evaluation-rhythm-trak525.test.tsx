import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EvaluationRhythm } from '@/components/coach/season-plan/EvaluationRhythm'
import type { EvalEvery } from '@/lib/evaluation'

/** TRAK-816 (IDP 6/27), replacing TRAK-525's choices: every 4, 6, 8 or 12 weeks, and the report days on a line. */
afterEach(cleanup)

const show = (every: EvalEvery, dates: { startsOn: string | null; endsOn: string | null } = { startsOn: '2027-01-03', endsOn: '2027-06-06' },
  current: string | null = '2027-03-14') => {
  const onChange = vi.fn()
  render(<EvaluationRhythm every={every} onChange={onChange} line="" {...dates} current={current} />)
  return { onChange, group: screen.getByRole('group', { name: 'Report day every' }) }
}

describe('TRAK-816 the rhythm choices', () => {
  it('offers 4, 6, 8 and 12 weeks, the saved one pressed, and saves the one picked', async () => {
    const { group, onChange } = show('6w')
    expect(within(group).getAllByRole('button').map(b => b.textContent)).toEqual(['4 weeks', '6 weeks', '8 weeks', '12 weeks'])
    expect(within(group).getByRole('button', { name: '6 weeks' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(group).getByRole('button', { name: '8 weeks' }))
    expect(onChange).toHaveBeenLastCalledWith('8w')
  })

  it('puts every report day on a line: past, next and last', () => {
    show('6w')
    expect(screen.getByRole('img', { name: 'Report days: Sun 31 Jan, Sun 14 Mar (next), Sun 25 Apr, Sun 6 Jun (last)' })).toBeInTheDocument()
    const states = [...document.querySelectorAll('[data-day]')].map(dot => `${dot.getAttribute('data-day')} ${dot.getAttribute('data-state')}`)
    expect(states).toEqual(['2027-01-31 past', '2027-03-14 next', '2027-04-25 later', '2027-06-06 later'])
  })

  it('shows no line before the season has both dates', () => {
    show('6w', { startsOn: '2027-01-03', endsOn: null })
    expect(screen.queryByRole('img', { name: /^Report days/ })).toBeNull()
  })
})
