import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'
import { BARLESS, placeOf } from '@/lib/coach-places'

/**
 * TRAK-259 (Imad, 22 Oct): the coach's frame. Phone: a glass tab bar (Home,
 * Squad, then Matches and Training where their switches are on) with the "+" at
 * its right; on Home the avatar (top left) opens the side menu, and the calendar
 * sits beside the bell. Laptop: the sidebar (the club, Home, Calendar, Squad,
 * Settings, the coach) and "+ Create" at the top right. Feedback and Profile left
 * the nav, not the app. TRAK-783: the old Library that stood in Training's place
 * where Training is off is gone.
 * TRAK-305: a coach with two squads picks All or one: in the sidebar on a laptop,
 * in the side menu on a phone (TRAK-376); the sidebar has no squad rows.
 */

const COACH = { id: 'coach-frame' }
const LOGO = 'data:image/jpeg;base64,/9j/synthetic'
const realMatchMedia = window.matchMedia
function screenIs(laptop: boolean) {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
  // jsdom lays nothing out, so every width reads 0 and the sidebar folds to its rail (under 760 px) whenever it measures.
  // A laptop's frame is wide; on CI the fold landed before the squad rows were tapped (#439).
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(laptop ? 1440 : 390)
}

beforeEach(() => {
  signInAs(COACH)
  server.use(
    // TRAK-355: who the coach is watching; no one.
    table('player_watches', []),
    // TRAK-361: under All, Home's card reads each squad's plan.
    table('season_plans', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U14', organization_id: 'org-1' }]),
    // Imad, 24 Oct: the academy has a logo; the coach's identity is cached across these tests, so every one sees it.
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: LOGO }]),
    table('coach_calendar_events', []),
    table('coach_sessions', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U14', status: 'active' },
      { id: 'sp-2', coach_user_id: COACH.id, player_name: 'Theodoros Zagorakis', age_group: 'U16', status: 'active' },
    ]),
    table('session_attendance', []),
    table('event_absences', []),
    // Events on; Games (TRAK-283) off unless a test switches it on.
    rpc('feature_on', ({ p_feature }) => p_feature === 'events'),
    // TRAK-286: no game plan, shared or not.
    table('game_plans', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
  )
})
afterEach(() => { window.matchMedia = realMatchMedia; vi.restoreAllMocks() })

