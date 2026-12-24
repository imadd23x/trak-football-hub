/**
 * TRAK-728 (Player look 5/15, index TRAK-723): with player_frame on, Events reads like a fixture list.
 * Coming up as one list, each event in the shared row (TRAK-989): the day, the start in kit lettering, the name (a match:
 * "vs" the opponent) and the place, then the player's place in a match and their answer: Can't make it while they are
 * going, or "You can't make it" with the reason and Undo. Below the consent age the answer has no buttons.
 * A cancelled event is struck through, says Cancelled, and has no answer. The month has its key; "In your calendar" is
 * the foot row. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'
import { EventRow } from '../EventRow'
import type { PlayerEvent } from '@/lib/player-events'
import { weekdayDayMonth } from '@/lib/squad/format'

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const event = (id: string, days: number, title: string | null, over: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date: inDays(days), start_time: '17:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2', ...over })
const EVENTS = [
  event('ev-1', 1, 'Crossing and finishing'),
  event('ev-2', 2, null, { event_type: 'match', opponent: 'Harbour Athletic', home_away: 'away', start_time: '16:00:00', meet_time: '15:00:00' }),
  event('ev-3', 2, 'Recovery'),
  event('ev-4', 4, 'Small-sided games'),
]

let age = 16
let undone: unknown[] = []
let n = 0
beforeEach(() => {
  age = 16
  undone = []
  const me = { id: `player-728-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', shirt_number: 19 }]),
    table('squad_players', [{ id: 'sq-728', coach_user_id: 'coach-728', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', []), table('game_review_for_family', []),
    table('game_for_player', []), table('report_for_player', []),
    table('game_for_family', [{ event_id: 'ev-2', role: 'starter', squad_player_id: 'sq-728' }]),
    table('game_lineup_for_players', [{ event_id: 'ev-2', slot: 3, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-728', name: 'Lamine Yamal' }]),
    table('event_absences', [{ event_id: 'ev-4', reason: 'school' }]),
    rpcRows('child_events', EVENTS),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null, age, consent_age: 14 })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
    rpc('undo_cant_make_it', body => { undone.push(body); return null }),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

// The look's switch is read after the first draw: wait for its rows before taking the region.
const coming = async () => { await screen.findAllByRole('article', {}, { timeout: 8000 }); return screen.getByRole('region', { name: 'Coming up' }) }
const row = (name: string | RegExp) => screen.findByRole('article', { name }, { timeout: 8000 })

describe('TRAK-728: Events in the player look', () => {
  it('Coming up: one list, the day in each row, each opening its pop-up', async () => {
    renderApp('/player/events')
    const list = await coming()
    // TRAK-989: one list, soonest first, the day in each row (it had a heading per day).
    const rows = within(list).getAllByRole('article')
    expect(rows.map(a => within(a).getByRole('link').getAttribute('href'))).toEqual(['ev-1', 'ev-2', 'ev-3', 'ev-4'].map(id => `/player/events/${id}`))
    for (const [i, days] of [1, 2, 2, 4].entries()) expect(rows[i]).toHaveTextContent(weekdayDayMonth(inDays(days)))
    const training = await row('Crossing and finishing')
    expect(within(training).getByText('17:30')).toHaveClass('font-kit')
    expect(within(training).getByText('Pitch 2')).toBeInTheDocument()
    expect(within(training).getByRole('link').getAttribute('href')).toBe('/player/events/ev-1')
  }, 20_000)

  it('a match: "vs" the opponent, the place, and where you start', async () => {
    renderApp('/player/events')
    const match = await row('vs Harbour Athletic')
    expect(within(match).getByText('Pitch 2')).toBeInTheDocument()
    const place = await within(match).findByText("You're starting, defender")
    // TRAK-967 (Mist): a starter's place is a good pill.
    expect(place.closest('[data-status]')).toHaveAttribute('data-status', 'good')
  }, 20_000)

  it("the answer: Can't make it while you're going; You can't make it, school, with Undo, which takes it back", async () => {
    renderApp('/player/events')
    const going = await row('Crossing and finishing')
    expect(await within(going).findByRole('button', { name: "Can't make it" })).toBeInTheDocument()
    expect(within(going).queryByText("You're going")).toBeNull()
    const away = await row('Small-sided games')
    expect(await within(away).findByText("You can't make it, school")).toBeInTheDocument()
    fireEvent.click(within(away).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(undone).toEqual([{ p_event_id: 'ev-4', p_child: expect.any(String) }]))
  }, 20_000)

  it('below the consent age: the answer without its buttons', async () => {
    age = 12
    renderApp('/player/events')
    const going = await row('Crossing and finishing')
    expect(await within(going).findByText("You're going")).toBeInTheDocument()
    const away = await row('Small-sided games')
    expect(await within(away).findByText("You can't make it, school")).toBeInTheDocument()
    expect(within(await coming()).queryByRole('button', { name: /Can't make it|Undo/ })).toBeNull()
  }, 20_000)

  it('"In your calendar" opens the calendar setting; no month (TRAK-763)', async () => {
    renderApp('/player/events')
    await coming()
    expect(screen.getByRole('link', { name: 'In your calendar' }).getAttribute('href')).toBe('/player/profile/calendar')
    expect(screen.queryByRole('region', { name: 'Month' })).toBeNull()
  }, 20_000)
})

describe('TRAK-728: a cancelled event', () => {
  it('is struck through, says Cancelled, and has no answer', () => {
    const cancelled: PlayerEvent = { id: 'ev-x', kind: 'training', title: 'Rondos', date: inDays(1), time: '17:30', meetTime: null,
      venue: 'Pitch 2', kit: null, opponent: null, homeAway: null, status: 'cancelled', cancelReason: null, sequence: 2,
      updatedAt: null, familyNote: null }
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>
      <EventRow event={cancelled} to="/player/events/ev-x" childId="me" self absence={null} />
    </MemoryRouter></QueryClientProvider>)
    expect(screen.getByText('Rondos')).toHaveClass('line-through')
    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.queryByText("You're going")).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
