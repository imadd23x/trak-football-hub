/**
 * TRAK-1065 (Kostas, 29 Dec): Development opens on Play It Right, and its tabs are Play It Right, Objectives, Reports
 * (TRAK-775 opened it on Objectives). Test people are footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

const PLAN = {
  squad_player_id: 'sq-775', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Midfielder', also_plays: [], roles: [],
  season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
  objectives: [{ id: 'Press first', slot: 1, title: 'Press first', status: 'open', current: 'on_track', supports: null, history: [] }],
}

let n = 0
function backend() {
  const me = { id: `player-775-${++n}` }
  signInAs(me)
  const on = ['family_look', 'player_frame']
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Jamal Musiala' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-775', coach_user_id: 'coach-775', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => on.includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => [PLAN]),
  )
}

afterEach(() => { cleanup(); localStorage.clear() })

const tabs = async () => within(await screen.findByRole('tablist', { name: 'Development' }, { timeout: 8000 })).getAllByRole('tab').map(r => [r.textContent, r.getAttribute('aria-selected')])

describe('TRAK-1065: Development', () => {
  it('opens on Play It Right, the first tab', async () => {
    backend()
    renderApp('/player/development')
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/play-it-right'), { timeout: 8000 })
    expect(await tabs()).toEqual([['Play It Right', 'true'], ['Objectives', 'false'], ['Reports', 'false']])
  }, 20_000)

  it('Objectives is one press away', async () => {
    backend()
    renderApp('/player/development/objectives')
    expect(await tabs()).toEqual([['Play It Right', 'false'], ['Objectives', 'true'], ['Reports', 'false']])
    expect(await screen.findByText('Press first')).toBeInTheDocument()
  }, 20_000)

  it('Reports keeps the same order of tabs', async () => {
    backend()
    renderApp('/player/development/reports')
    expect(await tabs()).toEqual([['Play It Right', 'false'], ['Objectives', 'false'], ['Reports', 'true']])
  }, 20_000)
})
