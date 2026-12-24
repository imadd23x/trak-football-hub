/**
 * TRAK-984 (Imad, 23 Dec): a player's look changes colours only. The font, the corners and the pieces stay Trak's, and
 * the main button is a pill in the look's own colour: orange in Trak, the look's main colour in the other three.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import { afterEach, describe, expect, it } from 'vitest'

const css = readFileSync(join(process.cwd(), 'src', 'index.css'), 'utf8')
const rules: postcss.Rule[] = []
postcss.parse(css).walkRules(rule => { rules.push(rule) })
const root = document.documentElement
const LOOKS = ['trak', 'nextgen', 'hellenic', 'gold'].flatMap(look => (['light', 'dark'] as const).map(mode => [look, mode] as const))

const wear = (look: string, mode: string) => {
  root.className = look === 'trak' ? 'trak-pine' : 'trak-nextgen'
  root.dataset.theme = mode
  if (look === 'hellenic' || look === 'gold') root.dataset.palette = look
}
afterEach(() => { root.className = ''; delete root.dataset.theme; delete root.dataset.palette })

/** How strong a selector is: its attributes, classes and pseudo-classes. */
const weight = (selector: string) => (selector.match(/\[|\.[a-z]|:(?!not\()/gi) ?? []).length
/** A token's value on <html>, by the stylesheet's rules. */
const token = (name: string): string => {
  let best = -1, value = ''
  for (const rule of rules) for (const selector of rule.selectors) {
    if (!/^:root[^\s]*$/.test(selector) || !root.matches(selector) || weight(selector) < best) continue
    rule.walkDecls(name, decl => { best = weight(selector); value = decl.value })
  }
  return value.replace(/var\((--[\w-]+)\)/g, (_, inner) => token(inner))
}
const numbers = (colour: string) => colour.match(/\d+/g)!.slice(0, 3).map(Number)
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

describe("a player's look changes colours only", () => {
  it('no look sets a font, a size, a corner, a space or a mark of its own', () => {
    const colour = /^(--(?!radius|t-font)|color-scheme$|color$|background|border-color$)/
    const wrong = rules.filter(r => /trak-nextgen|trak-pine|data-palette/.test(r.selector.replace(/:not\([^)]*\)/g, '')))
      // The two layers that hold only a colour wash: behind the page, and over an event's photo.
      .filter(r => !/body::before$|\[data-event-photo\]::after$/.test(r.selector))
      .flatMap(r => r.nodes.filter((n): n is postcss.Declaration => n.type === 'decl' && !colour.test(n.prop)).map(n => `${r.selector} ${n.prop}`))
    expect(wrong).toEqual([])
  })
})

describe.each(LOOKS)('the main button in %s, %s', (look, mode) => {
  it("is a pill in the look's colour, and its words read (4.5 to 1)", () => {
    wear(look, mode)
    expect(token('--radius-button')).toBe('9999px')
    const [fill, words] = [numbers(token('--button-main')), numbers(token('--button-main-ink'))]
    expect(fill).toEqual(numbers(token(look === 'trak' ? '--t-you' : '--t-brand')))
    if (look === 'trak') expect(fill).toEqual([255, 107, 53])
    const [hi, lo] = [luminance(fill), luminance(words)].sort((a, b) => b - a)
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5)
  })
})
