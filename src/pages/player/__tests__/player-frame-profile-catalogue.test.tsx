/**
 * Profile in the player frame, one column: a catalogue of what the player can change. Name, position and squad are read
 * only; the shirt number is his own until the coach puts one on the roster. The Application theme offers Trak (the
 * default), Next-gen, Hellenic Olympic and Gold where the academy's player look is on. Calendar and "Who can see your Trak" are gone.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'

let lookOn = true
let n = 0
let me = { id: '' }
function player() {
  me = { id: `player-profile-${++n}` }
  signInAs(me)
  server.use(table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Giorgos Karagounis' }]))
}
const html = () => document.documentElement

beforeEach(() => {
  lookOn = true
  server.use(
    table('squad_players', []),
    table('player_details', [{ shirt_number: 7 }]),
    table('notification_settings', []),
    table('matches', []),
    rpcRows('child_events', []),
    rpc('family_training_history', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'player_frame' || (p_feature === 'player_look' && lookOn) || p_feature === 'family_look'),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
  )
  player()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); html().classList.remove('trak-nextgen', 'trak-pine'); delete html().dataset.palette; localStorage.clear() })

describe('Profile: a catalogue of options', () => {
  it('lists the details and the settings, with no Calendar and no "Who can see your Trak"', async () => {
    lookOn = false // TRAK-735: with the look on, Profile is ProfileLook
    renderApp('/player/profile')
    const details = await screen.findByRole('region', { name: 'Your details' }, { timeout: 5000 })
    expect(within(details).getByText('Giorgos Karagounis')).toBeInTheDocument()
    expect(await within(details).findByRole('button', { name: /Shirt number\s*7\s*Edit/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'App' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Account' })).toBeInTheDocument()
    expect(screen.queryByText('Who can see your Trak')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Calendar' })).toBeNull()
  }, 15_000)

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

  it('without the player look there is no Application theme', async () => {
    lookOn = false
    renderApp('/player/profile')
    await screen.findByRole('region', { name: 'App' }, { timeout: 5000 })
    expect(screen.queryByRole('radiogroup', { name: 'Application theme' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Appearance' })).toBeNull()
  }, 15_000)

  it('the player changes his own shirt number, which is saved on his details', async () => {
    lookOn = false // TRAK-735: with the look on, Profile is ProfileLook
    let saved: Record<string, unknown> | null = null
    server.use(http.patch(`${SUPABASE_URL}/rest/v1/player_details`, async ({ request }) => {
      saved = await request.json() as Record<string, unknown>
      return HttpResponse.json([{ shirt_number: saved.shirt_number }])
    }))
    renderApp('/player/profile')
    await userEvent.click(await screen.findByRole('button', { name: /Shirt number/ }, { timeout: 5000 }))
    const box = screen.getByRole('textbox', { name: 'Shirt number' })
    await userEvent.clear(box)
    await userEvent.type(box, '100')
    expect(box).toHaveValue('10')
    await userEvent.clear(box)
    await userEvent.type(box, '0')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Use a number from 1 to 99.')).toBeInTheDocument()
    expect(saved).toBeNull()
    await userEvent.clear(box)
    await userEvent.type(box, '10')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saved).toEqual({ shirt_number: 10 }))
  }, 15_000)

  it("the coach's roster number is read only", async () => {
    lookOn = false // TRAK-735: with the look on, Profile is ProfileLook
    server.use(table('squad_players', [{ age_group: 'U14', status: 'active', shirt_number: 9 }]))
    renderApp('/player/profile')
    const details = await screen.findByRole('region', { name: 'Your details' }, { timeout: 5000 })
    expect(await within(details).findByText('9, from your coach')).toBeInTheDocument()
    expect(within(details).queryByRole('button', { name: /Shirt number/ })).toBeNull()
  }, 15_000)
})
