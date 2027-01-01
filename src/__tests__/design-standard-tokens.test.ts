/**
 * Design standard step 1 (docs/superpowers/specs/2026-11-24-trak-design-standard-design.md, section 1): the role
 * tokens carry Trak's palette, and Arc keeps the meaning of info and the player's chart series. Since TRAK-858 the
 * palette is light Pine (Imad, 11 Dec): every text colour reads on the mist page, a white card and a chip.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import tailwind from 'tailwindcss'
import { describe, expect, it } from 'vitest'
import config from '../../tailwind.config'

const ROOT = join(__dirname, '..', '..')
const css = readFileSync(join(ROOT, 'src', 'index.css'), 'utf8')
const root = css.match(/:root\s*\{([\s\S]*?)\n {2}\}/)?.[1] ?? ''
const tokens = Object.fromEntries([...root.matchAll(/--t-([\w-]+):\s*(\d+ \d+ \d+);/g)].map(m => [m[1], m[2]]))

const EXPECTED = {
  ground: '238 242 236', surface: '255 255 255', raised: '227 234 228', rail: '255 255 255',
  ink: '20 61 48', 'ink-2': '74 102 89', 'ink-3': '83 110 97',
  line: '211 221 214', 'line-soft': '230 236 231', 'line-strong': '111 136 124',
  brand: '20 61 48', 'on-brand': '238 242 236',
  success: '17 107 57', pitch: '20 61 48', warning: '234 179 8', attention: '234 179 8', orange: '154 52 18',
  info: '29 78 216', danger: '185 28 28', you: '255 107 53', 'on-you': '15 46 36',
  // Black on the bright band fallbacks the coach's screens use; the player's Light sets white on its day shades.
  'on-bright': '0 0 0',
}

const luminance = (rgb: string) => {
  const [r, g, b] = rgb.split(' ').map(Number).map(v => v / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

describe('design standard: palette tokens', () => {
  it('sets each role token to the standard value', () => {
    for (const [name, value] of Object.entries(EXPECTED)) expect([name, tokens[name]]).toEqual([name, value])
  })

  it('meets contrast on the page, a card and a chip', () => {
    // TRAK-903: warning is the yellow, a mark or a fill, never words; the dark ink on it reads.
    for (const text of ['ink', 'ink-2', 'ink-3', 'success', 'info', 'danger', 'orange'])
      for (const bg of ['ground', 'surface', 'raised'])
        expect([text, bg, contrast(tokens[text], tokens[bg]) >= 4.5]).toEqual([text, bg, true])
    expect(contrast(tokens['line-strong'], tokens.surface)).toBeGreaterThanOrEqual(3)
    expect(contrast(tokens['on-brand'], tokens.brand)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(tokens['on-you'], tokens.you)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(tokens['on-attention'], tokens.warning)).toBeGreaterThanOrEqual(4.5)
  })

  it('is light, in Instrument Sans with Inter for Greek', () => {
    expect(root).toContain('color-scheme: light;')
    expect(root).toContain("--t-font: 'Instrument Sans', 'Inter', system-ui, sans-serif;")
  })

  it("a coach's laptop keeps the look's grey (TRAK-254's slate step went with TRAK-858)", () => {
    expect(css).not.toContain('--t-ink-3: 71 85 105')
  })

  it("older components' muted text passes on its muted background", () => {
    expect(root).toContain('--muted-foreground: 152.1 15.9% 34.5%;')
    expect(root).toContain('--muted: 128.6 14.3% 90.4%;')
  })

  it('Tailwind knows the new tokens', () => {
    const config = readFileSync(join(ROOT, 'tailwind.config.ts'), 'utf8')
    for (const name of ['rail', 'line-soft', 'pitch', 'attention'])
      expect(config).toContain(`"${name}": "rgb(var(--t-${name}) / <alpha-value>)"`)
  })

  it('Arc keeps meaning', () => {
    const arc = readFileSync(join(ROOT, 'src', 'components', 'arc', 'arc-theme.css'), 'utf8')
    expect(arc).toContain('--info: rgb(var(--t-info))')
    expect(arc).toContain('--series-1: rgb(var(--t-success))')
    expect(arc).toContain('--control-height-sm: 2.75rem')
  })
})

// TRAK-1108 (Tarek, 1 Jan): the report palette, from the report mockup (docs/design-system/mockups/player-report), the
// same in every player look, dark or light.
const REPORT = {
  pine: '16 61 47', 'pine-2': '26 84 61', mint: '173 234 203', sky: '181 219 250', peach: '255 216 181',
  iris: '214 197 249', lime: '217 252 129', paper: '255 251 237', ink: '20 61 48', deep: '15 46 36',
  orange: '255 107 53', 'peach-mark': '232 82 29', 'iris-mark': '91 66 136',
}
const report = (name: string) => tokens[`report-${name}`]

describe('the report palette (TRAK-1108)', () => {
  it("sets each report token to the mockup's value", () => {
    for (const [name, value] of Object.entries(REPORT)) expect([name, report(name)]).toEqual([name, value])
  })

  it('reads: pine words on every chapter colour and on paper, cream and lime on pine', () => {
    for (const bg of ['mint', 'sky', 'peach', 'iris', 'lime', 'paper'])
      expect(['ink', bg, contrast(report('ink'), report(bg)) >= 4.5]).toEqual(['ink', bg, true])
    for (const text of ['paper', 'lime']) for (const bg of ['pine', 'pine-2'])
      expect([text, bg, contrast(report(text), report(bg)) >= 4.5]).toEqual([text, bg, true])
  })

  it('is the same in every look: only the base sets a report token', () => {
    expect(css.match(/--t-report-[\w-]+:/g)).toHaveLength(Object.keys(REPORT).length)
  })

  it('Tailwind knows every report colour', () => {
    const source = readFileSync(join(ROOT, 'tailwind.config.ts'), 'utf8')
    for (const name of Object.keys(REPORT))
      expect(source).toContain(`"report-${name}": "rgb(var(--t-report-${name}) / <alpha-value>)"`)
  })

  it("names the headline and the cover: capitals set by the browser, so Greek ones lose their accents", async () => {
    const { root } = await postcss([tailwind({ ...config, content: [{ raw: '<h1 class="kit-headline kit-cover">' }] })])
      .process('@tailwind utilities', { from: undefined })
    const rules: Record<string, Record<string, string>> = {}
    root.walkDecls(decl => {
      const rule = decl.parent as postcss.Rule
      const parent = rule.parent as postcss.AtRule
      const at = parent?.type === 'atrule' ? `@${parent.name} ${parent.params} ` : ''
      ;(rules[at + rule.selector] ??= {})[decl.prop] = decl.value
    })
    for (const name of ['kit-headline', 'kit-cover']) {
      expect(rules[`.${name}`]).toMatchObject({ 'text-transform': 'uppercase', 'text-wrap': 'balance', 'letter-spacing': '-0.025em' })
      expect(rules[`@container (min-width: 740px) .${name}`]?.['font-size']).toMatch(/^clamp\(/)
    }
    expect(rules['.kit-headline']).toMatchObject({ 'font-size': 'clamp(35px, 11.3cqw, 66px)', 'line-height': '0.99' })
    expect(rules['@container (min-width: 740px) .kit-headline']['font-size']).toBe('clamp(60px, 6.6cqw, 95px)')
    expect(rules['.kit-cover']['line-height']).toBe('0.94')
    expect(rules['@container (min-width: 740px) .kit-cover']['font-size']).toBe('clamp(82px, 8.8cqw, 128px)')
  })
})
