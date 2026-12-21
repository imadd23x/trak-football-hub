import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { toAcademyInstant } from '@/lib/event-time'

/**
 * TRAK-709 (Kostas's idea on TRAK-689, Imad's yes, 3 Dec): an "Other" event's own page has Add to To-do, as its card in
 * Events does (TRAK-623), and says In To-do once it's added. A cancelled or finished event has neither, and a training
 * on this page (its tab switched off) doesn't ask for the coach's to-dos at all. Now is 20:00 on Sat 28 Nov at the
 * academy (evening, so every event is on the same day on the test machine too).
 */

// A new coach for each test, so nothing one test saved is remembered by the next.
let n = 0
let COACH = { id: 'coach-709' }
const TODAY = '2026-11-28'
const row = (over: Record<string, unknown> & { id: string }) => ({
  coach_user_id: 'set-per-test', event_type: 'other', starts_at: toAcademyInstant(TODAY, '21:00'), ends_at: null,
  event_date: TODAY, start_time: '21:00:00', venue: 'Café Nikos', opponent: null, notes: null,
  published: true, source: 'manual', meet_time: null, kit: null, home_away: null, status: 'scheduled',
  cancel_reason: null, series_id: null, squad: null, ...over,
})
const DRINKS = row({ id: 'ev-drinks', title: 'Drinks' })
const TRAINING = row({ id: 'ev-train', title: 'Technical training', event_type: 'training', starts_at: toAcademyInstant(TODAY, '20:30'), start_time: '20:30:00' })
const PHOTO = row({ id: 'ev-photo', title: 'Team photo', status: 'cancelled', cancel_reason: 'Rain' })
const BREAKFAST = row({ id: 'ev-breakfast', title: 'Breakfast', starts_at: toAcademyInstant(TODAY, '10:00'), start_time: '10:00:00', ends_at: toAcademyInstant(TODAY, '11:00') })

type Todo = { id: string; title: string; due_on: string; urgent: boolean; done_at: string | null; created_at: string; calendar_event_id: string | null }
let todos: Todo[] = []
let posted: Record<string, unknown>[] = []

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(toAcademyInstant(TODAY, '20:00')!))
  localStorage.clear()
  COACH = { id: `coach-709-${++n}` }
  signInAs(COACH)
  todos = []; posted = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
      const all = [DRINKS, TRAINING, PHOTO, BREAKFAST].map(e => ({ ...e, coach_user_id: COACH.id }))
      const id = new URL(request.url).searchParams.get('id')?.replace(/^eq\./, '')
      return HttpResponse.json(id ? all.filter(e => e.id === id) : all)
    }),
    table('coach_details', []), table('organizations', []), table('squad_players', []), table('squad_player_profiles', []),
    table('coach_sessions', []), table('session_attendance', []), table('event_absences', []), table('event_confirmations', []),
    table('game_plans', []), table('game_plan_players', []), table('game_evaluations', []), table('training_notes', []),
    // Every switch is on except Training's, so a training stays on this page.
    rpc('feature_on', args => args.p_feature !== 'training'),
    http.get(`${SUPABASE_URL}/rest/v1/coach_todos`, () => HttpResponse.json(todos)),
    http.post(`${SUPABASE_URL}/rest/v1/coach_todos`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      posted.push(body)
      todos.push({ id: `todo-${todos.length + 1}`, urgent: false, done_at: null, created_at: new Date().toISOString(), calendar_event_id: null, ...body } as Todo)
      return new HttpResponse(null, { status: 201 })
    }),
  )
})
afterEach(() => { vi.useRealTimers(); cleanup() })

const page = async (title: string) => {
  renderApp(`/coach/events/${title === 'Drinks' ? 'ev-drinks' : title === 'Technical training' ? 'ev-train' : title === 'Team photo' ? 'ev-photo' : 'ev-breakfast'}`)
  return screen.findByRole('heading', { level: 1, name: title }, { timeout: 8000 })
}

describe("TRAK-709: Add to To-do on an \"Other\" event's own page", { timeout: 20_000 }, () => {
  it('an upcoming Other event offers it: saved, linked to the event, and the page says In To-do', async () => {
    await page('Drinks')
    await userEvent.click(await screen.findByRole('button', { name: 'Add Drinks to To-do' }, { timeout: 8000 }))
    const form = await screen.findByRole('form', { name: 'Add to To-do' })
    await userEvent.click(within(form).getByRole('button', { name: 'Add to To-do' }))
    await waitFor(() => expect(posted).toEqual([{ title: 'Invite the team for Drinks', due_on: TODAY, urgent: false, calendar_event_id: 'ev-drinks' }]))
    await waitFor(() => expect(screen.getByText('In To-do')).toBeInTheDocument())
    expect(screen.queryByRole('button', { name: 'Add Drinks to To-do' })).toBeNull()
  })

  it('an event already in the To-do says so, with no button', async () => {
    todos = [{ id: 'old', title: 'Invite the team for Drinks', due_on: TODAY, urgent: false, done_at: null, created_at: '2026-11-28T05:00:00Z', calendar_event_id: 'ev-drinks' }]
    await page('Drinks')
    expect(await screen.findByText('In To-do', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Drinks to To-do' })).toBeNull()
  })

  it("a cancelled event and a finished one don't offer it, and leave no empty row behind", async () => {
    await page('Team photo')
    expect(screen.queryByRole('button', { name: /to To-do/ })).toBeNull()
    // The row is there, and empty: `empty:hidden` takes it out of the layout.
    expect(document.querySelector('div.empty\\:hidden')).toBeEmptyDOMElement()
    cleanup()
    await page('Breakfast')
    expect(screen.queryByRole('button', { name: /to To-do/ })).toBeNull()
    expect(screen.queryByText('In To-do')).toBeNull()
    expect(document.querySelector('div.empty\\:hidden')).toBeEmptyDOMElement()
  })

  it("a training on this page (its tab is off) doesn't offer it", async () => {
    await page('Technical training')
    expect(screen.queryByRole('button', { name: /to To-do/ })).toBeNull()
    expect(document.querySelector('div.empty\\:hidden')).toBeNull()
  })
})
