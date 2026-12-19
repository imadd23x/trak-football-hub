import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TRAK-918 (Kostas, 19 Dec: "B · Underline"): for a coach, the view switches (Squad, Training) and the page tabs (a
   match, a training, an event) are words over a thin line, with no rounded box; the chosen one is dark and heavier with
   a thicker line under it. Every such rule is scoped to the coach, so players' and parents' screens keep their tabs. */

const ARC = join(__dirname, '..')
const read = (path: string) => readFileSync(join(ARC, path), 'utf8')
const COACH = ':global(:root[data-layout="coach"]:not([data-frame]))'

/** Every rule in a stylesheet whose selector mentions TRAK-918's coach scope, joined. */
const coachRules = (css: string) => css.split('\n}').filter(block => block.includes(COACH)).join('\n}')

describe('TRAK-918: tabs with an underline, for coaches only', () => {
  const seg = read('glass-segmented/glass-segmented.module.css')
  const ph = read('blocks/page-header/page-header.module.css')

  it('the view switch loses its box and bubble; the chosen word is dark, heavier, underlined', () => {
    const coach = coachRules(seg)
    expect(coach).toMatch(/\.root \{[^}]*border: 0; border-bottom: 1px solid rgb\(var\(--t-line\)\); border-radius: 0; background: none; box-shadow: none;/)
    expect(coach).toContain(`${COACH} .drop { display: none; }`)
    expect(coach).toMatch(/\.segment\[aria-checked="true"\] \{[^}]*color: rgb\(var\(--t-ink\)\); font-weight: 600; box-shadow: inset 0 -2px 0 rgb\(var\(--t-ink\)\);/)
  })

  it('the page tabs lose their box; the marker is a 2 px line under the chosen tab', () => {
    const coach = coachRules(ph)
    expect(coach).toMatch(/\.track \{[^}]*border: 0; border-bottom: 1px solid rgb\(var\(--t-line\)\); border-radius: 0; background: none; box-shadow: none;/)
    expect(coach).toContain(`${COACH} .tab[data-state="active"] { color: rgb(var(--t-ink)); font-weight: 600; }`)
    expect(coach).toMatch(/\.indicator \{[^}]*inset: auto 0 0 0; height: 2px; border-radius: 0; background: rgb\(var\(--t-ink\)\);/)
  })

  it("players' and parents' look is untouched: the base rules keep their round ends", () => {
    expect(seg).toMatch(/^\.segment \{[^}]*border-radius: var\(--radius-pill\)/m)
    expect(ph).toMatch(/^\.track \{[^}]*border-radius: var\(--radius-pill\)/m)
    expect(ph).toMatch(/^\.indicator \{[^}]*border-radius: var\(--radius-pill\)/m)
  })
})
