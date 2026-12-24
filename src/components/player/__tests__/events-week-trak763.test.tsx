/**
 * TRAK-763 (Imad, 5 Dec; reverses TRAK-740 in the look): with player_frame on (the look always is since TRAK-856), Events opens with the
 * week picker (This week, its days and key, today chosen, today's events as rows with the player's answer), then Coming
 * up from tomorrow on, so today's events show once, then "In your calendar". No month.
 * Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const event = (id: string, days: number, title: string, over: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date: inDays(days), start_time: '23:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2', ...over })
const EVENTS = [event('ev-today', 0, 'Transition games'), event('ev-tomorrow', 1, 'Crossing and finishing', { start_time: '17:30:00' })]

let n = 0
beforeEach(() => {
  const me = { id: `player-763-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', shirt_number: 19 }]),
    table('squad_players', [{ id: 'sq-763', coach_user_id: 'coach-763', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', []), table('game_review_for_family', []),
    table('game_for_player', []), table('report_for_player', []), table('game_for_family', []),
    table('game_lineup_for_players', []), table('event_absences', []),
    rpcRows('child_events', EVENTS),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null, age: 16, consent_age: 14 })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const after = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('TRAK-763: Events in the look', () => {
  it('the week picker first, then Coming up, then In your calendar; no month', async () => {
    renderApp('/player/events')
    const week = await screen.findByRole('heading', { name: 'This week' }, { timeout: 8000 })
    const coming = await screen.findByRole('region', { name: 'Coming up' }, { timeout: 8000 })
    const calendar = screen.getByRole('link', { name: 'In your calendar' })
    expect(after(week, coming)).toBe(true)
    expect(after(coming, calendar)).toBe(true)
    expect(screen.queryByRole('region', { name: 'Month' })).toBeNull()
  }, 20_000)

  it("today is chosen: today's event is a row in the week picker with your answer, and not again in Coming up", async () => {
    renderApp('/player/events')
    const week = await screen.findByRole('heading', { name: 'This week' }, { timeout: 8000 })
    const weekPart = week.closest('section')!
    const tonight = await within(weekPart as HTMLElement).findByRole('article', { name: 'Transition games' }, { timeout: 8000 })
    expect(await within(tonight).findByRole('button', { name: "Can't make it" })).toBeInTheDocument()
    expect(within(tonight).getByRole('link').getAttribute('href')).toBe('/player/events/ev-today')
    const coming = await screen.findByRole('region', { name: 'Coming up' })
    await within(coming).findByRole('article', { name: 'Crossing and finishing' }, { timeout: 8000 })
    expect(within(coming).queryByRole('article', { name: 'Transition games' })).toBeNull()
  }, 20_000)
})
