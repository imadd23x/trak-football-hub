/**
 * TRAK-855 (Light Pine 5/9) put light Pine on <html> while a parent was in the app. Since TRAK-858 light Pine is the
 * base colours (src/index.css :root), so the family frame adds no class and no theme for a parent, on a phone and on a
 * laptop, Settings included. A player without the player frame gets the base look too; with it, the player's own choice.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

const root = () => document.documentElement
const html = () => ({ pine: root().classList.contains('trak-pine'), theme: root().dataset.theme })
const realMatchMedia = window.matchMedia
function screenIs(laptop: boolean) {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(laptop ? 1440 : 390)
}
let n = 0
let playerFrame = false
function signIn(role: 'parent' | 'player') {
  const me = { id: `light-pine-855-${role}-${++n}` }
  signInAs(me)
  server.use(table('profiles', [{ id: 'p', user_id: me.id, role, full_name: role === 'parent' ? 'Test Parent' : 'Sam Carter' }]))
}

beforeEach(() => {
  playerFrame = false
  server.use(
    table('squad_players', []),
    table('player_parent_links', []),
    table('matches', []),
    rpcRows('child_events', []),
    rpc('family_training_history', () => []),
    rpc('get_children_awaiting_consent', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (playerFrame && p_feature === 'player_frame')),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
  )
})
afterEach(() => {
  cleanup(); window.matchMedia = realMatchMedia; vi.restoreAllMocks()
  root().classList.remove('trak-pine'); delete root().dataset.theme; localStorage.clear()
})

describe('TRAK-858: a parent gets the base look, with nothing added', { timeout: 20_000 }, () => {
  it('a parent on a phone: no class and no theme on <html>', async () => {
    screenIs(false)
    signIn('parent')
    renderApp('/parent/matches')
    await screen.findByRole('tablist', { name: 'Parent' }, { timeout: 5000 })
    expect(html()).toEqual({ pine: false, theme: undefined })
  })

  it('a parent on a laptop, in the side menu frame: nothing added', async () => {
    screenIs(true)
    signIn('parent')
    renderApp('/parent/matches')
    await screen.findByRole('navigation', { name: 'Trak' }, { timeout: 5000 })
    expect(html()).toEqual({ pine: false, theme: undefined })
  })

  it("a parent's Settings, reached through the coach frame: nothing added", async () => {
    screenIs(false)
    signIn('parent')
    renderApp('/settings')
    await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    expect(html()).toEqual({ pine: false, theme: undefined })
  })

  it('a player without the player frame: nothing added', async () => {
    screenIs(false)
    signIn('player')
    renderApp('/player/matches')
    // The glass tab bar shows once the player_frame switch has answered (off).
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    expect(html()).toEqual({ pine: false, theme: undefined })
  })

  it("a player in the player frame keeps the player's own choice (Dark)", async () => {
    playerFrame = true
    localStorage.setItem('trak.player-theme', 'dark')
    screenIs(false)
    signIn('player')
    renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    expect(html()).toEqual({ pine: true, theme: 'dark' })
  })
})
