/**
 * TRAK-855 (Light Pine 5/9), the report and the child switcher: what the TRAK-854 check found. P7 the report's chosen
 * tile and the coach's and child's objective boxes are white with a thin line, not grey (Good in green on the grey tile
 * was 4.1:1). P8 the coach's name in an objective box wraps, never cut to "Coach Alex Fergus…". P10 the laptop's child
 * picker asks to find a child, in the language showing, not "Find a squad"; the phone's child menu, closed by a tap,
 * hands focus back without the keyboard ring.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { ObjectiveWords } from '@/components/player/ReportIdp'

const source = (path: string) => readFileSync(resolve(__dirname, '../../../..', path), 'utf8')
const OBJECTIVE = { id: 'o-855', title: 'Defends 1v1 on the outside', now: 'some_progress', player_word: 'on_track', at_last_report: null } as never
const READER = { coach: 'Coach Alex Ferguson', who: 'Paolo', choice: 'Paolo’s choice' }

describe('TRAK-855 the report and the child switcher in light Pine', () => {
  it('P7 + P8: the coach\'s and the child\'s boxes are white with a line, and a long name wraps', () => {
    render(<ObjectiveWords o={OBJECTIVE} reader={READER} />)
    const name = screen.getByText('Coach Alex Ferguson')
    expect(name.className).not.toContain('truncate')
    expect(name.className).toContain('break-words')
    const box = name.parentElement as HTMLElement
    expect(box.className).not.toContain('bg-raised')
    expect(box.className).toMatch(/border border-line/)
  })

  it('P7: the chosen tile is marked by its line, not a grey fill', () => {
    expect(source('src/components/coach/squad/ReportBands.tsx')).not.toContain('aria-selected:bg-raised')
  })

  it('P10: the child picker\'s search names a child, in the language showing', () => {
    expect(source('src/components/arc/team-switcher/team-switcher.tsx')).not.toMatch(/placeholder="Find a squad"/)
    expect(source('src/components/parent/ParentFamily.tsx')).toMatch(/<TeamSwitcher[^>]*searchLabel=\{t\('family:findChild'\)\}/)
    for (const lang of ['en', 'el']) expect(JSON.parse(source(`src/locales/${lang}/family.json`)).findChild).toBeTruthy()
  })

  it('P10: a tap on a child hands focus back without the ring; the keyboard keeps it', async () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    const user = userEvent.setup()
    render(<DropdownMenu label="Bruno Guimaraes" items={[{ label: 'Paolo Maldini' }]} />)
    const trigger = screen.getByRole('button', { name: /Bruno Guimaraes/ })
    await user.click(trigger)
    focus.mockClear()
    await user.click(await screen.findByRole('menuitem', { name: 'Paolo Maldini' }))
    expect(focus).toHaveBeenCalledWith(expect.objectContaining({ focusVisible: false }))
    await user.keyboard('{Enter}')
    await screen.findByRole('menuitem', { name: 'Paolo Maldini' })
    focus.mockClear()
    await user.keyboard('{Enter}')
    expect(focus.mock.calls.some(([options]) => (options as { focusVisible?: boolean } | undefined)?.focusVisible === false)).toBe(false)
    expect(document.activeElement).toBe(trigger)
    focus.mockRestore()
  })
})
