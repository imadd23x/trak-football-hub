/** Design standard step 2 (TRAK-769): the squad picker in the laptop rail is a compact pill on one line.
 *  TRAK-1060 (Kostas, 29 Dec): closed it says "U16" alone; the open list keeps "15 players". */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { TeamSwitcher } from '@/components/arc/team-switcher/team-switcher'

afterEach(cleanup)
const css = readFileSync(join(__dirname, '..', '..', 'arc', 'team-switcher', 'team-switcher.module.css'), 'utf8')

describe('the squad pill', () => {
  it('closed it says the squad alone; the open list has its size', async () => {
    render(<TeamSwitcher className="arc" size="compact" manage={false} value="u16" onSwitch={async () => {}}
      workspaces={[{ id: 'u16', name: 'U16', plan: '15 players' }]} />)
    const trigger = screen.getByRole('button', { name: /U16/ })
    expect(trigger.getAttribute('data-size')).toBe('compact')
    expect(trigger.querySelector('[data-pill-name]')?.parentElement?.textContent).toBe('U16')
    expect(trigger.textContent).not.toContain('15')
    // A screen reader still hears the size.
    expect(trigger.getAttribute('aria-label')).toContain('15 players')
    fireEvent.click(trigger)
    expect((await screen.findByRole('option', { name: /U16/ })).textContent).toContain('15 players')
  })

  it('is 44 px tall, truncates a long name and keeps its chevron', () => {
    const compact = css.match(/\.trigger\[data-size="compact"\]\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(compact).toMatch(/height:\s*44px/)
    expect(compact).toMatch(/grid-template-columns:\s*28px minmax\(0, 1fr\) 16px/)
    const name = css.match(/\.pillName\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(name).toMatch(/text-overflow:\s*ellipsis/)
    expect(name).toMatch(/white-space:\s*nowrap/)
  })

  it("the parent's switcher is unchanged", () => {
    render(<TeamSwitcher className="arc" manage={false} value="a" onSwitch={async () => {}} workspaces={[{ id: 'a', name: 'Sam', plan: 'U12' }]} />)
    expect(screen.getByRole('button', { name: /Sam/ }).hasAttribute('data-size')).toBe(false)
  })
})

describe('the pill (step 2 review)', () => {
  it('All squads has no number after it either, at 14 px', () => {
    render(<TeamSwitcher className="arc" size="compact" manage={false} value="all" onSwitch={async () => {}}
      workspaces={[{ id: 'all', name: 'All squads', plan: '41 players' }]} />)
    const trigger = screen.getByRole('button', { name: /All squads/ })
    expect(trigger.querySelector('[data-pill-name]')?.textContent).toBe('All squads')
    expect(trigger.textContent).not.toContain('41')
    expect(css).toMatch(/\.compactLine\s*\{[^}]*font-size:\s*14px/)
  })

  it("the parent's child switcher is a compact pill too", () => {
    const family = readFileSync(join(__dirname, '..', '..', 'parent', 'ParentFamily.tsx'), 'utf8')
    expect(family).toMatch(/<TeamSwitcher[^>]*size="compact"/)
  })
})
