/**
 * TRAK-698 (Player frame 4/14, index TRAK-690): with the player_frame switch on, Home shows seven parts in this order:
 * today's line, This week, My tasks, This season, My development, Season so far, Latest from your coach. Each links
 * where the issue says. With the switch off, Home is today's. Test people are footballers.
 * TRAK-856: the player look is always on, so the tests of these screens without it went; the look's own tests cover them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'
import { bandChange, type PlayerReport } from '@/lib/player-report'

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const ratings = (n: number) => ({ work_rate: n, technical: n, physical: n, coachability: n, attitude: n, tactical: n })
const report = (over: Partial<PlayerReport> = {}): PlayerReport => ({
  squad_player_id: 'sq-698', player_name: 'Theodoros Zagorakis', squad: 'U18', season_starts_on: '2026-08-01',
  period_from: '2026-10-26', report_day: '2026-11-29', last_report_day: '2026-10-25', before_season: null, matches: [],
  objectives: [], trainings: { attended: 0, total: 0 },
  assessments: [{ id: 'a-oct', day: '2026-10-25', ...ratings(5) }, { id: 'a-nov', day: '2026-11-29', ...ratings(8) }], ...over,
})

let frameOn = true
let n = 0
beforeEach(() => {
  frameOn = true
  const me = { id: `player-698-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Theodoros Zagorakis' }]),
    table('player_details', [{ current_club: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-698', coach_user_id: 'coach-698', age_group: 'U18', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []),
    table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', report: report(), note: 'Great month. Keep scanning.' }]),
    rpcRows('child_events', [
      { id: 'ev-today', event_type: 'training', title: null, event_date: today, start_time: '17:00:00', status: 'scheduled', sequence: 1, kit: 'Blue kit and water' },
      { id: 'ev-match', event_type: 'match', title: null, event_date: inDays(3), start_time: '15:00:00', status: 'scheduled', sequence: 1, opponent: 'Rehearsal FC', home_away: 'away' },
    ]),
    rpcRows('child_training_attendance', [{ attended: 5, total: 6 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => [{ task_id: 't-1', title: 'Bring your shin pads', source_type: 'manual', source_id: null, answer_kind: 'got_it',
      due_at: `${inDays(2)}T12:00:00Z`, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false }]),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-698', squad: 'U18', coach_name: 'Otto Rehhagel', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Midfielder', also_plays: [], roles: [],
      season_objectives: [],
      objectives: [
        { id: 'po-1', slot: 1, title: 'Scans before receiving', status: 'open', current: 'some_progress', supports: null, history: [] },
        { id: 'po-2', slot: 2, title: 'Screens the back four', status: 'met', current: 'met', supports: null, history: [] },
      ],
      is_new: false, shared_at: '2026-11-01T10:00:00Z',
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

describe('TRAK-698: Home in the player frame', () => {

  it("switch off: today's Home, none of the frame's parts", async () => {
    frameOn = false
    renderApp('/player/home')
    expect(await screen.findByRole('region', { name: 'My tasks' }, { timeout: 8000 })).toBeInTheDocument()
    for (const part of ['This season', 'My development', 'Latest from your coach']) expect(screen.queryByRole('region', { name: part })).toBeNull()
    expect(screen.queryByText(/today at 17:00/)).toBeNull()
  }, 20_000)
})

describe('TRAK-698: the level against the report before', () => {
  it('says up, down or the same, and nothing at the first report', () => {
    expect(bandChange(report())).toMatchObject({ way: 'up', before: { word: 'Steady' }, month: 'October' })
    expect(bandChange(report({ assessments: [{ id: 'a', day: '2026-10-25', ...ratings(8) }, { id: 'b', day: '2026-11-29', ...ratings(5) }] })))
      .toMatchObject({ way: 'down', before: { word: 'Good' } })
    expect(bandChange(report({ assessments: [{ id: 'a', day: '2026-10-25', ...ratings(8) }, { id: 'b', day: '2026-11-29', ...ratings(8) }] })))
      .toMatchObject({ way: 'same' })
    expect(bandChange(report({ last_report_day: null }))).toBeNull()
  })
})
