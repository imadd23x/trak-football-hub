// @story J8
import { readFileSync } from 'node:fs'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { atMorningToday } from '../../../../tests/support/clock'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { chooseCardAction, endActions } from '../../../../tests/support/schedule-actions'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { localTodayISO, toAcademyInstant, toInstant } from '@/lib/event-time'
import { pickTime, timeShown } from '../../../../tests/support/arc-pickers'

/**
 * TRAK-127 (J8.4). With events switched on, the coach creates a training,
 * match or other event as a draft, publishes it, edits it (live once
 * published), and cancels it: it stays on the schedule as Cancelled. Only a
 * draft nobody has seen can be deleted. A failed save keeps what was typed.
 * The AI "Read Schedule" import is gone (G7). Driven through the rendered app
 * and the real SDK.
 */

const COACH = { id: 'coach-1' }
const today = localTodayISO()
const EVENTS = `${SUPABASE_URL}/rest/v1/coach_calendar_events`

const row = (over: Record<string, unknown>) => ({
  coach_user_id: COACH.id, event_type: 'training', starts_at: toInstant(today, '17:00'),
  ends_at: null, event_date: today, start_time: '17:00:00', venue: 'Academy Pitch 2', opponent: null,
  notes: null, published: false, source: 'manual', meet_time: null, kit: null, home_away: null,
  status: 'scheduled', cancel_reason: null, ...over,
})
const DRAFT = row({ id: 'draft-1', title: 'Finishing' })
const LIVE = row({
  id: 'live-1', title: 'vs Synthetic Rovers', event_type: 'match', opponent: 'Synthetic Rovers',
  starts_at: toInstant(today, '18:30'), start_time: '18:30:00', venue: 'Rovers Park', published: true,
})

type Write = { method: string; query: string; body: unknown }
let writes: Write[]
let requests: string[]
let rows: Record<string, unknown>[]
let failWrites: false | 'error' | 'no-row'
let emailNudges: number

function fixtures() {
  writes = []
  requests = []
  failWrites = false
  emailNudges = 0
  rows = [DRAFT, LIVE]
  server.events.on('request:start', ({ request }) => { requests.push(new URL(request.url).pathname) })
  const write = (method: string) => async ({ request }: { request: Request }) => {
    const body = method === 'delete' ? null : await request.json()
    writes.push({ method, query: decodeURIComponent(new URL(request.url).search), body })
    if (failWrites === 'error') return HttpResponse.json({ message: 'Synthetic failure' }, { status: 500 })
    if (failWrites === 'no-row') return HttpResponse.json([])
    return HttpResponse.json([{ id: 'written' }], { status: method === 'post' ? 201 : 200 })
  }
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(EVENTS, () => HttpResponse.json(rows)),
    table('coach_sessions', []),
    table('squad_players', []), // TRAK-139: the squad label for the WhatsApp message
    // TRAK-288: Games off unless a test turns it on: with it on, a new match asks its competition.
    rpc('feature_on', ({ p_feature }) => p_feature !== 'games'),
    // TRAK-286: no game plan, shared or not.
    table('game_plans', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
    http.post(EVENTS, write('post')),
    http.patch(EVENTS, write('patch')),
    http.delete(EVENTS, write('delete')),
    // TRAK-135: the app asks the server to send queued family emails.
    http.post(`${SUPABASE_URL}/functions/v1/send-event-emails`, () => {
      emailNudges++
      return HttpResponse.json({ accepted: true }, { status: 202 })
    }),
  )
}

const card = (title: string) => screen.getByText(title).closest('li') as HTMLElement
async function open() {
  renderApp('/coach/schedule')
  await screen.findByText('Finishing')
  // The switch is on: the "Coming soon" pill goes away.
  await waitFor(() => expect(screen.queryByRole('note', { name: 'This screen is coming soon' })).toBeNull())
}

