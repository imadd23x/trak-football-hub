/**
 * TRAK-1082 (Player reports 9/12, index TRAK-1073): My card wears the report cover's upright jersey, the surname in
 * capitals above the roster's number (a bare back without one), on a pine box inside the player's own colour. No second
 * giant number or surname, no photo; the academy, squad, position, level and this season's counts stay. Footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const SENT = [{ evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-1082', player_name: 'Virgil van Dijk', squad: 'U18', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: null, before_season: null, assessments: [rated('2026-11-29', 5)], matches: [], objectives: [],
  trainings: { attended: 0, total: 0 } } }]
const MATCH = { title: 'Match', published_at: '2026-11-29T18:00:00Z', goals: 2, assists: 1, job: null, did_job: null, note: null, coach_name: null,
  started: false, played: true, event_id: 'ev-ger', event_date: '2026-11-15', starts_at: '2026-11-15T15:00:00Z', opponent: 'Germany',
  home_away: 'home', our_score: 2, their_score: 0, against_expectation: 'met' }

function backend(shirt: number | null) {
  const me = { id: `player-1082-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Virgil van Dijk' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-1082', coach_user_id: 'coach-1082', age_group: 'U18', status: 'active', shirt_number: shirt }]),
    table('recognition_awards', []), table('matches', []), table('coach_assessments', []), table('report_for_player', SENT),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    rpcRows('matches_for_player', [MATCH]), rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_locked_reports', () => []),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-1082', squad: 'U18', coach_name: 'Ronald Koeman', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Defender', also_plays: [], roles: [],
      season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
    }]),
  )
}

beforeEach(() => backend(4))
afterEach(() => { cleanup(); localStorage.clear() })
const card = () => screen.findByRole('region', { name: 'My card' }, { timeout: 8000 })

describe('TRAK-1082: the jersey on My card', () => {
  it('the jersey names the player and the number once, on a pine box; the card keeps the rest and has no photo', async () => {
    renderApp('/player/card')
    const mine = await card()
    expect(mine).toHaveClass('bg-you')
    const jersey = within(mine).getByRole('img', { name: 'Shirt: van Dijk, number 4' })
    expect(jersey.parentElement).toHaveClass('bg-brand')
    // One surname and one number on the card, both the jersey's.
    expect(within(mine).getAllByText('VAN DIJK')).toHaveLength(1)
    expect(mine.querySelectorAll('[data-shirt]')).toHaveLength(1)
    expect(jersey.contains(mine.querySelector('[data-shirt]'))).toBe(true)
    expect(mine.querySelector('img')).toBeNull()
    expect(mine).toHaveTextContent('Trak Test Academy')
    expect(mine).toHaveTextContent('U18')
    expect(mine).toHaveTextContent('Defender')
    expect(within(mine).getByRole('img', { name: 'Level: Steady' })).toBeInTheDocument()
    expect([...mine.querySelectorAll('dl > div')].map(row => row.textContent)).toEqual(['Matches1', 'Goals2', 'Assists1'])
  }, 20_000)

  it('no number on the roster: the jersey’s back stays bare', async () => {
    backend(null)
    renderApp('/player/card')
    const mine = await card()
    expect(within(mine).getByRole('img', { name: 'Shirt: van Dijk' })).toBeInTheDocument()
    expect(mine.querySelector('[data-shirt]')).toBeNull()
  }, 20_000)
})
