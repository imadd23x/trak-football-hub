import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/* TRAK-761 (Imad, 5 Dec): the corner rule of TRAK-759 in the places that don't use a shared part. */

const SRC = join(__dirname, '..', '..', '..')
const read = (path: string) => readFileSync(join(SRC, path), 'utf8')

describe('TRAK-761: one-off places follow the corner around them', () => {
  it("season plan › formation › View: the two buttons are 8 px (12 − 2 − 2) inside the 12 px box", () => {
    const view = read('components/coach/season-plan/PlanView.tsx')
    // TRAK-407: the label is the word in the language showing.
    expect(view).toMatch(/aria-label=\{t\('seasonPlan:view'\)\} className="[^"]*rounded-xl border-2[^"]*p-0\.5/)
    expect(view).toMatch(/className=\{`rounded-sm px-3 py-1\.5 text-xs font-extrabold/)
  })

  it('drill card bookmark: 10 px on a phone, 8 px on a tablet', () => {
    const bookmark = read('components/coach/training/library/BookmarkButton.tsx')
    expect(bookmark).toMatch(/absolute right-1\.5 top-1\.5 [^"]*rounded-\[10px\] tablet:rounded-sm [^"]*tablet:right-2 tablet:top-2/)
  })

  it.each([
    'components/player/FamilyMatches.tsx',
    'components/parent/FamilyEvents.tsx',
    'components/player/PreviousMatches.tsx',
  ])("%s: the row link's focus ring follows the list's corner", path => {
    const list = read(path)
    expect(list).toMatch(/rounded-2xl border border-line bg-surface/)
    expect(list).toMatch(/className="flex items-center gap-3(\.5)? rounded-2xl-inset /)
  })

  it('rounded-2xl-inset is the list corner − 1 in every theme: 15, Next-gen 7, Hellenic and Gold 9', () => {
    const css = read('index.css')
    expect(css).toMatch(/^\.rounded-2xl-inset \{ border-radius: 15px; \}/m)
    expect(css).toMatch(/^:root\.trak-nextgen \.rounded-2xl-inset \{ border-radius: 7px; \}/m)
    expect(css).toMatch(/^:root\.trak-nextgen\[data-palette\] \.rounded-2xl-inset \{ border-radius: 9px; \}/m)
  })

  it('Squad search: the clear button sits 8 px from the box\'s side (1 border + 7)', () => {
    const css = read('components/arc/blocks/team-directory/squad-directory.module.css')
    expect(css).toMatch(/^\.search \{[^}]*border: 1px solid var\(--border\); border-radius: var\(--radius-control\); padding: 0 7px 0 11px;/m)
  })

  it("open select list: the close circle is 24 px, 8 px from the side, and the 36 px hit area stays over the chevron", () => {
    const css = read('components/arc/morph-select/morph-select.module.css')
    expect(css).toMatch(/^\.searchRow \{[^}]*padding: 0 2px 0 14px;/m)
    expect(css).toMatch(/^\.closeHit \{[^}]*width: 36px; height: 36px;[^}]*background: transparent;/m)
    expect(css).toMatch(/^\.closeHit::before \{[^}]*inset: 6px; border-radius: var\(--radius-pill\);/m)
    expect(css).toMatch(/\.closeHit:hover::before, \.clear:hover \{ background:/)
  })

  it("open Create menu: the close button's header moves 1 px down and in", () => {
    const css = read('components/arc/action-morph/action-morph.module.css')
    expect(css).toMatch(/^\.menuFace > \.header \{ margin-top: 1px; padding-right: 1px; \}/m)
  })
})
