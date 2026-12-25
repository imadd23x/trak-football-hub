import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TRAK-760 (Imad, 5 Dec): the corner rule of TRAK-759 on the shared parts. A shape close inside another follows its
   corner: outer − border − padding, never below half the outer. Pills stay pills. */

const ARC = join(__dirname, '..')
const read = (path: string) => readFileSync(join(ARC, path), 'utf8')

/** The border-radius of the rule that starts a line with `selector {` (or sits on a line inside a media query). */
function radiusOf(css: string, selector: string): string {
  const line = css.split('\n').find(l => l.trimStart().startsWith(`${selector} {`) || l.includes(` ${selector} {`))
  if (!line) throw new Error(`no ${selector} rule`)
  const start = line.indexOf(`${selector} {`)
  const block = line.slice(start, line.indexOf('}', start))
  const match = block.match(/border-radius: ([^;]+);/)
  if (!match) throw new Error(`${selector} has no border-radius`)
  return match[1]
}

/** Works out a corner made of max(), calc() and the theme's corners, in px. */
function px(expression: string, theme: Record<string, number>): number {
  const js = expression
    .replace(/var\((--[a-z0-9-]+)\)/g, (_, name: string) => {
      if (!(name in theme)) throw new Error(`unknown ${name}`)
      return String(theme[name])
    })
    .replace(/(\d+(?:\.\d+)?)px/g, '$1')
    .replace(/max\(/g, 'Math.max(')
    .replace(/calc\(/g, '(')
  if (!/^[\d\s.+\-*/(),]+$/.test(js.replace(/Math\.max/g, ''))) throw new Error(`can't work out ${expression}`)
  return Number(new Function(`return ${js}`)())
}

// Trak; Next-gen; Hellenic and Gold (src/index.css). --space-1 is 4 px, ButtonGroup's --bg-inset 3 px.
const TRAK = { '--radius-control': 12, '--radius-panel': 16, '--space-1': 4 }
const NEXTGEN = { '--radius-control': 6, '--radius-panel': 8, '--space-1': 4 }
const PALETTE = { '--radius-control': 8, '--radius-panel': 10, '--space-1': 4 }

describe('TRAK-760: shared parts follow the corner around them', () => {
  it('segmented control: 8 px in Trak, 3 in Next-gen, 4 in Hellenic and Gold', () => {
    const r = radiusOf(read('segmented-control/segmented-control.module.css'), '.button')
    expect([TRAK, NEXTGEN, PALETTE].map(t => px(r, t))).toEqual([8, 3, 4])
  })

  it('team switcher: rows, highlight and footer buttons 11 px', () => {
    const css = read('team-switcher/team-switcher.module.css')
    const row = css.match(/--row-radius: ([^;]+);/)![1]
    expect([TRAK, NEXTGEN, PALETTE].map(t => px(row, t))).toEqual([11, 4, 5])
    for (const selector of ['.row', '.highlight', '.action']) {
      expect(css).toMatch(new RegExp(`\\${selector} \\{[^}]*border-radius: var\\(--row-radius\\)`))
    }
  })

  it("week picker: days, slots and the empty box take the theme's control corner", () => {
    const css = read('blocks/availability-picker/week-picker.module.css')
    for (const selector of ['.day', '.slot', '.empty']) expect(radiusOf(css, selector)).toBe('var(--radius-control)')
    expect(css).not.toMatch(/\.day \{[^}]*border-radius: 12px/)
  })

  it('squad list: person rows 8 px (16 − 1 − 8 = 7, floored at 8)', () => {
    const r = radiusOf(read('blocks/team-directory/squad-directory.module.css'), '.personRow')
    expect(px(r, TRAK)).toBe(8)
  })

  it('alerts: 10 px at 380 px and below, 12 px on wider screens', () => {
    const css = read('notification-center/notification-center.module.css')
    expect(radiusOf(css, '.item')).toBe('var(--radius-control)')
    const narrow = css.split('\n').find(l => l.startsWith('@media (max-width: 380px)'))!
    expect(px(radiusOf(narrow, '.item'), TRAK)).toBe(10)
  })

  it('Create menu: items and their highlight 17 px (24 − 1 − 6)', () => {
    const css = read('action-morph/action-morph.module.css')
    expect(px(css.match(/--morph-item-radius: ([^;]+);/)![1], TRAK)).toBe(17)
    for (const selector of ['.item', '.highlight']) expect(radiusOf(css, selector)).toBe('var(--morph-item-radius)')
  })

  it('Settings save bar: Discard and Save are pills, like the bar', () => {
    expect(radiusOf(read('blocks/settings-page/settings-page.module.css'), '.barEdit > button')).toBe('var(--radius-pill)')
  })

  it('number field and button group keep their sum and gain the floor: Next-gen 3, not 2', () => {
    const step = radiusOf(read('number-field/number-field.module.css'), '.step')
    expect(px(step, { ...NEXTGEN, '--nf-inset': 3 })).toBe(3)
    const highlight = radiusOf(read('button-group/button-group.module.css'), '.highlight::before')
    expect(px(highlight, { '--bg-radius': 12, '--bg-inset': 3 })).toBe(8)
    expect(px(highlight, { '--bg-radius': 6, '--bg-inset': 3 })).toBe(3)
  })
})
