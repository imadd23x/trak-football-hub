/**
 * TRAK-724 (Player look 1/15, index TRAK-723; Imad, 4 Dec): the academy's player_look switch turns the player frame
 * dark Pine. The look is a class on <html> (so sheets portalled to <body> take it), set only inside the frame, which
 * itself needs player_frame; leaving the frame removes it. Every text in the look meets AA on its background.
 * Since 5 Dec dark Pine is the Application theme "Trak", the default; Next-gen (.trak-nextgen) is one of the others.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { PINE_BANDS } from '@/lib/types'
import { PINE_EVENT_COLOR } from '@/lib/coach-events'

const ROOT = join(__dirname, '..', '..', '..', '..')
const css = readFileSync(join(ROOT, 'src', 'index.css'), 'utf8')
const tokensOf = (selector: RegExp) => Object.fromEntries([...(css.match(selector)?.[1] ?? '').matchAll(/--t-([\w-]+):\s*(\d+ \d+ \d+);/g)].map(m => [m[1], m[2]]))
const t = tokensOf(/:root\.trak-pine\s*\{([\s\S]*?)\n\}/)
const nextgen = tokensOf(/:root\.trak-nextgen\s*\{([\s\S]*?)\n\}/)
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ')
// TRAK-762: the bands and event kinds are tokens, rgb(var(--t-…, r g b)); the r g b after the comma is the dark shade.
const dark = (colour: string) => colour.match(/, (\d+ \d+ \d+)\)\)$/)![1]

const luminance = (rgb: string) => {
  const [r, g, b] = rgb.split(' ').map(Number).map(v => v / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const passes = (fg: string, bgs: string[], min: number) => bgs.every(bg => contrast(fg, bg) >= min)

describe('TRAK-724: the dark Pine colours', () => {
  it("sets the issue's colours", () => {
    expect(t).toMatchObject({
      ground: hex('#143D30'), surface: hex('#1C4A3B'), raised: hex('#28594A'), pitch: hex('#0E2C22'),
      ink: hex('#F3F6F1'), 'ink-2': hex('#A8C2B6'), brand: hex('#EEF2EC'), 'on-brand': hex('#143D30'),
      you: hex('#FF6B35'), 'on-you': hex('#0F2E24'),
    })
  })

  it('every text reads on the page and on a card (4.5 to 1); labels on a chip too', () => {
    for (const text of ['ink', 'ink-2', 'ink-3', 'success', 'warning', 'info', 'danger', 'orange'])
      expect([text, passes(t[text], [t.ground, t.surface], 4.5)]).toEqual([text, true])
    expect(contrast(t['ink-3'], t.raised)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t['on-brand'], t.brand)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t['on-you'], t.you)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t['line-strong'], t.surface)).toBeGreaterThanOrEqual(3)
  })

  it('the five bands and the three event kinds mark on the dark ground (3 to 1), and band words read (4.5 to 1)', () => {
    for (const [word, band] of Object.entries(PINE_BANDS)) {
      expect([word, passes(dark(band.color), [t.ground, t.surface], 3)]).toEqual([word, true])
      expect([word, passes(dark(band.text), [t.ground, t.surface], 4.5)]).toEqual([word, true])
      expect([word, contrast('0 0 0', dark(band.color)) >= 4.5]).toEqual([word, true])
    }
    for (const [kind, colour] of Object.entries(PINE_EVENT_COLOR))
      expect([kind, passes(dark(colour), [t.ground, t.surface], 3)]).toEqual([kind, true])
  })

  it("comes after the coach's laptop grey, so it wins over it", () => {
    // The rule itself, not a comment that names it.
    expect(css.search(/^:root\.trak-pine \{/m)).toBeGreaterThan(css.indexOf(':root[data-layout="coach"] { --t-ink-3'))
  })

  it('today\'s look has "you" too, and Tailwind knows it', () => {
    expect(css).toContain('--t-you: 255 107 53;')
    const config = readFileSync(join(ROOT, 'tailwind.config.ts'), 'utf8')
    for (const name of ['you', 'on-you']) expect(config).toContain(`"${name}": "rgb(var(--t-${name}) / <alpha-value>)"`)
  })
})

describe('the Next-gen Application theme colours', () => {
  it('sets the next-gen colours', () => {
    expect(nextgen).toMatchObject({
      ground: hex('#0E1116'), surface: hex('#161A22'), raised: hex('#1D222C'), rail: hex('#10131A'),
      ink: hex('#F3F6FA'), 'ink-2': hex('#C5CEDB'), 'ink-3': hex('#8B95A5'),
      brand: hex('#3CE3C2'), 'on-brand': hex('#071512'), you: hex('#F2C94C'), 'on-you': hex('#071512'),
    })
  })
})

let frameOn = true
let lookOn = true
let n = 0
function player() {
  const me = { id: `player-look-${++n}` }
  signInAs(me)
  server.use(table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Giorgos Karagounis' }]))
}
const html = () => document.documentElement.classList

beforeEach(() => {
  frameOn = true
  lookOn = true
  server.use(
    table('squad_players', []),
    table('matches', []),
    rpcRows('child_events', []),
    rpc('family_training_history', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => (p_feature === 'player_frame' && frameOn) || (p_feature === 'player_look' && lookOn) || p_feature === 'family_look'),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
  )
  player()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); html().remove('trak-pine', 'trak-nextgen'); delete document.documentElement.dataset.layout; localStorage.clear() })

describe('TRAK-724: the player_look switch', () => {
  it('both switches on, nothing chosen on this device: the frame is light Pine (TRAK-856), and leaving it removes the look', async () => {
    const { unmount } = renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await waitFor(() => expect(html().contains('trak-pine')).toBe(true))
    // Trak is the default theme: none of the next-gen finishes apply.
    expect(html().contains('trak-nextgen')).toBe(false)
    // TRAK-856 (Imad, 14 Dec): a player who never chose starts on Light, and Arc's materials take their light set.
    expect(document.documentElement.dataset.theme).toBe('light')
    unmount()
    expect(html().contains('trak-pine')).toBe(false)
    expect(document.documentElement.dataset.theme).toBeUndefined()
  }, 15_000)

  it('Dark chosen on this device: the frame stays dark Pine (TRAK-856 keeps a saved choice)', async () => {
    localStorage.setItem('trak.player-theme', 'dark')
    renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await waitFor(() => expect(html().contains('trak-pine')).toBe(true))
    // TRAK-726: Arc's materials (the tab bar's glass) take their dark set with it.
    expect(document.documentElement.dataset.theme).toBe('dark')
  }, 15_000)

  it('the Next-gen theme chosen on this device: .trak-nextgen instead of Pine', async () => {
    localStorage.setItem('trak.player-palette', 'nextgen')
    renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await waitFor(() => expect(html().contains('trak-nextgen')).toBe(true))
    expect(html().contains('trak-pine')).toBe(false)
  }, 15_000)

  it('player_look off: the frame keeps today\'s look', async () => {
    lookOn = false
    renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(html().contains('trak-pine')).toBe(false)
    expect(document.documentElement.dataset.theme).toBeUndefined()
  }, 15_000)

  it('player_frame off: no frame, so no look, even with player_look on', async () => {
    frameOn = false
    renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(html().contains('trak-pine')).toBe(false)
  }, 15_000)
})
