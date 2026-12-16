/**
 * The next-gen player look's finishes (docs/superpowers/specs/2026-12-04-player-nextgen-look-design.md): small
 * corners, the mint square before a section label, mint big figures, the selected week day and the main button
 * glowing, the soft gradient canvas. Shared pieces carry a marker everywhere; only :root.trak-nextgen styles it.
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
  it('Arc pieces and Tailwind cards take 8 px and 6 px corners', () => {
    const arc = rule(':root.trak-nextgen .arc')
    expect(arc).toMatch(/--radius-control:\s*6px/)
    expect(arc).toMatch(/--radius-panel:\s*8px/)
    expect(arc).toMatch(/--radius-surface:\s*8px/)
    expect(rule(':root.trak-nextgen .rounded-2xl')).toMatch(/border-radius:\s*8px/)
    expect(rule(':root.trak-nextgen .rounded-xl')).toMatch(/border-radius:\s*6px/)
    expect(rule(':root.trak-nextgen .rounded-3xl')).toMatch(/border-radius:\s*8px/)
    // rounded-lg, rounded-md and shadcn pop-ups follow --radius: boxes and controls, 6 px.
    expect(rule(':root.trak-nextgen')).toMatch(/--radius:\s*6px;/)
  })

  it('a mint square before each section label, and mint big figures', () => {
    const square = rule(':root.trak-nextgen [data-section-label]::before')
    expect(square).toMatch(/width:\s*6px/)
    expect(square).toMatch(/height:\s*6px/)
    expect(square).toMatch(/background:\s*rgb\(var\(--t-brand\)\)/)
    expect(rule(':root.trak-nextgen [data-figure]')).toMatch(/color:\s*rgb\(var\(--t-brand\)\)/)
  })

  it('the selected week day and the main button glow', () => {
    // The frame's week (WeekPicker): the chosen day a soft mint fill with ink text, and an inset ring, not a border, so
    // the day keeps its width. Today keeps a full mint edge when another day is chosen.
    const days = rule(':root.trak-nextgen [data-day]')
    expect(days).toMatch(/--accent:\s*rgb\(var\(--t-brand\) \/ 0\.16\)/)
    expect(days).toMatch(/--accent-foreground:\s*rgb\(var\(--t-ink\)\)/)
    const day = rule(':root.trak-nextgen [data-day][data-selected]')
    expect(day).not.toMatch(/border:/)
    expect(day).toMatch(/box-shadow:\s*inset 0 0 0 1\.5px rgb\(var\(--t-brand\)\)/)
    expect(rule(':root.trak-nextgen [data-day][data-today]:not([data-selected])')).toMatch(/border-color:\s*rgb\(var\(--t-brand\)\)/)
    expect(css).not.toContain(':root.trak-nextgen .arc-week')
    expect(rule(':root.trak-nextgen [data-variant="primary"]')).toMatch(/box-shadow:/)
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
