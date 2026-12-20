/**
 * TRAK-940 (J8, found in the TRAK-899 live run, step 7.6): at 19:05 Dubai a 16:00 home match that had ended still
 * showed under Matches' Next with Can't make it, and Events offered Can't make it on it and on the 18:00 training that
 * had started. Done when an event that has ended leaves Next, and no ended event offers Can't make it. Can't make it
 * goes at kickoff, as the database refuses it from then (absence_target). Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

// The live run's moment: 20 Dec, 15:05 UTC (19:05 Dubai).
const NOW = new Date('2026-12-20T15:05:00Z')
const ENDED = { id: 'ev-ended', event_type: 'match', title: null, opponent: 'Harbour Town', home_away: 'home', event_date: '2026-12-20',
  start_time: '16:00:00', starts_at: '2026-12-20T12:00:00Z', ends_at: '2026-12-20T13:30:00Z', status: 'scheduled', sequence: 1 }
const STARTED = { id: 'ev-started', event_type: 'training', title: 'Rondos and finishing', event_date: '2026-12-20',
  start_time: '18:00:00', starts_at: '2026-12-20T14:00:00Z', ends_at: '2026-12-20T15:30:00Z', status: 'scheduled', sequence: 1 }
const LATER = { id: 'ev-later', event_type: 'match', title: null, opponent: 'Palm City', home_away: 'away', event_date: '2026-12-21',
  start_time: '16:00:00', starts_at: '2026-12-21T12:00:00Z', ends_at: '2026-12-21T13:30:00Z', status: 'scheduled', sequence: 1 }

let n = 0
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  const me = { id: `player-940-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Erling Haaland' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', shirt_number: 9 }]),
    table('squad_players', [{ id: 'sq-940', coach_user_id: 'coach-940', age_group: 'U16', status: 'active', shirt_number: 9 }]),
    table('matches', []), table('coach_assessments', []), table('game_review_for_family', []), table('game_review_for_player', []),
    table('game_for_player', []), table('report_for_player', []), table('game_for_family', []),
    table('game_lineup_for_players', []), table('event_absences', []),
    rpcRows('child_events', [ENDED, STARTED, LATER]), rpcRows('matches_for_player', []),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null, age: 16, consent_age: 14 })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'games'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

describe('TRAK-940: an event that has ended or started', () => {
  it("Matches: the ended match leaves Next; the next one is there with Can't make it", async () => {
    renderApp('/player/matches')
    const next = await screen.findByRole('region', { name: 'Next' }, { timeout: 8000 })
    const later = await within(next).findByRole('article', { name: /Palm City/ }, { timeout: 8000 })
    expect(await within(later).findByRole('button', { name: "Can't make it" }, { timeout: 8000 })).toBeInTheDocument()
    expect(within(next).queryByRole('article', { name: /Harbour Town/ })).toBeNull()
  }, 20_000)

  it("Events: today's ended match and started training stay in the day, without Can't make it", async () => {
    renderApp('/player/events')
    const week = (await screen.findByRole('heading', { name: 'This week' }, { timeout: 8000 })).closest('section') as HTMLElement
    const ended = await within(week).findByRole('article', { name: /Harbour Town/ }, { timeout: 8000 })
    const started = await within(week).findByRole('article', { name: 'Rondos and finishing' }, { timeout: 8000 })
    // Tomorrow's match still offers it, so the rows have read the answers before we look for the button's absence.
    const coming = await screen.findByRole('region', { name: 'Coming up' }, { timeout: 8000 })
    const later = await within(coming).findByRole('article', { name: /Palm City/ }, { timeout: 8000 })
    await within(later).findByRole('button', { name: "Can't make it" }, { timeout: 8000 })
    expect(within(ended).queryByRole('button', { name: "Can't make it" })).toBeNull()
    expect(within(started).queryByRole('button', { name: "Can't make it" })).toBeNull()
  }, 20_000)
})
