/**
 * TRAK-726 (Player look 3/15, index TRAK-723): with player_frame on, the frame carries the player. His
 * shirt number (the roster's, else the one he gave at sign-up, else his face) is on every section's top bar and opens My
 * card; Home's top bar is him, his squad and academy; More leads with My card, his level and position. The look is
 * always on since TRAK-856. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const REPORT = { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-726', player_name: 'Paolo Maldini', squad: 'U18', season_starts_on: '2026-08-01', period_from: '2026-08-01',
  report_day: '2026-11-29', last_report_day: null, before_season: null, assessments: [rated('2026-11-29', 8)], matches: [], objectives: [],
  trainings: { attended: 0, total: 0 } } }

let me = { id: '' }
let n = 0
function backend({ roster, signUp }: { roster: number | null; signUp: number | null }) {
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Paolo Maldini' }]),
    table('player_details', [{ shirt_number: signUp, age_group: 'U17' }]),
    table('squad_players', [{ id: 'sq-726', coach_user_id: 'coach-726', age_group: 'U18', status: 'active', shirt_number: roster }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', [REPORT]),
    rpcRows('matches_for_player', []), rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 5, total: 6 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || p_feature === 'player_frame'),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-726', squad: 'U18', coach_name: 'Arrigo Sacchi', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Defender', also_plays: [], roles: [],
      season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
    }]),
  )
}

beforeEach(() => { me = { id: `player-726-${++n}` }; signInAs(me) })
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const toCard = () => screen.findByRole('link', { name: 'My card' }, { timeout: 8000 })
const shirtIn = (el: HTMLElement) => el.querySelector('[data-shirt]')?.textContent ?? null

describe('TRAK-726: the shirt-number badge', () => {
  it("the roster's number, on Home's top bar with his first name, squad and academy; it opens My card", async () => {
    backend({ roster: 3, signUp: 14 })
    renderApp('/player/home')
    const badge = await toCard()
    await vi.waitFor(() => expect(shirtIn(badge)).toBe('3'))
    expect(badge).toHaveAttribute('href', '/player/card')
    const bar = badge.closest('header')!
    expect(within(bar).getByText('Paolo')).toBeInTheDocument()
    expect(within(bar).getByText('U18, Trak Test Academy')).toBeInTheDocument()
    expect(within(bar).getByRole('heading', { level: 1, name: 'Home' })).toHaveClass('sr-only')
  }, 20_000)

  it('the number given at sign-up when the roster has none', async () => {
    backend({ roster: null, signUp: 14 })
    renderApp('/player/events')
    const badge = await toCard()
    await vi.waitFor(() => expect(shirtIn(badge)).toBe('14'))
    // Every other section: its title on the left, the badge on the right.
    expect(within(badge.closest('header')!).getByRole('heading', { level: 1, name: 'Events' })).not.toHaveClass('sr-only')
  }, 20_000)

  it('his face when there is no number at all', async () => {
    backend({ roster: null, signUp: null })
    renderApp('/player/matches')
    const badge = await toCard()
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(shirtIn(badge)).toBeNull()
    expect(badge.querySelector('span')).not.toBeNull()
  }, 20_000)

  it('My card leads More, with his level and position; then Stats, then Profile', async () => {
    backend({ roster: 3, signUp: null })
    renderApp('/player/home')
    await toCard()
    await userEvent.click(screen.getByRole('tab', { name: 'More' }))
    const rows = await within(await screen.findByRole('dialog', { name: 'More' })).findAllByRole('link')
    await vi.waitFor(() => expect(rows[0]).toHaveTextContent('My cardGood, defender'))
    expect(rows.map(row => row.getAttribute('href'))).toEqual(['/player/card', '/player/stats', '/player/profile'])
    expect(shirtIn(rows[0])).toBe('3')
  }, 20_000)
})

describe('TRAK-804: on a laptop, the foot of the side menu', () => {
  const realMatchMedia = window.matchMedia
  afterEach(() => { window.matchMedia = realMatchMedia; delete document.documentElement.dataset.layout })

  it('names only his squad: the academy is already at the top of the menu', async () => {
    window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: query === SIDE_MENU_QUERY })) as typeof window.matchMedia
    backend({ roster: 3, signUp: null })
    renderApp('/player/home')
    expect(await screen.findByText('U18', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText('U18, Trak Test Academy')).toBeNull()
    expect(screen.getAllByText('Trak Test Academy').length).toBeGreaterThan(0)
  }, 20_000)
})
