/**
 * TRAK-765 (Imad, 5 Dec): in the player look, Profile takes in Settings. Calendar, Language, Notifications and Account
 * each open a page of Profile's own (/player/profile/<page>), and a player's /settings goes to Profile. A child's
 * username login has no Notifications. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL } from '../../../../tests/msw/supabase'

let n = 0
let PLAYER: { id: string; email?: string } = { id: 'player-765' }

function backend({ reminders = [] as Record<string, unknown>[] } = {}) {
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
      const asked = new URL(request.url).searchParams.get('user_id') ?? ''
      if (asked.includes(PLAYER.id)) return HttpResponse.json({ id: 'p', user_id: PLAYER.id, role: 'player', full_name: 'Pedri González' })
      return HttpResponse.json([{ user_id: 'coach-1', full_name: 'Luis Enrique' }])
    }),
    table('player_details', [{ shirt_number: 8 }]),
    table('squad_players', [{ id: 'squad-1', coach_user_id: 'coach-1', linked_player_id: PLAYER.id, age_group: 'U16', status: 'active', shirt_number: 8 }]),
    table('player_parent_links', [{ parent_user_id: 'parent-1' }]),
    table('notification_settings', reminders), table('game_review_for_family', []), table('game_for_family', []), table('game_for_player', []),
    rpcRows('child_events', []),
    rpcRows('season_plan_for_player', []),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpcRows('my_calendar_link', [{ created_at: '2098-09-02T10:00:00Z', last_fetched_at: null }]),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(String(p_feature))),
  )
}

beforeEach(() => {
  localStorage.clear()
  PLAYER = { id: `player-765-${++n}` }
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const at = () => window.location.pathname + window.location.hash

describe('TRAK-765: Profile takes in Settings', () => {
  it('Account: the email, Send reset email, This phone with Sign out, Leave Trak with Delete my account', async () => {
    signInAs(PLAYER)
    backend()
    renderApp('/player/profile/account')
    await screen.findByText(`${PLAYER.id}@example.test`, undefined, { timeout: 8000 })
    const rows = screen.getAllByRole('listitem')
    expect(rows.map(row => row.textContent)).toEqual(expect.arrayContaining([
      `Email${PLAYER.id}@example.test`, 'PasswordSend reset email', 'This phoneSign out', 'Leave TrakDelete my account',
    ]))
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeInTheDocument()
  }, 15_000)

  it('Language: English and Ελληνικά as two choices with a tick on the chosen one', async () => {
    signInAs(PLAYER)
    backend()
    renderApp('/player/profile/language')
    const choices = await screen.findByRole('radiogroup', { name: 'Language' }, { timeout: 8000 })
    const [english, greek] = within(choices).getAllByRole('radio')
    expect(english).toHaveTextContent('English')
    expect(english).toHaveAttribute('aria-checked', 'true')
    expect(greek).toHaveTextContent('Ελληνικά')
    expect(greek).toHaveAttribute('aria-checked', 'false')
  }, 15_000)

  it('Notifications: the reminders switch, as saved, with its one short line', async () => {
    signInAs(PLAYER)
    backend({ reminders: [{ event_reminders: false }] })
    renderApp('/player/profile/notifications')
    const toggle = await screen.findByRole('switch', { name: 'Event reminders' }, { timeout: 8000 })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByText('An email 2 days before each event')).toBeInTheDocument()
  }, 15_000)

  it('Calendar: the status, the add buttons and Get a new link as a row', async () => {
    signInAs(PLAYER)
    backend()
    renderApp('/player/profile/calendar')
    expect(await screen.findByText('Get a new link', undefined, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByText('Calendars you added before stop updating')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New link' })).toBeInTheDocument()
  }, 15_000)

  it("a player's /settings#calendar opens Profile › Calendar, and /settings opens Profile", async () => {
    signInAs(PLAYER)
    backend()
    renderApp('/settings#calendar')
    await screen.findByText('Get a new link', undefined, { timeout: 8000 })
    expect(at()).toBe('/player/profile/calendar')
    cleanup()
    renderApp('/settings')
    await screen.findByRole('navigation', { name: 'Profile' }, { timeout: 8000 })
    expect(at()).toBe('/player/profile')
  }, 20_000)

  it("a child's username login: no Notifications row, and its page leads back to Profile", async () => {
    PLAYER = { ...PLAYER, email: `pedri8@child.trakfootball.com` }
    signInAs(PLAYER)
    backend()
    renderApp('/player/profile/notifications')
    const list = await screen.findByRole('navigation', { name: 'Profile' }, { timeout: 8000 })
    expect(at()).toBe('/player/profile')
    await within(list).findByText('English')
    expect(within(list).queryByRole('link', { name: /Notifications/ })).toBeNull()
    expect(within(list).getByRole('link', { name: /Account/ })).toBeInTheDocument()
  }, 15_000)

  it('Profile › Account › Sign out signs the player out', async () => {
    const user = userEvent.setup()
    signInAs(PLAYER)
    backend()
    let signedOut = false
    server.use(http.post(`${SUPABASE_URL}/auth/v1/logout`, () => { signedOut = true; return new HttpResponse(null, { status: 204 }) }))
    renderApp('/player/profile/account')
    await user.click(await screen.findByRole('button', { name: 'Sign out' }, { timeout: 8000 }))
    await vi.waitFor(() => expect(signedOut).toBe(true), { timeout: 5000 })
  }, 15_000)
})
