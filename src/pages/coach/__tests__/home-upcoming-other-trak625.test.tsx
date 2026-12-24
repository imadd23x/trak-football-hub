/**
 * TRAK-625 (Other events → To-do 5/6, spec TRAK-620; Makis's gentle reminder): Home lists the coach's "Other" events from
 * today to 7 days ahead. TRAK-922: they're rows of Next 7 days; a row opens the event, whose page has Add to To-do
 * (TRAK-709), and says In To-do once it's there, Done once ticked. A cancelled one isn't listed. Nothing is added for
 * the coach. Now is Wed 4 Nov at midday.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { forgetScreens } from '@/lib/screen-memory'

// Midday on a Wednesday; today's events are later in the day.
const NOW = new Date('2026-11-04T12:00:00Z')
// Times are UTC, whatever the machine's time zone.
const at = (iso: string) => new Date(`${iso}:00Z`)
// TRAK-646: an event's instant is its wall clock on the academy's clock (Dubai, +4), as the database stamps it, and the
// coach's phone is on that clock too. A wall clock read as UTC is Lisbon's winter clock since Lisbon is allowed.
const DUBAI = 4 * 60 * 60_000
const machineZone = process.env.TZ
let n = 0
let COACH = { id: 'coach-625' }

function event(id: string, type: 'training' | 'match' | 'other', starts: string, over: Record<string, unknown> = {}) {
  const start = at(starts)
  return {
    id, coach_user_id: COACH.id, squad: 'U16', title: `Training ${id}`, event_type: type, published: true, status: 'scheduled',
    starts_at: new Date(start.getTime() - DUBAI).toISOString(), ends_at: new Date(start.getTime() - DUBAI + 90 * 60_000).toISOString(),
    event_date: starts.slice(0, 10), start_time: `${starts.slice(11, 16)}:00`, venue: 'Pitch 2', opponent: null, home_away: null, ...over,
  }
}
const practice = (event_id: string, position: number, name: string, minutes: number, part = '') => ({
  event_id, position, name, minutes, how: '', tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '',
  source: 'own', drill_id: null, library_session: null, part,
})

function home({ events, practices = [], gamePlans = [], features = ['events', 'training', 'games'] }: {
  events: Record<string, unknown>[]; practices?: Record<string, unknown>[]; gamePlans?: Record<string, unknown>[]; features?: string[]
}) {
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Jürgen Klopp', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC' }]),
    table('squad_players', [{ id: 'sp-1', coach_user_id: COACH.id, player_name: 'Mohamed Salah', age_group: 'U16', status: 'active', created_at: '2026-10-01T08:00:00Z' }]),
    table('coach_assessments', []),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('event_absences', []),
    table('notification_settings', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', ({ p_feature }) => features.includes(String(p_feature))),
    table('training_notes', []),
    table('game_evaluations', []),
    table('coach_home_order', []),
    table('squad_player_profiles', []),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
      const type = new URL(request.url).searchParams.get('event_type')?.replace(/^eq\./, '')
      return HttpResponse.json(type ? events.filter(e => e.event_type === type) : events)
    }),
    http.get(`${SUPABASE_URL}/rest/v1/training_plans`, () =>
      HttpResponse.json([...new Set(practices.map(p => p.event_id))].map(event_id => ({ event_id, updated_at: '2026-11-01T10:00:00Z' })))),
    table('training_plan_practices', practices),
    http.get(`${SUPABASE_URL}/rest/v1/game_plans`, ({ request }) => {
      const id = new URL(request.url).searchParams.get('event_id')?.replace(/^eq\./, '')
      return HttpResponse.json(id ? gamePlans.filter(p => p.event_id === id) : gamePlans)
    }),
  )
}

beforeEach(() => {
  process.env.TZ = 'Asia/Dubai'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  COACH = { id: `coach-625-${++n}` }
  signInAs(COACH)
})
afterEach(() => { vi.useRealTimers(); cleanup(); forgetScreens(); localStorage.clear(); process.env.TZ = machineZone })

type Own = { id: string; coach_user_id: string; title: string; due_on: string; urgent: boolean; done_at: string | null; created_at: string; calendar_event_id?: string | null }
let mine: Own[] = []
let posted: Record<string, unknown>[] = []
let patched: Record<string, unknown>[] = []
let orFilters: string[] = []
function ownTodos() {
  mine = []; posted = []; patched = []; orFilters = []
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/coach_todos`, ({ request }) => {
      // The read asks for the open ones and the ones ticked lately, the time quoted as PostgREST needs.
      orFilters.push(new URL(request.url).searchParams.get('or') ?? '')
      return HttpResponse.json(mine)
    }),
    http.post(`${SUPABASE_URL}/rest/v1/coach_todos`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      posted.push(body)
      mine.push({ id: `own-${mine.length + 1}`, coach_user_id: COACH.id, done_at: null, created_at: new Date().toISOString(), urgent: false, ...body } as Own)
      return new HttpResponse(null, { status: 201 })
    }),
    http.patch(`${SUPABASE_URL}/rest/v1/coach_todos`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      const id = new URL(request.url).searchParams.get('id')?.replace(/^eq\./, '')
      patched.push({ id, ...body })
      mine = mine.map(row => (row.id === id ? { ...row, ...body } as Own : row))
      return new HttpResponse(null, { status: 204 })
    }),
  )
}
const other = (id: string, title: string, starts: string, over: Record<string, unknown> = {}) => event(id, 'other', starts, { title, venue: 'Café Nikos', ...over })
// TRAK-922: Next 7 days is one list; an Other event is a row in it, its Add to To-do on its own page (TRAK-709).
const week = async () => screen.findByRole('region', { name: 'Next 7 days' }, { timeout: 5000 })
const rowOf = async (text: string) => (await within(await week()).findByText(text, {}, { timeout: 5000 })).closest('li')!

describe('TRAK-625: Other events in Next 7 days', { timeout: 20_000 }, () => {
  it('lists the Other events from today among the rest; not a cancelled one, nor a draft (TRAK-749)', async () => {
    home({ events: [
      other('ev-drinks', 'Drinks', '2026-11-04T19:00'),
      other('ev-photo', 'Team photo', '2026-11-07T17:00'),
      other('ev-gone', 'Kit handout', '2026-11-05T17:00', { status: 'cancelled' }),
      // TRAK-749: a draft the players can't see yet isn't offered.
      other('ev-quiz', 'Quiz night', '2026-11-06T20:00', { published: false }),
      event('t1', 'training', '2026-11-05T16:00'),
    ] })
    ownTodos()
    renderApp('/coach/home')
    const list = await week()
    await within(list).findByText('Drinks', {}, { timeout: 5000 })
    expect(within(list).getAllByRole('listitem').map(r => r.textContent)).toEqual([expect.stringContaining('Drinks'),
      expect.stringContaining('Training t1'), expect.stringContaining('Team photo')])
    expect(within(await rowOf('Drinks')).getByText('Today')).toBeInTheDocument()
    expect(within(await rowOf('Drinks')).getByRole('link')).toHaveAttribute('href', '/coach/events/ev-drinks')
    expect(within(list).queryByText('Kit handout')).toBeNull()
    expect(within(list).queryByText('Quiz night')).toBeNull()
    // Nothing to press on Home: the row opens the event, where Add to To-do is.
    expect(within(list).queryByRole('button')).toBeNull()
    expect(posted).toEqual([])
  })

  it('an event already in the To-do says In To-do, with its day when later', async () => {
    home({ events: [other('ev-photo', 'Team photo', '2026-11-07T17:00')] })
    ownTodos()
    mine = [{ id: 'own-a', coach_user_id: COACH.id, title: 'Be there for Team photo', due_on: '2026-11-06', urgent: false, done_at: null, created_at: '2026-11-03T08:00:00Z', calendar_event_id: 'ev-photo' }]
    renderApp('/coach/home')
    expect(await within(await rowOf('Team photo')).findByText('In To-do for Fri 6 Nov', {}, { timeout: 5000 })).toBeInTheDocument()
  })

  it('one due today says In To-do; once ticked, Done (TRAK-749)', async () => {
    home({ events: [other('ev-drinks', 'Drinks', '2026-11-04T19:00'), other('ev-photo', 'Team photo', '2026-11-07T17:00')] })
    ownTodos()
    mine = [
      { id: 'own-a', coach_user_id: COACH.id, title: 'Invite the team for Drinks', due_on: '2026-11-04', urgent: false, done_at: null, created_at: '2026-11-03T08:00:00Z', calendar_event_id: 'ev-drinks' },
      { id: 'own-b', coach_user_id: COACH.id, title: 'Be there for Team photo', due_on: '2026-11-04', urgent: false, done_at: '2026-11-04T09:00:00Z', created_at: '2026-11-03T08:00:00Z', calendar_event_id: 'ev-photo' },
    ]
    renderApp('/coach/home')
    expect(await within(await rowOf('Drinks')).findByText('In To-do', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(await within(await rowOf('Team photo')).findByText('Done', {}, { timeout: 5000 })).toBeInTheDocument()
  })
})
