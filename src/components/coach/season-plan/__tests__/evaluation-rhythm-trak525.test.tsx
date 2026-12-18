import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { listOptions, pickOption } from '@/test/arc-select'
import { EvaluationRhythm, ReportDaysList } from '@/components/coach/season-plan/EvaluationRhythm'
import type { EvalEvery } from '@/lib/evaluation'

/** TRAK-816 (IDP 6/27), replacing TRAK-525's choices: every 4, 6, 8 or 12 weeks, and the report days on a line.
 *  TRAK-881: a Select, with 10 weeks too; Edit schedule lists the report days under its form. */
afterEach(cleanup)

const show = (every: EvalEvery, dates: { startsOn: string | null; endsOn: string | null } = { startsOn: '2027-01-03', endsOn: '2027-06-06' },
  current: string | null = '2027-03-14') => {
  const onChange = vi.fn()
  render(<EvaluationRhythm every={every} onChange={onChange} line="" {...dates} current={current} />)
  return { onChange }
}

describe('TRAK-816 the rhythm choices', () => {
  it('offers 4, 6, 8, 10 and 12 weeks in a Select, the saved one shown, and saves the one picked', async () => {
    const { onChange } = show('6w')
    expect(screen.getByRole('combobox', { name: 'Report day every' })).toHaveTextContent('6 weeks')
    expect(await listOptions('Report day every')).toEqual(['4 weeks', '6 weeks', '8 weeks', '10 weeks', '12 weeks'])
    await pickOption('Report day every', '10 weeks')
    expect(onChange).toHaveBeenLastCalledWith('10w')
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

describe('TRAK-881 the report days under Edit schedule', () => {
  const days = ['2026-09-20', '2026-10-18', '2026-11-15', '2026-12-13', '2027-01-10']
  it('numbers every day, ticks the ones gone by and marks the one due', () => {
    render(<ReportDaysList days={days} current="2026-12-13" dueNow />)
    const list = screen.getByRole('region', { name: 'Report days' })
    expect([...list.querySelectorAll('li')].map(li => `${li.textContent} ${li.getAttribute('data-state')}`)).toEqual([
      '1Sunday 20 Septemberpassed past', '2Sunday 18 Octoberpassed past', '3Sunday 15 Novemberpassed past', '4Sunday 13 DecemberDue now next', '5Sunday 10 January later'])
  })
  it('says Next when the day isn’t due yet, and shows nothing without days', () => {
    render(<ReportDaysList days={days} current="2027-01-10" dueNow={false} />)
    expect(screen.getByText('Next')).toBeInTheDocument()
    cleanup()
    const { container } = render(<ReportDaysList days={[]} current={null} dueNow={false} />)
    expect(container).toBeEmptyDOMElement()
  })
})
