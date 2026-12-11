/**
 * TRAK-736 (Player look 13/15): with player_frame and player_look on, Home leads with what's next. The next match leads
 * on the stadium photo; with none coming, the next event of any kind on its own photo; with nothing coming, no lead.
 * From Coach lists what's waiting (an unopened report, a task not answered), and is left out with nothing waiting.
 * TRAK-763: the week picker left Home for Events.
 * Test people are footballers.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'

// TRAK-796: the phone is in the academy's zone (Dubai, as the season below says), whatever the computer running the
// test is set to. The lead counts days on the academy's clock and Today on the phone's, so with the computer in Athens
// both failed from 22:00 to midnight (20:00 on a UTC runner), when Dubai is already on tomorrow. Set before `today`.
const realZone = process.env.TZ
process.env.TZ = 'Asia/Dubai'
afterAll(() => { if (realZone === undefined) delete process.env.TZ; else process.env.TZ = realZone })
const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const MATCH = { id: 'ev-match', event_type: 'match', title: null, event_date: inDays(3), start_time: '16:00:00', status: 'scheduled', sequence: 1, opponent: 'Palm City', home_away: 'away' }
const TRAINING = { id: 'ev-train', event_type: 'training', title: 'Transition games', event_date: inDays(2), start_time: '17:30:00', status: 'scheduled', sequence: 1 }
const TONIGHT = { id: 'ev-tonight', event_type: 'training', title: 'Finishing', event_date: today, start_time: '18:30:00', status: 'scheduled', sequence: 1 }
const REPORT = { evaluation_id: 'ev-nov', sent_at: '2026-11-30T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-736', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-30', last_report_day: null, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments: [] } }
const TASK = { task_id: 't-1', title: 'Bring both kits on Sunday', source_type: 'manual', source_id: null, answer_kind: 'got_it', coach_name: 'Xabi Alonso',
  sent_at: '2026-12-01T09:00:00Z', due_at: `${inDays(3)}T12:00:00Z`, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false }

let events: Record<string, unknown>[] = []
let tasks: Record<string, unknown>[] = []
let n = 0
beforeEach(() => {
  events = []; tasks = []
  const me = { id: `player-736-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-736', coach_user_id: 'coach-736', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_review_for_family', []), table('game_for_player', []),
    table('game_lineup_for_players', []), table('event_absences', []),
    table('game_for_family', [{ squad_player_id: 'sq-736', event_id: 'ev-match', role: 'starter', changed_at: null, coach_name: 'Xabi Alonso' }]),
    rpc('child_events', () => events),
    table('report_for_player', []),
    rpcRows('child_training_attendance', [{ attended: 24, total: 26 }]), rpcRows('child_training_plan', []), rpcRows('matches_for_player', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'player_look'].includes(String(p_feature))),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => tasks),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-736', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Right wing', also_plays: [], roles: [],
      season_objectives: [], objectives: [], is_new: false, shared_at: '2026-11-01T10:00:00Z',
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

describe('TRAK-736: what leads Home', () => {
  it('a match coming leads on the stadium photo, how far off it is, the place and Game plan; today\'s training sits under it', async () => {
    events = [TONIGHT, TRAINING, MATCH]
    renderApp('/player/home')
    const lead = await screen.findByRole('region', { name: 'Next match' }, { timeout: 8000 })
    expect(lead.querySelector('img')).toHaveAttribute('src', '/events/stadium.jpg')
    expect(within(lead).getByText('In 3 days')).toBeInTheDocument()
    expect(within(lead).getByText(/ 16:00$/)).toHaveClass('font-kit')
    expect(within(lead).getByText('at Palm City')).toBeInTheDocument()
    expect(await within(lead).findByText("You're starting")).toBeInTheDocument()
    expect(within(lead).getByRole('link', { name: 'Game plan' })).toHaveAttribute('href', '/player/events/ev-match')
    const tonight = screen.getByRole('region', { name: 'Tonight' })
    expect(within(tonight).getByRole('article', { name: 'Finishing' })).toBeInTheDocument()
    expect(!!(lead.compareDocumentPosition(tonight) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    // TRAK-763: no week picker on Home; it's at the top of Events.
    await screen.findByRole('region', { name: 'Your season' })
    expect(screen.queryByText('This week')).toBeNull()
  }, 15_000)

  it('only a training coming: it leads, on the training ground', async () => {
    events = [TRAINING]
    renderApp('/player/home')
    const lead = await screen.findByRole('region', { name: 'Next' }, { timeout: 8000 })
    expect(lead.querySelector('img')).toHaveAttribute('src', '/events/training-ground.jpg')
    expect(within(lead).getByText('In 2 days')).toBeInTheDocument()
    expect(within(lead).getByText(/ 17:30$/)).toBeInTheDocument()
    expect(within(lead).queryByRole('link', { name: 'Game plan' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Next match' })).toBeNull()
  }, 15_000)

  it('nothing coming: no lead', async () => {
    // A task, so From Coach shows once Home has worked out its day.
    tasks = [TASK]
    renderApp('/player/home')
    await screen.findByRole('region', { name: 'Your season' }, { timeout: 8000 })
    await screen.findByRole('region', { name: /From Coach Xabi Alonso/ }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: 'Next match' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Next' })).toBeNull()
    expect(document.querySelector('[data-event-photo]')).toBeNull()
  }, 15_000)
})

describe('TRAK-736: From Coach', () => {
  it('a new report and a task, newest first, under the coach\'s name with the count', async () => {
    server.use(table('report_for_player', [REPORT]))
    tasks = [TASK]
    renderApp('/player/home')
    const from = await screen.findByRole('region', { name: /From Coach Xabi Alonso/ }, { timeout: 8000 })
    expect(within(from).getByLabelText('2 waiting')).toHaveTextContent('2')
    const items = within(from).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Bring both kits on Sunday')
    expect(within(items[0]).getByRole('button', { name: /Got it/ })).toBeInTheDocument()
    expect(items[1]).toHaveTextContent('Your new report')
    expect(within(items[1]).getByRole('link', { name: /Open/ })).toHaveAttribute('href', '/player/development/reports/ev-nov')
  }, 15_000)

  it('a task alone', async () => {
    tasks = [TASK]
    renderApp('/player/home')
    const from = await screen.findByRole('region', { name: /From Coach Xabi Alonso/ }, { timeout: 8000 })
    expect(within(from).getAllByRole('listitem')).toHaveLength(1)
    expect(within(from).queryByText('Your new report')).toBeNull()
  }, 15_000)

  it('nothing waiting: no From Coach', async () => {
    tasks = [{ ...TASK, answered: true }]
    // A training, so its lead shows once Home has worked out its day.
    events = [TRAINING]
    renderApp('/player/home')
    await screen.findByRole('region', { name: 'Your season' }, { timeout: 8000 })
    await screen.findByRole('region', { name: 'Next' }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: /^From / })).toBeNull()
  }, 15_000)
})
