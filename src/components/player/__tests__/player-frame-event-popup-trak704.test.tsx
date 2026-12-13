/**
 * TRAK-704 (Player frame 6/14, index TRAK-690): with the player_frame switch on, /player/events/<id> opens one event
 * over the Events list (TRAK-696's pop-up): its facts, then a training's plan (or its empty line), a match's game plan
 * (the player's job first, then the team's instructions), and Can't make it for a player who reports their own absence.
 * A cancelled event says so with the coach's reason, and shows no plan and no answer. Opening it records that the
 * player saw the coach's change. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const base = { status: 'scheduled', sequence: 1, start_time: '17:30:00' }
const EVENTS = [
  { ...base, id: 'ev-tr', event_type: 'training', title: 'Pressing triggers', event_date: inDays(1), venue: 'Pitch 2', kit: 'Training kit' },
  { ...base, id: 'ev-tr2', event_type: 'training', title: 'Small-sided games', event_date: inDays(2), venue: 'Pitch 1' },
  { ...base, id: 'ev-m', event_type: 'match', title: null, opponent: 'Harbour Athletic', home_away: 'away', event_date: inDays(3),
    start_time: '10:00:00', meet_time: '09:00:00', venue: 'Harbour Park', updated_at: '2026-12-03T10:00:00Z' },
  { ...base, id: 'ev-c', event_type: 'training', title: 'Rondos', event_date: inDays(4), status: 'cancelled', cancel_reason: 'The pitch is closed.' },
]
const PRACTICE = { event_id: 'ev-tr', event_date: inDays(1), session_id: null, position: 1, part: 'Warm-up', name: 'Rondo 4v1', minutes: 15,
  area: '10x10 m', numbers: '5 players', conditions: 'Two touches', direction: '', how: 'Keep the ball', targets: '', trak_drill: null, trak_level: null }
// What Share wrote for Kostas Katsouranis: a starter with a job, and the team's instructions.
const FAMILY = { event_id: 'ev-m', squad_player_id: 'sq-704', role: 'starter', job: '', has_note: false,
  shared_at: '2026-12-02T15:30:00Z', changed_at: null, coach_name: 'Otto Rehhagel' }
const OWN = { event_id: 'ev-m', squad_player_id: 'sq-704', goals: [{ title: 'Win the second ball', looks_like: '' }],
  job: 'Screen their number 10.', note: '', shared_at: '2026-12-02T15:30:00Z', changed_at: null }

let age = 16
let answered: unknown[] = []
let n = 0
beforeEach(() => {
  age = 16
  answered = []
  const me = { id: `player-704-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Kostas Katsouranis' }]),
    table('player_details', [{ current_club: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-704', coach_user_id: 'coach-704', age_group: 'U18', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('event_absences', []), table('report_for_player', []),
    table('game_for_family', [FAMILY]), table('game_for_player', [OWN]), table('game_lineup_for_players', []),
    table('game_review_for_family', []), table('game_review_for_player', []), table('recognition_awards', []),
    // child_events, filtered by id the way PostgREST does for the pop-up's read.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/child_events`, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')?.replace(/^eq\./, '')
      const rows = id ? EVENTS.filter(e => e.id === id) : EVENTS
      return (request.headers.get('Accept') ?? '').includes('vnd.pgrst.object') ? HttpResponse.json(rows[0] ?? null) : HttpResponse.json(rows)
    }),
    rpc('child_training_plan', ({ p_event }) => (p_event === 'ev-tr' ? [PRACTICE] : [])),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, age, consent_age: 15, threshold: 18, own_choice: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'player_frame'),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    // The coach moved the match since the player last opened it: its "seen" ask is unanswered.
    rpc('my_tasks', () => [{ task_id: 't-seen', title: 'Match vs Harbour Athletic', source_type: 'event', source_id: 'ev-m', answer_kind: 'seen',
      due_at: null, sent_at: '2026-12-03T10:00:00Z', coach_name: null, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: true }]),
    rpc('respond_to_task', args => { answered.push(args.p_task_id); return null }),
    rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const popUp = (name: RegExp | string) => screen.findByRole('dialog', { name }, { timeout: 8000 })

describe('TRAK-704: an event in its pop-up', () => {
  it('a training: its facts and its plan, over the Events list', async () => {
    renderApp('/player/events/ev-tr')
    const dialog = await popUp('Pressing triggers')
    const facts = await within(dialog).findByRole('list', { name: 'Event details' })
    expect(within(facts).getByText('Pitch 2')).toBeInTheDocument()
    expect(within(facts).getByText('Training kit')).toBeInTheDocument()
    expect(await within(dialog).findByText('Rondo 4v1')).toBeInTheDocument()
    // The pop-up names the event once: its title, not a heading inside it as well.
    expect(within(dialog).queryByRole('heading', { level: 1 })).toBeNull()
    // The list stays drawn behind it (hidden from a screen reader while the pop-up is open).
    expect(await screen.findByRole('region', { name: 'Coming up', hidden: true })).toBeInTheDocument()
  }, 20_000)

  it('a training before the coach shares its plan: the empty line', async () => {
    renderApp('/player/events/ev-tr2')
    const dialog = await popUp('Small-sided games')
    expect(await within(dialog).findByText('No training plan yet.')).toBeInTheDocument()
  }, 20_000)

  it("a match: the player's job first, then what the team will try; the meeting time; Can't make it at the foot", async () => {
    renderApp('/player/events/ev-m')
    const dialog = await popUp(/Harbour Athletic/)
    const plan = await within(dialog).findByRole('region', { name: 'Game plan' })
    const job = within(plan).getByText('Screen their number 10.')
    const team = within(plan).getByText(/Win the second ball/)
    expect(job.compareDocumentPosition(team) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(await within(dialog).findByRole('list', { name: 'Event details' })).getByText('Meet')).toBeInTheDocument()
    expect(await within(dialog).findByRole('button', { name: "Can't make it" })).toBeInTheDocument()
  }, 20_000)

  it("opening a changed event records that the player saw it, and says Updated on this visit", async () => {
    renderApp('/player/events/ev-m')
    const dialog = await popUp(/Harbour Athletic/)
    await waitFor(() => expect(answered).toEqual(['t-seen']))
    expect(within(dialog).getByText('Updated 3 Dec')).toBeInTheDocument()
  }, 20_000)

  // TRAK-808: from 13 a player reports for themselves; under 13 a guardian does.
  it("under 13: no Can't make it", async () => {
    age = 12
    renderApp('/player/events/ev-m')
    const dialog = await popUp(/Harbour Athletic/)
    await within(dialog).findByRole('region', { name: 'Game plan' })
    expect(within(dialog).queryByRole('button', { name: "Can't make it" })).toBeNull()
  }, 20_000)

  it("a cancelled event: Cancelled with the coach's reason, no plan, no answer", async () => {
    renderApp('/player/events/ev-c')
    const dialog = await popUp('Rondos')
    expect(await within(dialog).findByText('This event is cancelled.')).toBeInTheDocument()
    expect(within(dialog).getByText('The pitch is closed.')).toBeInTheDocument()
    expect(within(dialog).queryByText('No training plan yet.')).toBeNull()
    expect(within(dialog).queryByRole('button', { name: "Can't make it" })).toBeNull()
  }, 20_000)
})
