/**
 * TRAK-735 (player look 12/15): with the player look on, Profile is the shirt badge and who you are, the rows, the App's
 * theme and Who sees your Trak. TRAK-765: the rows take in Settings (Notifications, Account); no Settings row, no Sign out. Who sees lists the parent by name only when one is linked; with none,
 * the parent invite card shows above the rows and "Your parent" reads "Not connected". Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL } from '../../../../tests/msw/supabase'

let n = 0
let PLAYER = { id: 'player-735' }
const PLAN = {
  squad_player_id: 'squad-1', squad: 'U16', coach_name: 'Luis Enrique', time_zone: 'Asia/Dubai',
  starts_on: '2098-09-01', ends_on: '2099-06-30', eval_every: 'month', eval_day: 0, last_evaluation_on: null,
  position: 'Right wing', also_plays: [], roles: [], season_objectives: [], objectives: [], is_new: false, shared_at: '2098-09-01T10:00:00Z',
}

function backend({ parents }: { parents: Record<string, unknown>[] }) {
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
      const asked = new URL(request.url).searchParams.get('user_id') ?? ''
      if (asked.includes(PLAYER.id)) return HttpResponse.json({ id: 'p', user_id: PLAYER.id, role: 'player', full_name: 'Lamine Yamal' })
      return HttpResponse.json([{ user_id: 'coach-1', full_name: 'Luis Enrique' }, { user_id: 'parent-1', full_name: 'Sheila Ebana' }])
    }),
    table('player_details', [{ shirt_number: 19 }]),
    table('squad_players', [{ id: 'squad-1', coach_user_id: 'coach-1', linked_player_id: PLAYER.id, age_group: 'U16', status: 'active', shirt_number: 10 }]),
    table('player_parent_links', parents),
    table('notification_settings', []), table('game_review_for_family', []), table('game_for_family', []), table('game_for_player', []),
    rpcRows('child_events', []),
    rpcRows('season_plan_for_player', [PLAN]),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpcRows('my_calendar_link', [{ created_at: '2098-09-02T10:00:00Z', last_fetched_at: null }]),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(String(p_feature))),
  )
}

beforeEach(() => {
  localStorage.clear()
  PLAYER = { id: `player-735-${++n}` }
  signInAs(PLAYER)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen', 'trak-pine') })

const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('TRAK-735: Profile in the player look', () => {
  it('a parent linked: Who sees your Trak lists You, the coach and the parent by name, each with what they see (TRAK-756)', async () => {
    backend({ parents: [{ parent_user_id: 'parent-1' }] })
    renderApp('/player/profile')
    const who = await screen.findByRole('region', { name: 'Who can see your Trak' }, { timeout: 8000 })
    await within(who).findByText('Sheila Ebana')
    expect(within(who).getAllByRole('listitem').map(row => row.textContent)).toEqual([
      'YouEverything your coaches share with you', 'Your coachesWhat they write about you, and your repliesLuis Enrique',
      'Your parentYour reports, objectives, events and attendanceSheila Ebana', 'Your teammatesThe line-up and what the squad is working on',
    ])
    expect(screen.queryByRole('region', { name: 'Parent invitations' })).toBeNull()

    // You: the roster's shirt number, then name, position and squad, academy, coach and season. Read only.
    const you = screen.getByRole('region', { name: 'You' })
    expect(within(you).getByText('Right wing, U16')).toBeInTheDocument()
    expect(within(you).getByText(/^Crescent Park, Coach Luis Enrique, /)).toBeInTheDocument()
    expect(document.querySelector('[data-shirt="10"]')).not.toBeNull()
    expect(screen.queryByRole('button', { name: /Shirt number/ })).toBeNull()

    // The six rows, each with its state on the right (TRAK-765).
    const list = screen.getByRole('navigation', { name: 'Profile' })
    await within(list).findByText('In your calendar')
    await within(list).findByText('On')
    expect(within(list).getAllByRole('listitem').map(row => row.textContent)).toEqual([
      'CalendarIn your calendar', 'LanguageEnglish', 'NotificationsOn', 'Your parentLinked', 'How Trak works', 'Account',
    ])
    expect(within(list).getByRole('link', { name: /Calendar/ })).toHaveAttribute('href', '/player/profile/calendar')
    expect(within(list).getByRole('link', { name: /Language/ })).toHaveAttribute('href', '/player/profile/language')
    expect(within(list).getByRole('link', { name: /Notifications/ })).toHaveAttribute('href', '/player/profile/notifications')
    expect(within(list).getByRole('link', { name: /Account/ })).toHaveAttribute('href', '/player/profile/account')

    // The App's theme, then Who sees your Trak last; no Settings row and no Sign out button (TRAK-765).
    const theme = screen.getByRole('radiogroup', { name: 'Application theme' })
    expect(before(list, theme) && before(theme, who)).toBe(true)
    expect(screen.queryByRole('link', { name: 'Settings' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
  }, 15_000)

  it('no parent linked: no parent in Who sees your Trak, the invite card above the rows, "Not connected"', async () => {
    backend({ parents: [] })
    renderApp('/player/profile')
    const who = await screen.findByRole('region', { name: 'Who can see your Trak' }, { timeout: 8000 })
    await within(who).findByText('Luis Enrique')
    expect(within(who).getAllByRole('listitem').map(row => row.textContent)).toEqual([
      'YouEverything your coaches share with you', 'Your coachesWhat they write about you, and your repliesLuis Enrique',
      'Your teammatesThe line-up and what the squad is working on',
    ])
    const list = screen.getByRole('navigation', { name: 'Profile' })
    expect(await within(list).findByText('Not connected')).toBeInTheDocument()
    expect(before(await screen.findByRole('region', { name: 'Parent invitations' }), list)).toBe(true)
  }, 15_000)
})