describe('TRAK-259: the coach\'s frame', { timeout: 20_000 }, () => {
  it('on a phone: Home and Squad in the glass tab bar (Training off), with the "+" beside them', async () => {
    screenIs(false)
    renderApp('/coach/home')
    const tabs = await screen.findByRole('tablist', { name: 'Coach' })
    expect(within(tabs).getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Home', 'Squad'])
    expect(within(tabs).getByRole('tab', { name: 'Home' })).toHaveAttribute('aria-selected', 'true')
    const nav = tabs.closest('nav')!
    expect(within(nav).getByRole('button', { name: 'Create' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Feedback|Profile|Calendar|Events/ })).toBeNull()
  })

  it('on a phone: Home\'s avatar opens the side menu; the calendar sits beside the bell', async () => {
    screenIs(false)
    renderApp('/coach/home')
    const header = (await screen.findByRole('button', { name: 'Open menu' })).closest('header')!
    expect(within(header).getByRole('link', { name: 'Events' })).toHaveAttribute('href', '/coach/schedule') // TRAK-255; TRAK-449: Events
    expect(within(header).getByRole('button', { name: /^Alerts/ })).toBeInTheDocument()

    await userEvent.click(within(header).getByRole('button', { name: 'Open menu' }))
    const menu = await screen.findByRole('dialog', { name: 'Menu' })
    expect(await within(menu).findByText('Rehearsal FC')).toBeInTheDocument()
    // TRAK-376: the menu also holds the squad picker ("Squad: All squads…"), so each row is matched whole.
    for (const row of ['Home', 'Events', 'Squad', 'Settings']) {
      expect(within(menu).getByRole('button', { name: new RegExp(`^${row}(,|$)`) })).toBeInTheDocument()
    }
    expect(within(menu).queryByRole('button', { name: 'U16' })).toBeNull()
    expect(within(menu).getByText('Otto Rehhagel')).toBeInTheDocument()
    expect(within(menu).getByText('Head Coach')).toBeInTheDocument()

    await userEvent.click(within(menu).getByRole('button', { name: 'Settings' }))
    await waitFor(() => expect(window.location.pathname).toBe('/settings'))
  })

  it('TRAK-376 (Imad, 5 Nov): on a phone the squad picker is in the side menu, not on the page', async () => {
    screenIs(false)
    renderApp('/coach/home')
    await userEvent.click(await screen.findByRole('button', { name: 'Open menu' }))
    const menu = await screen.findByRole('dialog', { name: 'Menu' })
    const trigger = () => within(menu).getByRole('button', { name: /^Squad: / })
    await waitFor(() => expect(trigger()).toHaveAccessibleName('Squad: All squads. 2 players'), { timeout: 5000 })
    await userEvent.click(trigger())
    await userEvent.click(within(await within(menu).findByRole('listbox')).getByRole('option', { name: /^U16/ }))
    await waitFor(() => expect(trigger()).toHaveAccessibleName('Squad: U16. 1 player'), { timeout: 5000 })
    // The pick is kept on this device: back to All, so later tests start there.
    await userEvent.click(trigger())
    await userEvent.click(within(await within(menu).findByRole('listbox')).getByRole('option', { name: /^All squads/ }))
    await waitFor(() => expect(trigger()).toHaveAccessibleName('Squad: All squads. 2 players'), { timeout: 5000 })
    await userEvent.click(within(menu).getByRole('button', { name: 'Close menu' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu' })).toBeNull())
    // Nothing on the page itself.
    expect(screen.queryByRole('button', { name: /^Squad: / })).toBeNull()
  })

  it('TRAK-376: on a phone Squad, Matches and Events have the avatar that opens the menu too', async () => {
    screenIs(false)
    server.use(rpc('feature_on', ({ p_feature }) => p_feature === 'events' || p_feature === 'games'))
    for (const path of ['/coach/squad', '/coach/matches', '/coach/schedule']) {
      renderApp(path)
      await userEvent.click(await screen.findByRole('button', { name: 'Open menu' }, { timeout: 5000 }))
      expect(await screen.findByRole('dialog', { name: 'Menu' })).toBeInTheDocument()
      cleanup()
    }
  })

  // TRAK-982 (23 Dec): an opened page has the chevron with the name of the page it returns to, and no avatar. It replaces
  // TRAK-433 (Imad, 16 Nov), which gave the inner Training pages the avatar too.
  // TRAK-935: My drills' page is gone (it opens Saved drills on the Drills page, as drills/all opens Drills).
  const TRAINING_INNER = ['/coach/training/past', '/coach/training/drills/all']

  it('TRAK-982: on a phone the inner Training pages have the way back to Training, and no avatar', async () => {
    screenIs(false)
    server.use(rpc('feature_on', ({ p_feature }) => p_feature === 'events' || p_feature === 'training'))
    for (const path of TRAINING_INNER) {
      renderApp(path)
      expect(await screen.findByRole('link', { name: 'Training' }, { timeout: 5000 })).toHaveAttribute('href', '/coach/training')
      expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull()
      cleanup()
    }
  })

  it('TRAK-433: on a laptop the inner Training pages have no avatar (the sidebar is there)', async () => {
    screenIs(true)
    server.use(rpc('feature_on', ({ p_feature }) => p_feature === 'events' || p_feature === 'training'))
    for (const path of TRAINING_INNER) {
      renderApp(path)
      await screen.findByRole('navigation', { name: 'Rehearsal FC' })
      expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull()
      cleanup()
    }
  })

  it('on a laptop: the sidebar, and "+ Create" at the top right', async () => {
    screenIs(true)
    renderApp('/coach/home')
    const sidebar = await screen.findByRole('navigation', { name: 'Rehearsal FC' })
    for (const row of ['Home', 'Events', 'Squad', 'Settings']) {
      expect(within(sidebar).getByRole('button', { name: new RegExp(`^${row}`) })).toBeInTheDocument()
    }
    expect(within(sidebar).queryByRole('button', { name: /Feedback|Profile/ })).toBeNull()
    expect(within(sidebar).getByRole('button', { name: /^Home/ })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Create' })).toHaveAttribute('aria-haspopup', 'menu')
    expect(screen.queryByRole('tablist', { name: 'Coach' })).toBeNull()

    // TRAK-324 (was TRAK-305's pills in the top bar): Arc's team switcher in the sidebar, each squad with its size; the
    // pick holds from page to page.
    expect(screen.queryByRole('group', { name: 'Age group' })).toBeNull()
    const trigger = () => screen.getByRole('button', { name: /^Squad: / })
    await waitFor(() => expect(trigger()).toHaveAccessibleName('Squad: All squads. 2 players'), { timeout: 5000 })
    await userEvent.click(trigger())
    const list = await screen.findByRole('listbox')
    expect(within(list).getAllByRole('option').map(option => option.textContent)).toEqual([
      expect.stringContaining('All squads2 players'), expect.stringContaining('U141 player'), expect.stringContaining('U161 player')])
    expect(screen.queryByText('Create workspace')).toBeNull()
    expect(screen.queryByText('Join with invite')).toBeNull()
    await userEvent.click(within(list).getByRole('option', { name: /^U16/ }))
    await waitFor(() => expect(trigger()).toHaveAccessibleName('Squad: U16. 1 player'), { timeout: 5000 })
    // The sidebar is looked up again: while a page's code loads, the frame can be rebuilt (CI, four times on #439).
    await userEvent.click(within(screen.getByRole('navigation', { name: 'Rehearsal FC' })).getByRole('button', { name: /^Squad/ }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/squad'))
    await waitFor(() => expect(trigger()).toHaveAccessibleName('Squad: U16. 1 player'), { timeout: 5000 })
  })

  // TRAK-430: the squad picker stays in the sidebar on the pages with no phone bar, or the rows under it jump 64 px.
  it('TRAK-430: on a laptop the squad picker stays on Settings and a player\'s page', async () => {
    screenIs(true)
    for (const path of ['/settings', '/coach/squad/player/sq-1']) {
      renderApp(path)
      await screen.findByRole('navigation', { name: 'Rehearsal FC' })
      // Present is enough: the squad picked in an earlier test holds.
      expect(await screen.findByRole('button', { name: /^Squad: / }, { timeout: 5000 })).toBeInTheDocument()
      cleanup()
    }
  })

  it("Imad, 24 Oct: the academy's logo in the sidebar; the coach stays initials (G7)", async () => {
    screenIs(true)
    renderApp('/coach/home')
    await screen.findByRole('navigation', { name: 'Rehearsal FC' })
    await waitFor(() => expect(document.querySelector(`img[src="${LOGO}"]`)).not.toBeNull(), { timeout: 5000 })
    // The only picture on the page: no person's photo.
    expect(document.querySelectorAll('img')).toHaveLength(1)
  })

  it('Feedback and Profile still open by their address', async () => {
    screenIs(false)
    renderApp('/coach/feedback')
    expect(await screen.findByRole('tablist', { name: 'Coach' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/coach/feedback')
  })

  // TRAK-425 (Imad, 11 Nov): Assess joined them. Its own Back and Next bar is the one bar at the bottom of a phone.
  it('keeps the phone bar off pages that had none: their own actions sit at the bottom', async () => {
    for (const path of ['/coach/how-trak-works', '/coach/squad/player/sp-1', '/coach/assess'])
      expect(BARLESS.test(path)).toBe(true)
    // TRAK-992: Settings and its rows' pages have the bar: the save bar sits under its field now.
    for (const path of ['/coach/home', '/coach/squad', '/coach/training', '/settings', '/settings/account'])
      expect(BARLESS.test(path)).toBe(false)
    screenIs(false)
    renderApp('/coach/how-trak-works')
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: 'Coach' })).toBeNull()
    cleanup()
    renderApp('/settings')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('tablist', { name: 'Coach' })).toBeInTheDocument()
  })

  it("TRAK-283: Games joins the nav only where the academy's switch is on", async () => {
    // Off: no Games on a phone or a laptop.
    screenIs(false)
    renderApp('/coach/home')
    const offTabs = await screen.findByRole('tablist', { name: 'Coach' })
    expect(within(offTabs).getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Home', 'Squad'])
    cleanup()
    screenIs(true)
    renderApp('/coach/home')
    const offSidebar = await screen.findByRole('navigation', { name: 'Rehearsal FC' })
    expect(within(offSidebar).getByRole('button', { name: /^Squad/ })).toBeInTheDocument()
    expect(within(offSidebar).queryByRole('button', { name: /^Matches/ })).toBeNull()
    cleanup()
    vi.restoreAllMocks()

    // On: the phone's bar is Home · Squad · Games, and Games opens Games home. The app keeps a switch's answer for
    // 30 s, so the academy whose switch is on is another coach's.
    signInAs({ id: 'coach-frame-games' })
    // TRAK-294: Training stays off here (training-home-trak294 covers Training on).
    server.use(rpc('feature_on', ({ p_feature }) => p_feature !== 'training'))
    screenIs(false)
    renderApp('/coach/home')
    const tabs = await screen.findByRole('tablist', { name: 'Coach' })
    await waitFor(() => expect(within(tabs).getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Home', 'Squad', 'Matches']))
    await userEvent.click(within(tabs).getByRole('tab', { name: 'Matches' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/matches'))
    await waitFor(() => expect(within(screen.getByRole('tablist', { name: 'Coach' })).getByRole('tab', { name: 'Matches' })).toHaveAttribute('aria-selected', 'true'))
    cleanup()

    // The sidebar: Home · Schedule · Squad · Games.
    screenIs(true)
    renderApp('/coach/home')
    const sidebar = await screen.findByRole('navigation', { name: 'Rehearsal FC' })
    const games = await within(sidebar).findByRole('button', { name: /^Matches/ })
    const order = within(sidebar).getAllByRole('button').map(button => button.textContent ?? '')
    const rows = ['Home', 'Events', 'Squad', 'Matches'].map(row => order.findIndex(text => text.startsWith(row)))
    expect(rows.every(index => index >= 0)).toBe(true)
    expect(rows).toEqual([...rows].sort((a, b) => a - b))
    await userEvent.click(games)
    await waitFor(() => expect(window.location.pathname).toBe('/coach/matches'))
  })

  it('TRAK-306 (Kostas, 28 Oct): a cone for Training, Imad’s pitch for Games, on a phone and a laptop', async () => {
    // The nav's icons: lucide's cone, or Imad's pitch (drawn on a 128 grid).
    const icon = (item: HTMLElement) => {
      const svg = item.querySelector('svg')
      return svg?.classList.contains('lucide-traffic-cone') ? 'cone' : svg?.getAttribute('viewBox') === '0 0 128 128' ? 'pitch' : 'other'
    }
    signInAs({ id: 'coach-frame-icons' })
    server.use(rpc('feature_on', () => true))
    screenIs(false)
    renderApp('/coach/home')
    const tabs = await screen.findByRole('tablist', { name: 'Coach' })
    await waitFor(() => expect(within(tabs).getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Home', 'Squad', 'Matches', 'Training']))
    expect(icon(within(tabs).getByRole('tab', { name: 'Training' }))).toBe('cone')
    expect(icon(within(tabs).getByRole('tab', { name: 'Matches' }))).toBe('pitch')
    cleanup()

    screenIs(true)
    renderApp('/coach/home')
    const sidebar = await screen.findByRole('navigation', { name: 'Rehearsal FC' })
    expect(icon(await within(sidebar).findByRole('button', { name: /^Training/ }))).toBe('cone')
    expect(icon(within(sidebar).getByRole('button', { name: /^Matches/ }))).toBe('pitch')
  })

  it('TRAK-783: with Training off, neither Training nor the old Library is in the nav', async () => {
    signInAs({ id: 'coach-frame-icons-library' })
    server.use(rpc('feature_on', ({ p_feature }) => p_feature !== 'training'))
    screenIs(false)
    renderApp('/coach/home')
    const tabs = await screen.findByRole('tablist', { name: 'Coach' })
    await waitFor(() => expect(within(tabs).getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Home', 'Squad', 'Matches']))
    expect(within(tabs).getByRole('tab', { name: 'Matches' }).querySelector('svg')).toHaveAttribute('viewBox', '0 0 128 128')
    cleanup()
    screenIs(true)
    renderApp('/coach/home')
    const sidebar = await screen.findByRole('navigation', { name: 'Rehearsal FC' })
    await within(sidebar).findByRole('button', { name: /^Matches/ })
    expect(within(sidebar).queryByRole('button', { name: /^(Library|Training)/ })).toBeNull()
  })

  it('knows which row a page belongs to', () => {
    expect(placeOf('/coach/matches')).toEqual({ screen: 'games', title: 'Matches' }) // TRAK-283
    expect(placeOf('/coach/matches/ev-1')).toEqual({ screen: 'games', title: 'Matches' })
    expect(placeOf('/coach/training')).toEqual({ screen: 'training', title: 'Training' }) // TRAK-294
    expect(placeOf('/coach/training/drills')).toEqual({ screen: 'training', title: 'Drills' }) // TRAK-367
    expect(placeOf('/coach/squad/player/abc')).toEqual({ screen: 'squad', title: 'Player' }) // TRAK-368: the only player page
    expect(placeOf('/coach/schedule')).toEqual({ screen: 'calendar', title: 'Events' }) // TRAK-255; TRAK-449
    expect(placeOf('/coach/homework')).toEqual({ screen: null, title: 'Trak' })
  })
})
