/**
 * TRAK-727 (Player look 4/15, index TRAK-723): with player_frame on, My card is the back of the shirt:
 * the surname and number in kit lettering (a long surname shrinks to its line, never cut; no number, the surname takes
 * the space), the position and level (none before the first report), this season's matches, goals and assists. Under it
 * Your game (the six parts in steps, and Open the report, TRAK-1088) and Best match. No flip, no trainings. "Your card was
 * updated" as TRAK-706 built it. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { ShirtCard, surnameOf } from '../ShirtCard'

const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: unknown[]) => ({
  squad_player_id: 'sq-727', player_name: 'Virgil van Dijk', squad: 'U18', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, assessments, matches: [], objectives: [], trainings: { attended: 0, total: 0 },
})
const OCT = rated('2026-10-25', 5)
const SENT = [
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', null, [OCT]) },
  // November: Work Rate up to Good, Tactical down to Developing, the rest Steady; Good overall is not reached (5.5).
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: report('2026-11-29', '2026-10-25',
    [OCT, { ...rated('2026-11-29', 5), work_rate: 8, tactical: 4 }]) },
]
const base = { title: 'Match', published_at: '2026-11-29T18:00:00Z', goals: 0, assists: 0, job: null, did_job: null,
  against_expectation: null, note: null, coach_name: null, started: false, played: true }
const MATCHES = [
  { ...base, event_id: 'ev-tur', event_date: '2026-11-22', starts_at: '2026-11-22T15:00:00Z', opponent: 'Turkey', home_away: 'away',
    our_score: 1, their_score: 1, against_expectation: 'met', assists: 1 },
  { ...base, event_id: 'ev-ger', event_date: '2026-11-15', starts_at: '2026-11-15T15:00:00Z', opponent: 'Germany', home_away: 'home',
    our_score: 2, their_score: 0, against_expectation: 'above', goals: 2 },
]

let me = { id: '' }
let n = 0
function backend(reports: Record<string, unknown>[]) {
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Virgil van Dijk' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-727', coach_user_id: 'coach-727', age_group: 'U18', status: 'active', shirt_number: 4 }]),
    table('recognition_awards', []), // TRAK-747: My card reads the player's awards
    table('matches', []), table('coach_assessments', []), table('report_for_player', reports),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    rpcRows('matches_for_player', MATCHES), rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 5, total: 6 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-727', squad: 'U18', coach_name: 'Ronald Koeman', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Defender', also_plays: [], roles: [],
      season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
    }]),
  )
}

beforeEach(() => { me = { id: `player-727-${++n}` }; signInAs(me) })
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const shirt = () => screen.findByRole('region', { name: 'My card' }, { timeout: 8000 })

describe('TRAK-727: the card', () => {
  it('the surname is everything after the first name', () => {
    expect(surnameOf('Virgil van Dijk')).toBe('van Dijk')
    expect(surnameOf(' Kevin  De Bruyne ')).toBe('De Bruyne')
    expect(surnameOf('Pelé')).toBe('Pelé')
  })

  it('a long surname shrinks to fit its line, whole; the number is drawn as big as the card allows', () => {
    // The line is 300 px wide; at its full size the surname would be 600.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.textContent === 'ALEXANDER-ARNOLD' ? 600 : 100
    })
    render(<ShirtCard name="Trent Alexander-Arnold" shirt={66} counts={{ matches: 0, goals: 0, assists: 0 }} />)
    const surname = screen.getByText('ALEXANDER-ARNOLD')
    expect(surname.style.fontSize).toBe('28px')
    expect(surname).not.toHaveClass('truncate')
    expect(screen.getByText('66').style.fontSize).toBe('200px')
  })

  it('no number: the surname takes its space, and there is no face', () => {
    render(<ShirtCard name="Paolo Maldini" shirt={null} position="Defender" counts={{ matches: 9, goals: 0, assists: 1 }} />)
    const card = screen.getByRole('region', { name: 'My card' })
    expect(screen.getByText('MALDINI').style.fontSize).toBe('96px')
    expect(card.querySelector('[data-shirt]')).toBeNull()
    expect(card.querySelector('img, svg')).toBeNull()
  })
})

describe('TRAK-727: My card with the look on', () => {
  it('the card, Your game in steps with what moved, the report it is from, Best match; no flip and no trainings', async () => {
    backend(SENT)
    renderApp('/player/card')
    // The level stayed Steady, so no "Your card was updated".
    const card = await shirt()
    expect(card).toHaveClass('bg-you')
    expect(card).toHaveTextContent('Trak Test Academy')
    expect(card).toHaveTextContent('U18')
    expect(within(card).getByText('VAN DIJK')).toHaveClass('font-kit')
    expect(card.querySelector('[data-shirt]')?.textContent).toBe('4')
    expect(card).toHaveTextContent('Defender')
    expect(within(card).getByRole('img', { name: 'Level: Steady' })).toBeInTheDocument()
    expect(card.querySelectorAll('[data-filled]')).toHaveLength(3)
    expect([...card.querySelectorAll('dl > div')].map(row => row.textContent)).toEqual(['Matches2', 'Goals2', 'Assists1'])

    const game = screen.getByRole('region', { name: 'Your game' })
    expect(within(game).getByRole('img', { name: 'Work Rate: Good, up from Steady' })).toBeInTheDocument()
    expect(within(game).getByRole('img', { name: 'Tactical: Developing, down from Steady' })).toBeInTheDocument()
    expect(within(game).getByRole('img', { name: 'Physical: Steady' })).toBeInTheDocument()
    expect(within(game).getByRole('link', { name: 'Open the report' })).toHaveAttribute('href', '/player/development/reports/ev-nov')

    const best = screen.getByRole('region', { name: 'Best match' })
    expect(within(best).getByRole('link', { name: 'vs Germany, 15 Nov' })).toHaveAttribute('href', '/player/matches/ev-ger')

    expect(screen.queryByRole('button', { name: 'Flip' })).toBeNull()
    expect(screen.queryByText(/Trainings attended/)).toBeNull()
    expect(screen.queryByRole('link', { name: /Read the report behind it/ })).toBeNull()
  }, 20_000)

  it('before the first report: the card with no level line, and Best match', async () => {
    backend([])
    renderApp('/player/card')
    const card = await shirt()
    expect(card).toHaveTextContent('Defender')
    expect(within(card).queryByRole('img', { name: /^Level/ })).toBeNull()
    expect(screen.queryByText('No report yet.')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Your game' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Best match' })).toBeInTheDocument()
  }, 20_000)

  it('a report that changes the level: "Your card was updated" first, then the card', async () => {
    backend([SENT[0], { ...SENT[1], report: report('2026-11-29', '2026-10-25', [OCT, rated('2026-11-29', 7)]) }])
    renderApp('/player/card')
    expect(await screen.findByRole('heading', { name: 'Your card was updated' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'My card' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'See my card' }))
    expect(within(await shirt()).getByRole('img', { name: 'Level: Good' })).toBeInTheDocument()
  }, 20_000)
})
