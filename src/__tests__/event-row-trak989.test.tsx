/**
 * TRAK-989 (Imad, 23 Dec): a training, a match or another event in a list is one shared piece: the colour bar, the day,
 * the time in kit lettering, the name, then the place or the squad. A role adds only its last part. Times, scores and
 * big counts use kit lettering for a parent too, and a win, a draw and a loss have one mark. Footballers' names.
 */
import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter, Link } from 'react-router-dom'
import { EventRow, ResultMark } from '@/components/trak/standard'
import { eventName } from '@/lib/event-title'
import { PreviousMatches } from '@/components/player/PreviousMatches'
import { SeasonSoFarTiles } from '@/components/player/SeasonSoFar'

const source = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8')
const show = (over: Partial<Parameters<typeof EventRow>[0]> = {}) => render(<MemoryRouter>
  <EventRow kind="training" day="Tue 22 Dec" time="19:00" name="Pressing triggers" sub="Harbour Ground"
    open={props => <Link to="/there" {...props} />} {...over} /></MemoryRouter>)

describe('TRAK-989: the shared event row', () => {
  it('reads day, time, name, place, in that order, with the time in kit lettering', () => {
    show()
    const row = screen.getByRole('article', { name: 'Pressing triggers' })
    expect(row.textContent).toBe('Tue 22 Dec19:00Pressing triggersTrainingHarbour Ground')
    expect(within(row).getByText('19:00')).toHaveClass('font-kit', 'kit-row')
    expect(row.querySelector('[data-kind="training"]')).not.toBeNull()
  })

  it('opens from its name, and a screen reader hears the day, the time, the place and the status with it', () => {
    show({ status: <span>Cancelled</span>, action: <button type="button">Undo</button> })
    const link = screen.getByRole('link', { name: 'Tue 22 Dec 19:00 Pressing triggers Harbour Ground Cancelled' })
    expect(link).toHaveAttribute('href', '/there')
    expect(within(link).queryByRole('button')).toBeNull()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('a cancelled event is struck through; one with no time yet shows a dash', () => {
    show({ cancelled: true, time: null })
    expect(screen.getByText('Pressing triggers')).toHaveClass('line-through')
    expect(screen.getByText('–')).toHaveClass('font-kit')
  })

  it('names an event the same for everyone', () => {
    expect(eventName({ kind: 'match', title: 'League', opponent: 'Bay Rovers' })).toBe('vs Bay Rovers')
    expect(eventName({ kind: 'match', title: 'Cup final', opponent: null })).toBe('Cup final')
    expect(eventName({ kind: 'training', title: null })).toBe('Training')
  })

  it('every list of events takes it: coach Events and Home, parent Events, player Events', () => {
    for (const path of ['src/pages/coach/CoachSchedule.tsx', 'src/components/coach/home/UpcomingWeek.tsx']) {
      expect(source(path), path).toContain('<SharedRow')
      expect(source(path), path).not.toContain('<RowWhen')
    }
    for (const path of ['src/components/parent/FamilyEvents.tsx', 'src/components/player/EventRow.tsx']) expect(source(path), path).toContain('<FamilyEventRow')
  })
})

describe('TRAK-989: scores and counts for a parent', () => {
  const match = (id: string, team_score: number, opponent_score: number) => ({ id, session_id: null, opponent: 'Palm City', competition: 'League',
    venue: null, match_date: '2026-12-05', created_at: '2026-12-05T12:00:00Z', team_score, opponent_score, computed_rating: null })

  it('a past match: the score in kit lettering, then the name, the result and the day', () => {
    render(<MemoryRouter><PreviousMatches matches={[match('a', 3, 1), match('b', 1, 1)] as never} reviewed={undefined} readerId="r" childId="c" open={() => ({ to: '/x' })} /></MemoryRouter>)
    expect(screen.getByText('3–1')).toHaveClass('font-kit', 'kit-row')
    expect(screen.getByText('Won, Sat 5 Dec, League')).toBeInTheDocument()
    expect(screen.getByText('Drew, Sat 5 Dec, League')).toBeInTheDocument()
  })

  it('Season so far counts in kit lettering', () => {
    render(<SeasonSoFarTiles data={{ matches: 9, starts: 4, training: '21/24' }} />)
    for (const figure of ['9', '4', '21/24']) expect(screen.getByText(figure)).toHaveClass('font-kit', 'kit-card')
  })

  it('a win, a draw and a loss are one mark, drawn in one place', () => {
    render(<>{(['W', 'D', 'L'] as const).map(l => <ResultMark key={l} letter={l} />)}</>)
    const marks = ['Won', 'Drew', 'Lost'].map(word => screen.getByRole('img', { name: word }))
    expect(new Set(marks.map(mark => mark.className)).size).toBe(1)
    for (const path of ['src/components/coach/squad/PlayerReport.tsx', 'src/components/player/MatchesLook.tsx', 'src/pages/player/PlayerMatchDetail.tsx']) {
      expect(source(path), path).toContain('<ResultMark')
      expect(source(path), path).not.toContain('RESULT_COLOURS')
    }
  })
})

describe('TRAK-989: the bar in a player\'s dark looks', () => {
  const css = readFileSync('src/index.css', 'utf8')
  // The row's own shades are for a light page: each dark look must set the bright ones.
  it.each([':root.trak-pine:not([data-theme="light"]) {', ':root.trak-nextgen {'])('%s sets the bright shades', selector => {
    const start = css.indexOf(`\n${selector}`)
    expect(start).toBeGreaterThan(-1)
    const block = css.slice(start, css.indexOf('\n}', start))
    expect(block).toContain('--t-event-training: 127 212 33; --t-event-match: 180 140 255; --t-event-other: 45 212 209;')
  })
})
