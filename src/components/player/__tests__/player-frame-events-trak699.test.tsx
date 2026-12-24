/**
 * TRAK-699 (Player frame 5/14, index TRAK-690): with the player_frame switch on, Events is one column of two parts
 * (TRAK-740, Kostas 4 Dec: This week stays on Home only): Coming up (the next 5 from today, cancelled ones left out, a changed one marked Updated) and Month (today's
 * calendar, the chosen day's events under it, a cancelled one struck through). Every event opens /player/events/<id>.
 * With the switch off, the route opens Home. Test people are footballers.
 * TRAK-856: the player look is always on, so the tests of these screens without it went; the look's own tests cover them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const event = (id: string, days: number, title: string, over: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date: inDays(days), start_time: '17:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2', ...over })
// Soonest first, as the read returns them. Six still on after today's cancelled one and the one on day 3: Coming up stops at 5.
const EVENTS = [
  event('ev-today', 0, 'Rondos', { status: 'cancelled' }),
  event('ev-1', 1, 'Pressing triggers'),
  event('ev-2', 2, null as unknown as string, { event_type: 'match', opponent: 'Harbour Athletic', home_away: 'away', updated_at: '2026-12-03T10:00:00Z' }),
  event('ev-3', 3, 'Team photo', { event_type: 'other', status: 'cancelled' }),
  event('ev-4', 4, 'Crossing and finishing'),
  event('ev-5', 5, 'Small-sided games'),
  event('ev-6', 6, 'Set pieces'),
  event('ev-7', 7, 'Recovery session'),
]

let frameOn = true
let n = 0
beforeEach(() => {
  frameOn = true
  const me = { id: `player-699-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Giorgos Karagounis' }]),
    table('player_details', [{ current_club: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-699', coach_user_id: 'coach-699', age_group: 'U18', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', EVENTS),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    // The coach changed the match since the player last opened it: its "seen" ask is unanswered.
    rpc('my_tasks', () => [{ task_id: 't-seen', title: 'Match vs Harbour Athletic', source_type: 'event', source_id: 'ev-2', answer_kind: 'seen',
      due_at: null, sent_at: '2026-12-03T10:00:00Z', coach_name: null, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: true }]),
    rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const region = (name: string) => screen.findByRole('region', { name }, { timeout: 8000 })

describe('TRAK-699: Events in the player frame', () => {

  it('Coming up: the next 5 from today, cancelled ones left out, each opening its own link, a changed one Updated', async () => {
    renderApp('/player/events')
    const coming = await region('Coming up')
    const rows = await within(coming).findAllByRole('link')
    expect(rows.map(row => row.getAttribute('href'))).toEqual(['ev-1', 'ev-2', 'ev-4', 'ev-5', 'ev-6'].map(id => `/player/events/${id}`))
    expect(within(coming).queryByText('Rondos')).toBeNull()
    expect(within(coming).queryByText('Team photo')).toBeNull()
    expect(within(coming).queryByText('Recovery session')).toBeNull()
    expect(within(rows[1]).getByText(/Harbour Athletic/)).toBeInTheDocument()
    expect(within(rows[1].closest('li')!).getByText('Updated 3 Dec')).toBeInTheDocument()
    expect(within(rows[0].closest('li')!).queryByText(/Updated/)).toBeNull()
  }, 20_000)

  it("switch off: the route opens today's Home", async () => {
    frameOn = false
    renderApp('/player/events')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'), { timeout: 8000 })
    expect(screen.queryByRole('region', { name: 'Coming up' })).toBeNull()
  }, 20_000)
})
