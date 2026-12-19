import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TRAK-919 (19 Dec): on a phone, Settings' sections are a row that slides sideways.
   - Every role: the row is as wide as all its sections (min-width: max-content). Without it Chrome (Android) made the
     pill only as wide as the screen, so its outline stopped inside "Notifications".
   - A coach: words over a thin line, the chosen section dark and heavier with a 2 px line under it (Kostas: "B ·
     Underline", as TRAK-918's tabs). Players and parents keep the pill. */

const css = readFileSync(join(__dirname, '..', 'blocks', 'settings-page', 'settings-page.module.css'), 'utf8')
const COACH = ':global(:root[data-layout="coach"]:not([data-frame]))'
/** The phone query's body: from "@container (max-width: 719px)" to the next query. */
const phone = css.slice(css.indexOf('@container (max-width: 719px)'), css.indexOf('@container (max-width: 460px)'))

describe('TRAK-919: the phone Settings row', () => {
  it('is as wide as all its sections, for every role', () => {
    expect(phone).toMatch(/^ {2}\.navList \{[^}]*min-width: max-content;[^}]*border-radius: var\(--radius-pill\)/m)
  })

  it('is words over a line for a coach, with a 2 px line under the chosen section', () => {
    expect(phone).toMatch(new RegExp(`${COACH.replace(/[()[\]:.*]/g, '\\$&')} \\.navList \\{[^}]*border: 0; border-bottom: 1px solid rgb\\(var\\(--t-line\\)\\); border-radius: 0; background: none; box-shadow: none;`))
    expect(phone).toContain(`${COACH} .navItem[aria-current] { color: rgb(var(--t-ink)); font-weight: 600; }`)
    expect(phone).toMatch(/\.highlight \{[^}]*inset: auto 0 0 0; height: 2px; border-radius: 0; background: rgb\(var\(--t-ink\)\);/)
  })

  it("gives a coach's laptop menu the main side menu's 12 px corners, not round ends (TRAK-920)", () => {
    const laptop = css.slice(css.indexOf('@container (min-width: 720px)'))
    expect(laptop).toMatch(new RegExp(`^@container \\(min-width: 720px\\) \\{\\n  ${COACH.replace(/[()[\]:.*]/g, '\\$&')} \\.navItem \\{ border-radius: 12px; \\}`))
    // Players and parents keep the pill: the base rule is unchanged.
    expect(css).toMatch(/^\.navItem \{[^}]*border-radius: var\(--radius-pill\)/m)
  })
})
