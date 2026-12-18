/**
 * TRAK-799 (Kostas, 12 Dec): Light gives every Application theme its own day colours, as Light Pine does for Trak
 * (TRAK-762). Each theme's light block sets the tokens its dark block sets; every word reads; the bands and event kinds
 * take Light Pine's day shades; the match photo keeps the theme's dark colours; Can't make it is a pale red pill.
 * TRAK-800: Light turns on for every theme, with Next-gen's day colours. TRAK-801: Hellenic Olympic's. TRAK-802: Gold's.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

const css = readFileSync(join(__dirname, '..', '..', '..', 'index.css'), 'utf8')
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`no ${selector} rule`)
  return css.slice(start, css.indexOf('\n}', start))
}
const tokensOf = (selector: string) =>
  Object.fromEntries([...block(selector).matchAll(/--t-([\w-]+):\s*(\d+ \d+ \d+);/g)].map(m => [m[1], m[2]]))
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ')
const luminance = (rgb: string) => {
  const [r, g, b] = rgb.split(' ').map(Number).map(v => v / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const pineDay = tokensOf(':root.trak-pine[data-theme="light"]')

/** Each theme: its light selector, its dark selector, and the mockup's colours (TRAK-799). */
const THEMES = [
  ['Next-gen', ':root.trak-nextgen[data-theme="light"]', ':root.trak-nextgen',
    { ground: '#F3F6FA', surface: '#FFFFFF', ink: '#0E1116', brand: '#08705E', 'on-brand': '#FFFFFF', you: '#F2C94C', 'on-you': '#071512', line: '#DDE2EA' }],
  // TRAK-801: pale Aegean blue, navy words, deep Olympic gold, gold lines; the sky-blue "you" stays bright.
  ['Hellenic Olympic', ':root.trak-nextgen[data-palette="hellenic"][data-theme="light"]', ':root.trak-nextgen[data-palette="hellenic"]',
    { ground: '#ECF2F9', surface: '#FFFFFF', ink: '#081224', brand: '#7A5C00', 'on-brand': '#FFFFFF', you: '#38BDF8', 'on-you': '#091220', line: '#E4D8B4' }],
  // TRAK-802: warm ivory, warm black words, bronze gold, warm gold lines; a sky-blue "you".
  ['Gold', ':root.trak-nextgen[data-palette="gold"][data-theme="light"]', ':root.trak-nextgen[data-palette="gold"]',
    { ground: '#FAF6ED', surface: '#FFFFFF', ink: '#141005', brand: '#805E08', 'on-brand': '#FFFFFF', you: '#38BDF8', 'on-you': '#141005', line: '#EADEC0' }],
] as const

describe.each(THEMES)('%s Light', (_name, light, darkSelector, colours) => {
  const day = tokensOf(light)
  const dark = tokensOf(darkSelector)
  const photo = tokensOf(`${light} [data-event-photo]`)
  const grounds = () => [day.ground, day.surface, day.raised]

  it('takes the mockup colours, in light mode', () => {
    expect(day).toMatchObject(Object.fromEntries(Object.entries(colours).map(([role, value]) => [role, hex(value)])))
    expect(block(light)).toContain('color-scheme: light;')
  })

  it('every text reads (4.5:1) on the ground, a card and a box; buttons and badges too; a text box edge 3:1', () => {
    for (const text of ['ink', 'ink-2', 'ink-3', 'brand', 'success', 'info', 'danger', 'orange'])
      expect([text, grounds().every(bg => contrast(day[text], bg) >= 4.5)]).toEqual([text, true])
    expect(contrast(day['on-brand'], day.brand)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(day['on-you'], day.you)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(day['line-strong'], day.surface)).toBeGreaterThanOrEqual(3)
    for (const fill of ['success', 'danger'])
      expect([fill, contrast(day['on-bright'], day[fill]) >= 4.5]).toEqual([fill, true])
    // TRAK-903: warning is the yellow, a mark or a fill, with the dark ink on it (#2E2400, set once for every theme); never words.
    expect(contrast(hex('#2E2400'), day.warning)).toBeGreaterThanOrEqual(4.5)
  })

  it("the bands and event kinds take Light Pine's day shades", () => {
    const shades = Object.keys(pineDay).filter(token => /^(band|event)-/.test(token))
    expect(shades.length).toBe(13)
    for (const token of shades) expect([token, day[token]]).toEqual([token, pineDay[token]])
  })

  it("the match photo keeps the theme's dark colours", () => {
    for (const token of ['ground', 'surface', 'raised', 'ink', 'ink-2', 'ink-3', 'brand', 'on-brand'])
      expect([token, photo[token]]).toEqual([token, dark[token]])
    expect(photo).toMatchObject({ 'event-training': hex('#7FD421'), 'event-match': hex('#B48CFF'), 'event-other': hex('#2DD4D1') })
  })
})

it("Can't make it is a pale red pill with red words in every theme's Light; on the photo it stays white", () => {
  expect(css).toMatch(/^:root\.trak-nextgen\[data-theme="light"\] \[data-cant-make-it\]:not\(:disabled\) \{ color: rgb\(185 28 28\); background: rgb\(251 228 228\);/m)
  expect(css).toMatch(/^:root\.trak-nextgen\[data-theme="light"\] \[data-event-photo\] \[data-cant-make-it\]:not\(:disabled\) \{ background: rgb\(255 255 255\);/m)
})

let n = 0
const root = () => document.documentElement

beforeEach(() => {
  server.use(
    table('squad_players', []),
    table('matches', []),
    rpcRows('child_events', []),
    rpc('family_training_history', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'player_frame' || p_feature === 'family_look'),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
  )
  const me = { id: `player-light-themes-${++n}` }
  signInAs(me)
  server.use(table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Sam Carter' }]))
})
afterEach(() => {
  cleanup(); vi.restoreAllMocks(); root().classList.remove('trak-pine', 'trak-nextgen')
  delete root().dataset.theme; delete root().dataset.palette; localStorage.clear()
})

describe('TRAK-800: Light keeps the look on for every theme', () => {
  it('Next-gen + Light: the frame is .trak-nextgen with data-theme="light" and no palette; leaving it removes them', async () => {
    localStorage.setItem('trak.player-theme', 'light')
    localStorage.setItem('trak.player-palette', 'nextgen')
    const { unmount } = renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await waitFor(() => expect(root().dataset.theme).toBe('light'))
    expect(root()).toHaveClass('trak-nextgen')
    expect(root()).not.toHaveClass('trak-pine')
    expect(root().dataset.palette).toBeUndefined()
    unmount()
    expect(root()).not.toHaveClass('trak-nextgen')
    expect(root().dataset.theme).toBeUndefined()
  }, 15_000)

  it.each(['hellenic', 'gold'])('%s + Light: the palette and Light together', async palette => {
    localStorage.setItem('trak.player-theme', 'light')
    localStorage.setItem('trak.player-palette', palette)
    const { unmount } = renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await waitFor(() => expect(root().dataset.theme).toBe('light'))
    expect(root()).toHaveClass('trak-nextgen')
    expect(root().dataset.palette).toBe(palette)
    unmount()
    expect(root().dataset.palette).toBeUndefined()
    expect(root().dataset.theme).toBeUndefined()
  }, 15_000)
})
