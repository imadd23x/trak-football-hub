/**
 * TRAK-855 (Light Pine 5/9), Settings and How Trak works: what the TRAK-854 check found. P13a in Settings the section's
 * panel is the card, so the linked children and each child's consent are rows in it, not cards inside it, and nothing
 * there is in capitals. P13b the other calendars are white buttons with a thin line, not grey fills. P2c How Trak works
 * heads its cards in sentence case, in English and Greek, and its rating lines are not 9 px capitals.
 * The parent Profile page's own cards (family_look off) stay as they are.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ParentConnections } from '@/components/parent/ParentConnections'
import { consentSkin } from '@/components/parent/ParentConsentWithdrawal'

vi.mock('@/contexts/ParentChildrenContext', () => ({
  useParentChildren: () => ({ children: [{ id: 'c-855', name: 'Marc-Andre ter Stegen' }] }),
}))

const source = (path: string) => readFileSync(resolve(__dirname, '../../..', path), 'utf8')

describe('TRAK-855 Settings and How Trak works in light Pine', () => {
  it('P13a: in Settings the linked children are rows with no card or capitals; Profile keeps its card', () => {
    const { container, unmount } = render(<ParentConnections bare />)
    expect(container.querySelector('section')).toBeNull()
    expect(screen.queryByText('CONNECTIONS')).toBeNull()
    const name = screen.getByText('Marc-Andre ter Stegen')
    expect(name.className).toContain('break-words')
    expect(name.className).not.toContain('truncate')
    expect(screen.getByText('Linked').className).not.toContain('uppercase')
    unmount()
    render(<ParentConnections />)
    expect(screen.getByText('CONNECTIONS')).toBeInTheDocument()
  })

  it('P13a: in Settings each child\'s consent is a row, not a card; elsewhere the cards are unchanged', () => {
    for (const look of [false, true]) {
      const box = consentSkin(look, true).box
      expect(box).not.toMatch(/\bborder\b|rounded|bg-/)
      expect(consentSkin(look).box).toMatch(/rounded-(xl|2xl) border/)
    }
    const settings = source('src/pages/Settings.tsx')
    expect(settings).toContain('<ParentConnections bare />')
    expect(settings).toContain('<ParentConsentWithdrawal bare />')
    expect(settings).toContain('<RosterConsentWithdrawals bare />')
  })

  it('P13b: the other calendars are not grey fills', () => {
    const calendar = source('src/components/trak/AddToCalendar.tsx')
    expect(calendar).not.toContain('--t-raised')
    expect(calendar).toMatch(/border: '1px solid rgb\(var\(--t-line\)\)'/)
  })

  it('P2c: How Trak works heads its cards in sentence case, in English and Greek', () => {
    for (const lang of ['en', 'el']) {
      const words = JSON.parse(source(`src/locales/${lang}/howTrakWorks.json`))
      for (const key of ['ideaLabel', 'bandsLabel', 'engineLabel', 'whyLabel', 'rating']) {
        expect(words[key], `${lang} ${key}`).not.toBe(words[key].toUpperCase())
      }
    }
    const page = source('src/pages/HowTrakWorks.tsx')
    expect(page).not.toContain('MetadataLabel')
    expect(page).not.toContain('text-[9px]')
    expect(page.match(/<h2 className=\{familyH2\}>/g)).toHaveLength(4)
  })
})
