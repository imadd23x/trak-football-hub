/**
 * TRAK-762 (Imad, 5 Dec): Light with the Trak theme is the same Pine look in day colours. Mist ground, white cards,
 * pine words; the bands and event kinds in day shades; the event photo stays dark; W, D and L in white letters; Can't
 * make it a pale red pill. Dark, the other themes and the look switched off stay as they were.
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

const css = readFileSync(join(__dirname, '..', '..', '..', 'index.css'), 'utf8')
const block = (selector: string) => {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`no ${selector} rule`)
  return css.slice(start, css.indexOf('\n}', start))
}
const tokensOf = (selector: string) =>
  Object.fromEntries([...block(selector).matchAll(/--t-([\w-]+):\s*(\d+ \d+ \d+);/g)].map(m => [m[1], m[2]]))
// TRAK-858: the day colours are the base (:root); the light block adds the player's own day shades.
const day = { ...tokensOf(':root'), ...tokensOf(':root.trak-pine[data-theme="light"]') }
const dark = tokensOf(':root.trak-pine:not([data-theme="light"])')
const photo = tokensOf(':root:not([data-theme="dark"]):not(.trak-nextgen) [data-event-photo]')
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(' ')

const luminance = (rgb: string) => {
  const [r, g, b] = rgb.split(' ').map(Number).map(v => v / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const grounds = [day.ground, day.surface, day.raised]

// TRAK-872 (Imad, 17 Dec): Steady is Tarek's yellow #EAB308, not the amber. Yellow can't reach 3:1 on white, so its mark
// always sits beside its word, and the word is the dark ink every yellow carries.
const BANDS_DAY = { exceptional: '#6D28D9', good: '#15803D', steady: '#EAB308', developing: '#D9500B', difficult: '#DC2626' }
const EVENTS_DAY = { training: '#4D8C0F', match: '#6915C2', other: '#0B7F7C' }

describe('TRAK-762: the day Pine colours', () => {
  it("sets the issue's colours; orange for \"you\" stays", () => {
    expect(day).toMatchObject({
      ground: hex('#EEF2EC'), surface: hex('#FFFFFF'), raised: hex('#E3EAE4'),
      ink: hex('#143D30'), 'ink-2': hex('#4A6659'), line: hex('#D3DDD6'), brand: hex('#143D30'),
      you: hex('#FF6B35'), 'on-bright': hex('#FFFFFF'),
    })
    expect(block(':root')).toContain('color-scheme: light;')
  })

  it('every text reads on the ground, a card and a box (4.5 to 1)', () => {
    for (const text of ['ink', 'ink-2', 'ink-3', 'success', 'info', 'danger', 'orange'])
      expect([text, grounds.every(bg => contrast(day[text], bg) >= 4.5)]).toEqual([text, true])
    expect(contrast(day['on-brand'], day.brand)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(day['on-you'], day.you)).toBeGreaterThanOrEqual(4.5)
  })

  it('W and L: white letters on green and red; the yellow takes dark ink (4.5 to 1)', () => {
    for (const fill of ['success', 'danger'])
      expect([fill, contrast(day['on-bright'], day[fill]) >= 4.5]).toEqual([fill, true])
    // TRAK-903: warning is the yellow, a mark or a fill, with the dark ink on it; never words.
    expect(contrast(day['on-attention'], day.warning)).toBeGreaterThanOrEqual(4.5)
  })

  it('yellow (needs you, Steady) is #EAB308 with the dark ink on it (TRAK-872)', () => {
    expect(day.attention).toEqual(hex('#EAB308'))
    expect(day['band-steady-text']).toEqual(hex('#2E2400'))
    expect(contrast(hex('#2E2400'), day.attention)).toBeGreaterThanOrEqual(7)
  })

  it('the bands in day shades: marks 3 to 1 on the ground and a card, their words 4.5 to 1 on the ground, a card and a box', () => {
    for (const [band, colour] of Object.entries(BANDS_DAY)) {
      expect([band, day[`band-${band}`]]).toEqual([band, hex(colour)])
      if (band !== 'steady') expect([band, [day.ground, day.surface].every(bg => contrast(day[`band-${band}`], bg) >= 3)]).toEqual([band, true])
      expect([band, grounds.every(bg => contrast(day[`band-${band}-text`], bg) >= 4.5)]).toEqual([band, true])
    }
  })

  it('the event kinds in day shades, 3 to 1 on the ground and a card', () => {
    for (const [kind, colour] of Object.entries(EVENTS_DAY)) {
      expect([kind, day[`event-${kind}`]]).toEqual([kind, hex(colour)])
      expect([kind, [day.ground, day.surface].every(bg => contrast(day[`event-${kind}`], bg) >= 3)]).toEqual([kind, true])
    }
  })

  it('the event photo stays dark: the dark ground, words and buttons, and the dark event shades', () => {
    for (const token of ['ground', 'surface', 'raised', 'ink', 'ink-2', 'ink-3', 'line', 'line-soft', 'line-strong', 'brand', 'on-brand'])
      expect([token, photo[token]]).toEqual([token, dark[token]])
    expect(photo).toMatchObject({ 'event-training': hex('#7FD421'), 'event-match': hex('#B48CFF'), 'event-other': hex('#2DD4D1') })
  })

  it("Can't make it is a pale red pill with red words; on the photo it stays white", () => {
    expect(css).toMatch(/^:root:not\(\[data-theme="dark"\]\):not\(\.trak-nextgen\) \[data-cant-make-it\]:not\(:disabled\) \{ color: rgb\(185 28 28\); background: rgb\(251 228 228\);/m)
    expect(css).toMatch(/^:root:not\(\[data-theme="dark"\]\):not\(\.trak-nextgen\) \[data-event-photo\] \[data-cant-make-it\]:not\(:disabled\) \{ background: rgb\(255 255 255\);/m)
    // Every Can't make it button carries the mark: the pop-up's foot, the row's and the sheet's trigger.
    const button = readFileSync(join(__dirname, '..', '..', 'parent', 'CantMakeIt.tsx'), 'utf8')
    // TRAK-411: the words are the language showing's ("Can't make it" in English).
    expect(button.match(/<ArcButton variant="danger"[^\n]*data-cant-make-it=""[^\n]*>\{(word|t\(`family:cantMakeIt_\$\{who\}`\))\}<\/ArcButton>/g)).toHaveLength(3)
    expect(contrast(hex('#B91C1C'), hex('#FBE4E4'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(hex('#FBE4E4'), day.surface)).toBeLessThan(1.3) // a pill, not a box: it is the red words that show
  })

  it('the bands and event kinds follow the theme: tokens, with the dark shades when no day value is set', () => {
    expect(PINE_BANDS.Good).toEqual({ color: 'rgb(var(--t-band-good, 60 203 108))', text: 'rgb(var(--t-band-good-text, 60 203 108))' })
    expect(PINE_BANDS.Exceptional.color).toBe(`rgb(var(--t-band-exceptional, ${hex('#A78BFA')}))`)
    expect(PINE_EVENT_COLOR).toEqual({
      training: `rgb(var(--t-event-training, ${hex('#7FD421')}))`,
      match: `rgb(var(--t-event-match, ${hex('#B48CFF')}))`,
      other: `rgb(var(--t-event-other, ${hex('#2DD4D1')}))`,
    })
    // Dark sets no band tokens, so it keeps today's shades; nor does the base, so the coach's bands keep theirs.
    // TRAK-989: dark says its event shades itself, the same three, for the shared event row (its own are for a light page).
    expect(Object.keys(dark).filter(token => /^band-/.test(token))).toEqual([])
    expect([dark['event-training'], dark['event-match'], dark['event-other']]).toEqual(['#7FD421', '#B48CFF', '#2DD4D1'].map(hex))
    expect(Object.keys(tokensOf(':root')).filter(token => /^(band|event)-/.test(token))).toEqual([])
  })

  it('Profile names the Trak theme without "Dark"', () => {
    const en = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', 'locales', 'en', 'common.json'), 'utf8'))
    expect(en.themeTrakHint).toBe('Pine green and orange')
  })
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
  const me = { id: `player-light-${++n}` }
  signInAs(me)
  server.use(table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Sam Carter' }]))
})
afterEach(() => {
  cleanup(); vi.restoreAllMocks(); root().classList.remove('trak-pine', 'trak-nextgen')
  delete root().dataset.theme; delete root().dataset.palette; localStorage.clear()
})

describe('TRAK-762: Light in the player frame', () => {
  it('Trak + Light: the frame is Pine with data-theme="light", and leaving it removes both', async () => {
    localStorage.setItem('trak.player-theme', 'light')
    const { unmount } = renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await waitFor(() => expect(root().dataset.theme).toBe('light'))
    expect(root()).toHaveClass('trak-pine')
    expect(root()).not.toHaveClass('trak-nextgen')
    unmount()
    expect(root()).not.toHaveClass('trak-pine')
    expect(root().dataset.theme).toBeUndefined()
  }, 15_000)

  // TRAK-800: Light no longer turns the look off for the other themes; they have day colours of their own.
  it('Next-gen + Light: the look stays on, in day colours (TRAK-800)', async () => {
    localStorage.setItem('trak.player-theme', 'light')
    localStorage.setItem('trak.player-palette', 'nextgen')
    renderApp('/player/home')
    await screen.findByRole('tablist', { name: 'Player' }, { timeout: 5000 })
    await waitFor(() => expect(root().dataset.theme).toBe('light'))
    expect(root()).toHaveClass('trak-nextgen')
    expect(root()).not.toHaveClass('trak-pine')
  }, 15_000)
})
