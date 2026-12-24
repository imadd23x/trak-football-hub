/**
 * TRAK-985 (Imad, 22 Dec): every role's buttons are pills and the next step is orange, but a player's follow the
 * player's look (TRAK-984). Screens are built with Arc's Button and four shared pieces, never a <button> of their own.
 */
import { createRef } from 'react'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { CoachLayout } from '@/components/coach/CoachLayout'
import { Chip, IconButton, RowButton, TextButton } from '@/components/trak/standard'

const auth = vi.hoisted(() => ({ role: null as string | null }))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ profile: auth.role ? { role: auth.role } : null }) }))

const ROOT = join(process.cwd(), 'src')
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(path)
  return /(?<!\.test)\.tsx$/.test(entry.name) ? [path.slice(ROOT.length + 1)] : []
})

/** Whether the page's root takes the orange pill, by the rule that sets it in index.css. */
const orangePill = () => {
  const rules: string[] = []
  postcss.parse(readFileSync(join(ROOT, 'index.css'), 'utf8')).walkDecls('--radius-button', decl => {
    if (decl.value === '9999px') rules.push((decl.parent as postcss.Rule).selector)
  })
  expect(rules).toHaveLength(1)
  return document.documentElement.matches(rules[0])
}
const openAs = (role: string | null, path: string) => {
  auth.role = role
  render(<MemoryRouter initialEntries={[path]}><CoachLayout /></MemoryRouter>)
}
afterEach(() => { cleanup(); delete document.documentElement.dataset.layout; delete document.documentElement.dataset.person })

describe('orange pills (TRAK-985)', () => {
  it.each([
    ['a coach', 'coach', '/coach/home'], ['a parent', 'parent', '/parent/home'], ['an academy', 'club', '/club/home'],
    ['nobody signed in', null, '/'], ['a player setting up their login', 'player', '/onboarding/player'],
  ])('%s has them', (_who, role, path) => {
    openAs(role, path)
    expect(orangePill()).toBe(true)
  })

  it.each(['/player/home', '/settings', '/dashboard'])("a player on %s keeps the player's look", path => {
    openAs('player', path)
    expect(orangePill()).toBe(false)
  })
})

describe('the shared button pieces', () => {
  it('no screen draws a <button> of its own', () => {
    // Arc and shadcn are the libraries; the kit preview is a design page of its own, never part of the app.
    const own = (name: string) => name.startsWith('components/arc/') || name.startsWith('components/ui/')
      || name.startsWith('components/trak/standard/') || name === 'components/trak/kits/KitTemplatesPreview.tsx'
    expect(files(ROOT).filter(name => !own(name) && /<(?:motion\.)?button\b/.test(readFileSync(join(ROOT, name), 'utf8')))).toEqual([])
  })

  it('no screen uses the old shadcn button', () => {
    expect(files(ROOT).filter(name => !name.startsWith('components/ui/') && /components\/ui\/button['"]/.test(readFileSync(join(ROOT, name), 'utf8')))).toEqual([])
  })

  it('an icon button says its name, is 44 px and never submits a form', () => {
    const submit = vi.fn(event => event.preventDefault())
    render(<form onSubmit={submit}><IconButton label="Close"><svg /></IconButton></form>)
    const button = screen.getByRole('button', { name: 'Close' })
    expect(button).toHaveClass('size-11', 'rounded-full')
    fireEvent.click(button)
    expect(submit).not.toHaveBeenCalled()
  })

  it('a chip tells a screen reader whether it is on, unless it only opens something', () => {
    render(<><Chip on>All</Chip><Chip on={false}>U14</Chip><Chip>Add</Chip></>)
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'U14' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Add' })).not.toHaveAttribute('aria-pressed')
  })

  it.each([['icon', IconButton], ['row', RowButton], ['chip', Chip], ['text', TextButton]] as const)(
    'the %s piece shows a press and keyboard focus, takes a ref and stays off when disabled', (_name, Piece) => {
      const ref = createRef<HTMLButtonElement>()
      const click = vi.fn()
      render(<Piece ref={ref} label="Open" disabled onClick={click}>Open</Piece>)
      const button = screen.getByRole('button', { name: 'Open' })
      expect(ref.current).toBe(button)
      expect(button.className).toMatch(/enabled:active:/)
      expect(button.className).toMatch(/focus-visible:ring-2/)
      fireEvent.click(button)
      expect(click).not.toHaveBeenCalled()
    })
})
