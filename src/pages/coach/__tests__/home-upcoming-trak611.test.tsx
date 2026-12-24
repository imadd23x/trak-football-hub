/**
 * TRAK-611 (New Home 5/8, spec TRAK-606): Upcoming, in the week strip's place on Home. Every training and match from
 * tomorrow to 7 days ahead. TRAK-922: one list, Next 7 days, each row a link to its event with its status in words:
 * No plan, Draft, Ready, or "In To-do" when the step is in today's list. Test people are named after footballers. The academy's
 * days are Dubai's (UTC+4); now is Wed 4 Nov at midday.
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
let n = 0
let COACH = { id: 'coach-304' }

function event(id: string, type: 'training' | 'match', starts: string, over: Record<string, unknown> = {}) {
  const start = at(starts)
  return {
    id, coach_user_id: COACH.id, squad: 'U16', title: `Training ${id}`, event_type: type, published: true, status: 'scheduled',
    starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 90 * 60_000).toISOString(),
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
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  COACH = { id: `coach-304-${++n}` }
  signInAs(COACH)
})
afterEach(() => { vi.useRealTimers(); cleanup(); forgetScreens(); localStorage.clear() })

// TRAK-922: Next 7 days, one list; each row is a link to its event, its status in words.
const week = async () => screen.findByRole('region', { name: 'Next 7 days' }, { timeout: 5000 })
const rowOf = async (text: string | RegExp) => (await within(await week()).findByText(text, {}, { timeout: 5000 })).closest('li')!

describe('TRAK-611: Next 7 days on coach Home', { timeout: 20_000 }, () => {
  it('tomorrow to 7 days ahead in time order, each saying No plan, Ready or Draft; not today, not further', async () => {
    home({ events: [
      event('today', 'training', '2026-11-04T16:00', { title: 'Today session' }),
      event('thu', 'training', '2026-11-05T14:00', { title: 'Finishing' }),
      event('fri', 'training', '2026-11-06T14:00', { title: 'Pressing' }),
      event('sat', 'match', '2026-11-07T10:00', { title: 'League', opponent: 'Parkview Athletic' }),
      event('far', 'training', '2026-11-13T14:00', { title: 'Too far' }),
    ], practices: [practice('fri', 1, 'Rondos 4v1', 15), practice('today', 1, 'Rondos 4v1', 15)],
      gamePlans: [{ event_id: 'sat', formation: '4-3-3', format: 11, goals: [], updated_at: '2026-11-03T10:00:00Z' }] })
    renderApp('/coach/home')
    // TRAK-966 (Mist): No plan waits on the coach with no mark (Imad, 22 Dec); Ready ticks; Draft waits with its bar.
    const pill = async (row: string, word: string) => within(await rowOf(row)).getByText(word).closest('[data-status]')!
    const noPlan = await pill('Finishing', 'No plan')
    expect(noPlan.getAttribute('data-status')).toBe('needs')
    expect(noPlan.querySelector('[data-mark]')).toBeNull()
    expect((await pill('Pressing', 'Ready')).querySelector('[data-mark="tick"]')).not.toBeNull()
    expect((await pill('vs Parkview Athletic', 'Draft')).querySelector('[data-mark="bar"]')).not.toBeNull()
    const rows = within(await week()).getAllByRole('listitem')
    expect(rows.map(li => li.textContent)).toEqual([expect.stringContaining('Finishing'), expect.stringContaining('Pressing'), expect.stringContaining('Parkview Athletic')])
    // No button in a row: the whole row opens the event.
    expect(within(await week()).queryByRole('button')).toBeNull()
    expect(within(await rowOf('Finishing')).getByRole('link')).toHaveAttribute('href', '/coach/training/thu')
    expect(within(await rowOf('vs Parkview Athletic')).getByRole('link')).toHaveAttribute('href', '/coach/matches/sat')
    expect(within(await week()).getByRole('link', { name: /^All events/ })).toHaveAttribute('href', '/coach/schedule')
  })

  it("a step already in today's To-do says In To-do", async () => {
    // A day with no events: Thursday's plan is a to-do, so the row points there.
    home({ events: [event('thu', 'training', '2026-11-05T14:00', { title: 'Finishing' })] })
    renderApp('/coach/home')
    expect(within(await rowOf('Finishing')).getByText('In To-do')).toBeInTheDocument()
  })

  it('an empty week says so; the week strip has left Home', async () => {
    home({ events: [] })
    renderApp('/coach/home')
    expect(await within(await week()).findByText('Nothing in the next 7 days.', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'This week' })).toBeNull()
  })

  it('a planned training still a draft says Draft, not Ready', async () => {
    home({ events: [event('fri', 'training', '2026-11-06T14:00', { title: 'Pressing', published: false })], practices: [practice('fri', 1, 'Rondos 4v1', 15)] })
    renderApp('/coach/home')
    const row = await rowOf('Pressing')
    expect(within(row).getByText('Draft')).toBeInTheDocument()
    expect(within(row).queryByText('Ready')).toBeNull()
  })

  it('with Training off, a training is listed with no word about a plan, and opens its event page', async () => {
    home({ events: [event('fri', 'training', '2026-11-06T14:00', { title: 'Pressing' })], features: ['events'] })
    renderApp('/coach/home')
    const row = await rowOf('Pressing')
    for (const word of ['Ready', 'No plan', 'Draft']) expect(within(row).queryByText(word)).toBeNull()
    expect(within(row).getByRole('link').getAttribute('href')).not.toContain('/coach/training/')
  })

  it('with Matches off, a match is not listed', async () => {
    home({ events: [event('sat', 'match', '2026-11-07T10:00', { title: 'League', opponent: 'Parkview Athletic' }),
      event('fri', 'training', '2026-11-06T14:00', { title: 'Pressing' })], features: ['events', 'training'] })
    renderApp('/coach/home')
    await rowOf('Pressing')
    expect(within(await week()).queryByText(/Parkview Athletic/)).toBeNull()
  })
})
