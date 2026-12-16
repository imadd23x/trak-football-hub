/**
 * Profile in the player frame: the Application theme offers Trak (the default), Next-gen, Hellenic Olympic and Gold, with
 * Dark and Light beside it. TRAK-856: the player look is always on, so the tests of the Profile without it went; the
 * look's own tests (TRAK-735) cover the player's details.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

let n = 0
let me = { id: '' }
function player() {
  me = { id: `player-profile-${++n}` }
  signInAs(me)
  server.use(table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Giorgos Karagounis' }]))
}
const html = () => document.documentElement

beforeEach(() => {
  server.use(
    table('squad_players', []),
    table('player_details', [{ shirt_number: 7 }]),
    table('notification_settings', []),
    table('matches', []),
    rpcRows('child_events', []),
    rpc('family_training_history', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'player_frame' || p_feature === 'family_look'),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
  )
  player()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); html().classList.remove('trak-nextgen', 'trak-pine'); delete html().dataset.palette; localStorage.clear() })

describe('Profile: a catalogue of options', () => {

  it('the Application theme offers Trak first, as the default, and switches the look to the one chosen', async () => {
    renderApp('/player/profile')
    const themes = await screen.findByRole('radiogroup', { name: 'Application theme' }, { timeout: 5000 })
    expect(within(themes).getAllByRole('radio').map(radio => radio.textContent)).toEqual([
      expect.stringContaining('Trak'), expect.stringContaining('Next-gen'), expect.stringContaining('Hellenic Olympic'), expect.stringContaining('Gold'),
    ])
    expect(within(themes).getByRole('radio', { name: /^Trak/ })).toHaveAttribute('aria-checked', 'true')
    await waitFor(() => expect(html()).toHaveClass('trak-pine'))
    expect(html()).not.toHaveClass('trak-nextgen')
    await userEvent.click(within(themes).getByRole('radio', { name: /Hellenic Olympic/ }))
    await waitFor(() => expect(html().dataset.palette).toBe('hellenic'))
    expect(html()).toHaveClass('trak-nextgen')
    expect(html()).not.toHaveClass('trak-pine')
    expect(localStorage.getItem('trak.player-palette')).toBe('hellenic')
    await userEvent.click(within(themes).getByRole('radio', { name: /Gold/ }))
    await waitFor(() => expect(html().dataset.palette).toBe('gold'))
    await userEvent.click(within(themes).getByRole('radio', { name: /Next-gen/ }))
    await waitFor(() => expect(html().dataset.palette).toBeUndefined())
    expect(html()).toHaveClass('trak-nextgen')
    await userEvent.click(within(themes).getByRole('radio', { name: /^Trak/ }))
    await waitFor(() => expect(html()).toHaveClass('trak-pine'))
    expect(html()).not.toHaveClass('trak-nextgen')
    expect(html().dataset.palette).toBeUndefined()
  }, 15_000)

  // TRAK-803 (Kostas, 12 Dec): every theme has a Light now (TRAK-799), so choosing a theme keeps Dark or Light.
  it('TRAK-754: Dark and Light sit beside the Application theme; choosing a theme keeps Dark or Light (TRAK-803)', async () => {
    renderApp('/player/profile')
    const mode = await screen.findByRole('group', { name: 'Appearance' }, { timeout: 5000 })
    // TRAK-856 (Imad, 14 Dec): nothing chosen on this device yet, so Light, in the Trak theme (light Pine, TRAK-762).
    expect(within(mode).getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(html()).toHaveClass('trak-pine'))
    expect(html().dataset.theme).toBe('light')
    expect(localStorage.getItem('trak.player-theme')).toBeNull()
    await userEvent.click(within(mode).getByRole('button', { name: 'Dark' }))
    await waitFor(() => expect(html().dataset.theme).toBe('dark'))
    expect(html()).toHaveClass('trak-pine')
    expect(localStorage.getItem('trak.player-theme')).toBe('dark')
    expect(within(mode).getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Application theme' })).getByRole('radio', { name: /Gold/ }))
    await waitFor(() => expect(html()).toHaveClass('trak-nextgen'))
    expect(html().dataset.palette).toBe('gold')
    expect(html().dataset.theme).toBe('dark')
    expect(localStorage.getItem('trak.player-theme')).toBe('dark')
    expect(within(mode).getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(mode).getByRole('button', { name: 'Light' }))
    await waitFor(() => expect(html().dataset.theme).toBe('light'))
    expect(html().dataset.palette).toBe('gold')
    expect(localStorage.getItem('trak.player-theme')).toBe('light')
  }, 15_000)

  it("TRAK-803: with Light on, each theme's swatch shows its light colours; Dark keeps the dark ones", () => {
    const css = readFileSync(join(__dirname, '..', '..', '..', 'index.css'), 'utf8')
    const swatch = (selector: string) => {
      const line = css.split('\n').find(l => l.startsWith(`${selector} {`))
      return line && Object.fromEntries([...line.matchAll(/--sw-(\w+):\s*(\d+ \d+ \d+);/g)].map(m => [m[1], m[2]]))
    }
    expect({
      trak: swatch(':root[data-theme="light"] [data-swatch="trak"]'),
      nextgen: swatch(':root[data-theme="light"] [data-swatch="nextgen"]'),
      hellenic: swatch(':root[data-theme="light"] [data-swatch="hellenic"]'),
      gold: swatch(':root[data-theme="light"] [data-swatch="gold"]'),
    }).toEqual({
      trak: { ground: '238 242 236', brand: '20 61 48', second: '255 107 53' },
      nextgen: { ground: '243 246 250', brand: '8 112 94', second: '242 201 76' },
      hellenic: { ground: '236 242 249', brand: '122 92 0', second: '56 189 248' },
      gold: { ground: '250 246 237', brand: '128 94 8', second: '56 189 248' },
    })
    expect(swatch('[data-swatch="gold"]')).toEqual({ ground: '11 10 8', brand: '229 184 75', second: '250 246 237' })
  }, 15_000)
})
