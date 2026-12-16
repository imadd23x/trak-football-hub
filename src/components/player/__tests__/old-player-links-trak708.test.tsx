/**
 * TRAK-708 step 1 (Player frame 14/14, index TRAK-690): with the academy's player_frame switch on, each old player
 * address lands in its new place: Trainings and Calendar in Events (TRAK-779: its Play It Right in
 * Development › Play It Right); an event in its pop-up in Events, or in Matches for
 * a match the coach has evaluated; a report in its Full report (TRAK-764; the look is always on since TRAK-856); My season in Objectives; /dashboard and /profile
 * in Home and Profile. A coach's feedback page keeps its address. With the switch off, every address stays where it is.
 * Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, waitFor } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

/** The one match the coach has evaluated (in matches_for_player); ev-training is an event that isn't. */
const MATCH = {
  event_id: 'ev-match', event_date: '2026-11-29', starts_at: '2026-11-29T15:00:00Z', title: 'Match', opponent: 'Brazil', home_away: 'home',
  our_score: 2, their_score: 1, published_at: '2026-11-29T18:00:00Z', played: true, started: true, goals: 1, assists: 0,
  job: null, did_job: null, against_expectation: null, note: null, coach_name: null,
}

let frameOn = true
let n = 0
beforeEach(() => {
  frameOn = true
  const me = { id: `player-708-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Cafu' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-708', coach_user_id: 'coach-708', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('matches_for_player', [MATCH]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

async function landsOn(from: string, to: string) {
  renderApp(from)
  await waitFor(() => expect(window.location.pathname).toBe(to), { timeout: 8000 })
}

describe('TRAK-708 step 1: old player addresses in the new frame', () => {
  it.each([
    ['/player/trainings', '/player/events'],
    ['/player/calendar', '/player/events'],
    ['/player/event/ev-match', '/player/matches/ev-match'],
    ['/player/event/ev-training', '/player/events/ev-training'],
    ['/player/report/ev-nov', '/player/development/reports/ev-nov/full'],
    ['/player/season', '/player/development/objectives'],
    ['/dashboard', '/player/home'],
    ['/profile', '/player/profile'],
  ])('switch on: %s lands on %s', async (from, to) => {
    await landsOn(from, to)
  }, 15_000)

  // TRAK-779: the old Play It Right lands in Development › Play It Right.
  it('switch on: Play It Right lands in Development › Play It Right', async () => {
    await landsOn('/player/trainings?page=play-it-right', '/player/development/play-it-right')
  }, 15_000)

  it('switch on: a coach\'s feedback page keeps its address', async () => {
    renderApp('/player/feedback/a-1')
    // Long enough for the switch to answer and any landing to happen.
    await new Promise(resolve => setTimeout(resolve, 1500))
    expect(window.location.pathname).toBe('/player/feedback/a-1')
  }, 15_000)

  it.each(['/player/trainings', '/player/event/ev-match', '/player/report/ev-nov', '/player/season', '/dashboard', '/profile'])(
    'switch off: %s stays where it is', async from => {
      frameOn = false
      renderApp(from)
      await new Promise(resolve => setTimeout(resolve, 1500))
      expect(window.location.pathname).toBe(from)
    }, 15_000)
})
