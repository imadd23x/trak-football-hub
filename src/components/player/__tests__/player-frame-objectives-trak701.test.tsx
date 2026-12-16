/**
 * TRAK-701 (Player frame 8/14, index TRAK-690): with the player_frame switch on, Development › Objectives shows the
 * player's open objectives under Your objectives, the met ones under Done this season (only when there is one), and the
 * squad's one line each. An objective's pop-up has its own link: its word, the day it was set (TRAK-721) or met, and its
 * latest check-in from a sent report. With the switch off, the route opens today's Home. Test people are footballers.
 * TRAK-856: the player look is always on, so the tests of these screens without it went; the look's own tests cover them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import type { PlayerReport, ReportObjective } from '@/lib/player-report'

const report = (report_day: string, objectives: ReportObjective[]): PlayerReport => ({
  squad_player_id: 'sq-701', player_name: 'Angelos Charisteas', squad: 'U18', season_starts_on: '2026-08-01', period_from: '2026-08-01',
  report_day, last_report_day: null, before_season: null, matches: [], objectives, trainings: { attended: 0, total: 0 }, assessments: [],
})
// First shared at 01:30 on Mon 2 Nov in Dubai, still Sun 1 Nov in UTC: its Set on is the academy's day.
const OPEN = { id: 'po-open', slot: 1, title: 'Attacks the near post on every cross', status: 'open', current: 'some_progress', supports: null,
  shared_at: '2026-11-01T21:30:00Z', history: [{ due_on: '2026-10-25', status: 'some_progress' }] }
const MET = { id: 'po-met', slot: 2, title: 'Runs in behind', status: 'met', current: 'met', supports: null,
  shared_at: '2026-10-01T08:00:00Z', history: [{ due_on: '2026-10-25', status: 'on_track' }, { due_on: '2026-11-29', status: 'met' }] }

let frameOn = true
let objectives: unknown[] = []
let n = 0
beforeEach(() => {
  frameOn = true
  objectives = [OPEN, MET]
  const me = { id: `player-701-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Angelos Charisteas' }]),
    table('player_details', [{ current_club: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-701', coach_user_id: 'coach-701', age_group: 'U18', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []),
    // Newest first once read: November answered only the met one, so the open one's latest check-in is October's.
    table('report_for_player', [
      { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', [
        { id: 'po-open', title: OPEN.title, at_last_report: null, now: 'not_yet' }, { id: 'po-met', title: MET.title, at_last_report: null, now: 'on_track' }]) },
      { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: report('2026-11-29', [
        { id: 'po-open', title: OPEN.title, at_last_report: 'not_yet', now: null }, { id: 'po-met', title: MET.title, at_last_report: 'on_track', now: 'met' }]) },
    ]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-701', squad: 'U18', coach_name: 'Otto Rehhagel', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Attacker', also_plays: [], roles: [],
      season_objectives: [{ id: 'so-1', place: 1, title: 'Win it back within five seconds', looks_like: 'Everyone presses the moment we lose it.' },
        { id: 'so-2', place: 2, title: 'Play out from the back', looks_like: '' }],
      objectives, is_new: false, shared_at: '2026-11-01T10:00:00Z',
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

describe('TRAK-701: Development › Objectives in the player frame', () => {

  it("an objective's pop-up from its own link: its word, the day it was set or met, its latest check-in", async () => {
    renderApp('/player/development/objectives/po-met')
    const met = await screen.findByRole('dialog', { name: 'Runs in behind' }, { timeout: 8000 })
    expect(within(met).getByText('Met on').nextElementSibling).toHaveTextContent('Sun 29 Nov 2026')
    expect(within(met).queryByText('Set on')).toBeNull()
    const checkIn = await within(met).findByRole('region', { name: 'Latest check-in' })
    expect(checkIn).toHaveTextContent('Report, 29 Nov')
    expect(within(checkIn).getByText('Met')).toBeInTheDocument()
    cleanup()

    // An open one: the day it was set, no met day, and its latest check-in skips the report that didn't answer it.
    renderApp('/player/development/objectives/po-open')
    const open = await screen.findByRole('dialog', { name: OPEN.title }, { timeout: 8000 })
    expect(within(open).getByText('Some progress')).toBeInTheDocument()
    expect(within(open).getByText('Set on').nextElementSibling).toHaveTextContent('Mon 2 Nov 2026')
    expect(within(open).queryByText('Met on')).toBeNull()
    const openCheckIn = await within(open).findByRole('region', { name: 'Latest check-in' })
    expect(openCheckIn).toHaveTextContent('Report, 25 Oct')
    expect(within(openCheckIn).getByText('Not yet')).toBeInTheDocument()
  }, 20_000)

  it("switch off: the route opens today's Home", async () => {
    frameOn = false
    renderApp('/player/development/objectives')
    expect(await screen.findByRole('region', { name: 'My season' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your objectives' })).toBeNull()
  }, 20_000)
})