// Picking through Arc's pickers takes a few seconds on a busy runner (TRAK-157).
describe('J8.4: the coach creates, edits and cancels events', { timeout: 20_000 }, () => {
  afterEach(() => { server.events.removeAllListeners(); vi.useRealTimers() })
  beforeEach(() => {
    // TRAK-230: today's 16:00–18:30 events are still to come, so they can be edited.
    atMorningToday()
    signInAs(COACH)
    fixtures()
  })

  it('publishes a draft', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Publish Finishing' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ method: 'patch', query: '?id=eq.draft-1&select=id', body: { published: true } })
    // TRAK-135 (16 Oct): publishing emails families too, so the app asks the server to send.
    await waitFor(() => expect(emailNudges).toBe(1))
  })

  it('cancels a published event: it stays, marked Cancelled, and nothing is deleted', async () => {
    await open()
    // A published event has no Delete: families have seen it.
    expect(endActions('vs Synthetic Rovers')).toEqual(['Cancel'])
    await chooseCardAction('vs Synthetic Rovers', 'Cancel')
    const sheet = screen.getByRole('dialog', { name: 'Cancel event' })
    await userEvent.type(within(sheet).getByLabelText('Reason (optional)'), 'Pitch waterlogged')
    rows = [DRAFT, { ...LIVE, status: 'cancelled', cancel_reason: 'Pitch waterlogged' }]
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel event' }))

    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({
      method: 'patch', query: '?id=eq.live-1&select=id', body: { status: 'cancelled', cancel_reason: 'Pitch waterlogged' },
    })
    expect(await within(card('vs Synthetic Rovers')).findByText('Cancelled')).toBeInTheDocument()
    expect(within(card('vs Synthetic Rovers')).getByText('Pitch waterlogged')).toBeInTheDocument()
    // A cancelled event can't be edited, published or cancelled again: its card opens its sheet (the title) and shares the cancellation.
    expect(within(card('vs Synthetic Rovers')).getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent?.trim()))
      .toEqual(['vs Synthetic Rovers', 'Share vs Synthetic Rovers'])
    expect(writes.some(w => w.method === 'delete')).toBe(false)
    // TRAK-135: and the families' cancellation email is sent.
    expect(emailNudges).toBe(1)
  })

  it('deletes only a draft nobody has seen', async () => {
    await open()
    await chooseCardAction('Finishing', 'Delete')
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ method: 'delete', query: '?id=eq.draft-1&select=id' })
    expect(emailNudges).toBe(0)
  })

  it('offers no AI import and never calls parse-schedule (G7)', async () => {
    await open()
    expect(screen.queryByRole('button', { name: /Read Schedule/i })).toBeNull()
    expect(screen.queryByText(/Import from text/i)).toBeNull()
    expect(requests.some(p => p.includes('parse-schedule'))).toBe(false)
  })

  it('reads past sessions with real coach_sessions columns only', async () => {
    // coach_sessions has no opponent column. Asking for one failed every load
    // with 42703, so the live screen said "Couldn't connect" (found 9 Oct).
    const types = readFileSync(`${process.cwd()}/src/integrations/supabase/types.ts`, 'utf8')
    const block = types.match(/\n {6}coach_sessions: \{\n {8}Row: \{\n([\s\S]*?)\n {8}\}/)![1]
    const real = new Set([...block.matchAll(/^\s+(\w+):/gm)].map(m => m[1]))
    let asked: string[] = []
    server.use(http.get(`${SUPABASE_URL}/rest/v1/coach_sessions`, ({ request }) => {
      asked = (new URL(request.url).searchParams.get('select') ?? '').split(',')
      const unknown = asked.filter(c => !real.has(c))
      if (unknown.length) {
        return HttpResponse.json({ code: '42703', message: `column coach_sessions.${unknown[0]} does not exist` }, { status: 400 })
      }
      return HttpResponse.json([{
        id: 's-1', coach_user_id: COACH.id, title: 'Recovery session', session_type: 'training',
        session_date: today, competition: null, venue: 'Gym', notes: null,
      }])
    }))
    await open()
    expect(await screen.findByText('Recovery session')).toBeInTheDocument()
    expect(screen.queryByText(/We couldn't load your events/)).toBeNull()
    expect(asked.length).toBeGreaterThan(0)
  })

  it('says the calendar failed to load instead of showing it empty', async () => {
    server.use(http.get(EVENTS, () => HttpResponse.json({ message: 'Synthetic failure' }, { status: 500 })))
    renderApp('/coach/schedule')
    expect(await screen.findByText(/We couldn't load your events/)).toBeInTheDocument()
  })
})

// TRAK-283 (Games 1/8): with Games on, a match just published offers its next step, the game plan.
describe('TRAK-283: a match just published offers its game plan', { timeout: 20_000 }, () => {
  afterEach(() => { server.events.removeAllListeners(); vi.useRealTimers() })
  beforeEach(() => {
    atMorningToday()
    // TRAK-288: Games on. The app keeps a switch's answer for 30 s, so the academy with Games is another coach's.
    signInAs({ id: 'coach-1-games' })
    fixtures()
    server.use(rpc('feature_on', () => true))
    rows = [DRAFT, row({ id: 'match-1', title: 'vs Parkview Athletic', event_type: 'match', opponent: 'Parkview Athletic',
      starts_at: toInstant(today, '20:00'), start_time: '20:00:00' })]
  })
  // By keyboard: a toast's button is reachable without a pointer (and jsdom has no pointer capture for Sonner's swipe).
  const takeNextStep = async () => {
    const button = await screen.findByRole('button', { name: 'Write the game plan' })
    button.focus()
    await userEvent.keyboard('{Enter}')
  }

  it("the list's Publish: Write the game plan opens the match's game page", async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Publish vs Parkview Athletic' }))
    expect(await screen.findByText('Published to the squad')).toBeInTheDocument()
    await takeNextStep()
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/coach/matches/match-1?tab=plan'))
  })

  it('a training gets the usual toast only', async () => {
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Publish Finishing' }))
    expect(await screen.findByText('Published to the squad')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Write the game plan' })).toBeNull()
  })

  it('so does a match where Games is off', async () => {
    // The app keeps a switch's answer for 30 s, so the academy without Games is another coach's.
    signInAs({ id: 'coach-1-no-games' })
    server.use(rpc('feature_on', ({ p_feature }) => p_feature === 'events'))
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Publish vs Parkview Athletic' }))
    expect(await screen.findByText('Published to the squad')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Write the game plan' })).toBeNull()
  })
})
