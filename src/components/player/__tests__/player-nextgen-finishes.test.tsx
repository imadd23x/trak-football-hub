/**
 * The next-gen player look's finishes (docs/superpowers/specs/2026-12-04-player-nextgen-look-design.md): mint big
 * figures and the soft gradient canvas; its corners, marks and glows went with TRAK-984. Shared pieces carry a marker everywhere; only :root.trak-nextgen styles it.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { SectionLabel } from '@/components/trak/standard/SectionLabel'
import { NumberBlock } from '@/components/trak/standard/NumberBlock'
import { SeasonSoFarTiles } from '@/components/player/SeasonSoFar'
import { Button } from '@/components/arc/button/button'
import { WeekPicker, type WeekDay } from '@/components/arc/blocks/availability-picker/week-picker'

const css = readFileSync(join(__dirname, '..', '..', '..', 'index.css'), 'utf8')
/** The body of the one rule with exactly this selector. */
const rule = (selector: string) => {
  const at = css.indexOf(`\n${selector} {`)
  expect([selector, at]).not.toEqual([selector, -1])
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at))
}

afterEach(cleanup)

describe('the markers on shared pieces', () => {
  it('a section label, a big figure, season tiles and an Arc button carry their marker', () => {
    render(<>
      <SectionLabel>Season</SectionLabel>
      <NumberBlock value={3} caption="matches" />
      <SeasonSoFarTiles data={{ matches: 4, starts: 2, training: null } as never} />
      <Button>Save</Button>
    </>)
    expect(screen.getByRole('heading', { name: 'Season' })).toHaveAttribute('data-section-label')
    expect(screen.getByText('3')).toHaveAttribute('data-figure')
    expect(screen.getByText('4')).toHaveAttribute('data-figure')
    expect(screen.getByText('2')).toHaveAttribute('data-figure')
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('data-variant', 'primary')
  })

  it("the frame's week: each day button carries data-day; the chosen one data-selected", () => {
    const days: WeekDay[] = [
      { id: '2026-12-04', short: 'Fri', date: '4', full: 'Friday 4 December', today: true, events: [] },
      { id: '2026-12-05', short: 'Sat', date: '5', full: 'Saturday 5 December', events: [] },
    ]
    render(<WeekPicker family title="This week" subtitle="30–6 December" days={days} />)
    const [fri, sat] = [screen.getByRole('button', { name: /Friday 4 December/ }), screen.getByRole('button', { name: /Saturday 5 December/ })]
    for (const day of [fri, sat]) expect(day).toHaveAttribute('data-day')
    expect(fri).toHaveAttribute('data-selected')
  })

  it('the Stats tiles mark their figures', () => {
    // TRAK-856: the player look is always on, so Stats's tiles are the look's (StatsLook).
    const source = readFileSync(join(__dirname, '..', 'StatsLook.tsx'), 'utf8')
    expect(source).toMatch(/<span data-figure="" className=/)
  })
})

describe('the finishes, inside the look only', () => {
  it('mint big figures', () => {
    expect(rule(':root.trak-nextgen [data-figure]')).toMatch(/color:\s*rgb\(var\(--t-brand\)\)/)
  })

  it('the gradient is one fixed layer behind the page; page canvases let it through, text boxes keep their fill', () => {
    const layer = rule(':root.trak-nextgen body::before')
    for (const part of [/position:\s*fixed/, /inset:\s*0/, /z-index:\s*-1/, /pointer-events:\s*none/, /background-image:\s*radial-gradient/])
      expect(layer).toMatch(part)
    expect(rule(':root.trak-nextgen .min-h-screen.bg-ground')).toMatch(/background-color:\s*transparent/)
    expect(css).not.toContain(':root.trak-nextgen .bg-ground {')
    expect(css).not.toMatch(/background-attachment:\s*fixed/)
  })

  it('no rule outside the look uses the markers', () => {
    const selectors = [...css.matchAll(/^([^\n{}]*)\{/gm)].map(m => m[1].trim())
    const using = selectors.filter(s => /\[data-(section-label|figure|variant|day)/.test(s))
    expect(using.length).toBeGreaterThan(0)
    for (const s of using) expect([s, s.startsWith(':root.trak-nextgen ')]).toEqual([s, true])
  })
})
