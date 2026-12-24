import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TRAK-918 (Kostas, 19 Dec: "B · Underline"), for every role since TRAK-983: the section tabs (Squad, Training,
   Development) and an inner page's tabs (a match, a training) are words over a thin line, with no box; the chosen one is
   dark and heavier with a 2 px line under it. */
const read = (path: string) => readFileSync(join(__dirname, '..', path), 'utf8')

describe.each([
  ['the section tabs', 'tabs/tabs.module.css', 'listShell', 'trigger', 'selection'],
  ['an inner page’s tabs', 'blocks/page-header/page-header.module.css', 'track', 'tab', 'indicator'],
])('%s: underlined words, on every role', (_name, file, row, tab, line) => {
  const css = read(file)
  const rule = (name: string) => css.match(new RegExp(`^\\.${name} \\{[^}]*\\}`, 'm'))![0]

  it('a thin line and no box', () => {
    expect(rule(row)).toContain('border-bottom: 1px solid rgb(var(--t-line))')
    expect(rule(row)).not.toMatch(/background|border-radius|box-shadow/)
  })

  it('the chosen word is dark and heavier, over a 2 px line', () => {
    expect(css).toContain(`.${tab}[data-state="active"] { color: rgb(var(--t-ink)); font-weight: 600; }`)
    expect(rule(line)).toMatch(/height: 2px; background: rgb\(var\(--t-ink\)\)/)
  })

  it('no role has a look of its own', () => {
    expect(css).not.toMatch(/data-layout|data-frame/)
  })
})
