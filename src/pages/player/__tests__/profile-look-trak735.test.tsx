/**
 * TRAK-735 (player look 12/15), TRAK-992 (one Settings design): the player's Settings is their card (the shirt badge
 * and who they are), then the rows, each with what it is set to. Who can see your Trak is part of How Trak works, and
 * lists the parent by name only when one is linked; with none, the parent invite card shows above the rows and "Your
 * parent" reads "Not connected". The card names the coach, and never says "Linked" in a name's place. Test people are
 * footballers.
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

function backend({ parents, plan = PLAN as typeof PLAN | null, coachHidden = false }: { parents: Record<string, unknown>[]; plan?: typeof PLAN | null; coachHidden?: boolean }) {
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
      const asked = new URL(request.url).searchParams.get('user_id') ?? ''
      if (asked.includes(PLAYER.id)) return HttpResponse.json({ id: 'p', user_id: PLAYER.id, role: 'player', full_name: 'Lamine Yamal' })
      // The access rules can hide a coach's name from a player.
      return HttpResponse.json([...(coachHidden ? [] : [{ user_id: 'coach-1', full_name: 'Luis Enrique' }]), { user_id: 'parent-1', full_name: 'Sheila Ebana' }])
    }),
    table('player_details', [{ shirt_number: 19 }]),
    table('squad_players', [{ id: 'squad-1', coach_user_id: 'coach-1', linked_player_id: PLAYER.id, age_group: 'U16', status: 'active', shirt_number: 10 }]),
    table('player_parent_links', parents),
    table('notification_settings', []), table('game_review_for_family', []), table('game_for_family', []), table('game_for_player', []),
    rpcRows('child_events', []),
    rpcRows('season_plan_for_player', plan ? [plan] : []),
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

const WHO_ROWS = ['YouEverything your coaches share with you', 'Your coachesWhat they write about you, and your repliesLuis Enrique',
  'Your parentYour reports, objectives, events and attendanceSheila Ebana', 'Your teammatesThe line-up and what the squad is working on']

describe("TRAK-735, TRAK-992: a player's Settings", () => {
  it('a parent linked: the card, then the rows in the one order, each with what it is set to', async () => {
    backend({ parents: [{ parent_user_id: 'parent-1' }] })
    renderApp('/player/profile')
    const list = await screen.findByRole('navigation', { name: 'Settings' }, { timeout: 8000 })
    await within(list).findByText('In your calendar')
    await within(list).findByText('On')
    await within(list).findByText('Linked')
    expect(within(list).getAllByRole('listitem').map(row => row.textContent)).toEqual([
      'Your details', 'Your parentLinked', 'AppearanceTrak, Light', 'LanguageEnglish', 'NotificationsOn', 'CalendarIn your calendar', 'How Trak works', 'Account',
    ])
    for (const [name, row] of [['Your details', 'details'], ['Appearance', 'appearance'], ['Language', 'language'], ['Notifications', 'notifications'], ['Calendar', 'calendar'], ['Account', 'account']]) {
      expect(within(list).getByRole('link', { name: new RegExp(name) })).toHaveAttribute('href', `/player/profile/${row}`)
    }
    expect(within(list).getByRole('link', { name: 'How Trak works' })).toHaveAttribute('href', '/how-it-works')
    // Your parent only says something: it opens nothing.
    expect(within(list).queryByRole('link', { name: /Your parent/ })).toBeNull()

    // The card: the roster's shirt number (it opens My card), then name, position and squad, academy, coach and season.
    expect(screen.getByRole('link', { name: 'My card' })).toHaveAttribute('href', '/player/card')
    expect(document.querySelector('[data-shirt="10"]')).not.toBeNull()
    expect(screen.getByText('Right wing, U16')).toBeInTheDocument()
    expect(await screen.findByText(/^Crescent Park, Coach Luis Enrique, /)).toBeInTheDocument()

    // Nothing else on the page: no invite card, no Who can see, no Sign out.
    expect(screen.queryByRole('region', { name: 'Parent invitations' })).toBeNull()
    expect(screen.queryByText('Who can see your Trak')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
  }, 15_000)

  it('Your details: name, position and squad read only; a shirt number from the coach has no pencil', async () => {
    backend({ parents: [{ parent_user_id: 'parent-1' }] })
    renderApp('/player/profile/details')
    expect(await screen.findByText('10, from your coach', undefined, { timeout: 8000 })).toBeInTheDocument()
    for (const value of ['Lamine Yamal', 'Right wing', 'U16']) expect(screen.getByText(value)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Shirt number/ })).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  }, 15_000)

  it('no parent linked: the invite card above the rows, "Not connected"', async () => {
    backend({ parents: [] })
    renderApp('/player/profile')
    const list = await screen.findByRole('navigation', { name: 'Settings' }, { timeout: 8000 })
    expect(await within(list).findByText('Not connected')).toBeInTheDocument()
    expect(before(await screen.findByRole('region', { name: 'Parent invitations' }), list)).toBe(true)
  }, 15_000)

  it("a coach's name the access rules hide: the card takes it from the shared season plan, and never says Linked", async () => {
    backend({ parents: [], coachHidden: true })
    renderApp('/player/profile')
    expect(await screen.findByText(/^Crescent Park, Coach Luis Enrique, /, undefined, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText(/Linked/)).toBeNull()
  }, 15_000)

  it('a hidden coach name and no plan shared: the card leaves the coach out', async () => {
    backend({ parents: [], coachHidden: true, plan: null })
    renderApp('/player/profile')
    await screen.findByRole('navigation', { name: 'Settings' }, { timeout: 8000 })
    expect(await screen.findByText('Crescent Park')).toBeInTheDocument()
    expect(screen.queryByText(/Coach/)).toBeNull()
    expect(screen.queryByText(/Linked/)).toBeNull()
  }, 15_000)

  it('How Trak works starts with Who can see your Trak: You, the coach and the parent by name, each with what they see (TRAK-756)', async () => {
    backend({ parents: [{ parent_user_id: 'parent-1' }] })
    renderApp('/how-it-works')
    // The page's frame arrives with the player's sign-in, so the section is read once its names are in.
    await screen.findByText('Sheila Ebana', undefined, { timeout: 8000 })
    const who = screen.getByRole('region', { name: 'Who can see your Trak' })
    expect(within(who).getAllByRole('listitem').map(row => row.textContent)).toEqual(WHO_ROWS)
    expect(before(who, screen.getByRole('heading', { name: 'The idea' }))).toBe(true)
  }, 15_000)

  it('Who can see your Trak with no parent linked has no parent row; a coach whose name is hidden keeps the row, without a name', async () => {
    backend({ parents: [], coachHidden: true, plan: null })
    renderApp('/how-it-works')
    await screen.findByText('Your teammates', undefined, { timeout: 8000 })
    await screen.findByText('Your coaches')
    const alone = screen.getByRole('region', { name: 'Who can see your Trak' })
    expect(within(alone).getAllByRole('listitem').map(row => row.textContent)).toEqual([WHO_ROWS[0], 'Your coachesWhat they write about you, and your replies', WHO_ROWS[3]])
  }, 15_000)
})
