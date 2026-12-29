/** TRAK-1096 (Kostas, 29 Dec): every word in the coach's squad picker, seen or spoken, is in the language showing.
 *  The parent's child picker is the same component, with its own words. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { SquadSwitcher } from '@/components/coach/SquadSwitcher'
import { ChildSwitcher } from '@/components/parent/ParentFamily'

const pick = vi.hoisted(() => vi.fn())
vi.mock('@/lib/coach-squad', async original => ({ ...await original<typeof import('@/lib/coach-squad')>(),
  useCoachSquad: () => ({ view: 'All', squads: ['U14', 'U16'], pick }) }))
vi.mock('@/integrations/supabase/client', async original => ({ ...await original<typeof import('@/integrations/supabase/client')>(), supabase: { from: () => ({ select: () => ({ eq: async () => ({ error: null, data: [
  { age_group: 'U14', status: 'active' }, { age_group: 'U16', status: 'active' }, { age_group: 'U16', status: 'active' }] }) }) }) } }))
const children = [{ id: 'a', name: 'Paolo Maldini' }, { id: 'b', name: 'Franco Baresi' }]
vi.mock('@/contexts/ParentChildrenContext', () => ({ useParentChildren: () => ({ children, selectedChild: children[0], selectChild: vi.fn(), loading: false }) }))

beforeEach(() => pick.mockClear())
afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })
const show = (node: JSX.Element) => render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)
/** Every word the picker shows or speaks. */
const words = (root: HTMLElement) => [root.textContent, ...[...root.querySelectorAll('[aria-label], [placeholder]')]
  .flatMap(el => [el.getAttribute('aria-label'), el.getAttribute('placeholder')])].filter(Boolean).join(' | ')

describe('TRAK-1096: the squad picker', () => {
  it('has no English word in Greek: closed, open, nothing found, switched', async () => {
    await showLanguage('el')
    const { container } = show(<SquadSwitcher coachId="c" />)
    const trigger = await screen.findByRole('button', { name: 'Ομάδα: Όλες οι ομάδες. 3 παίκτες' })
    await userEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Αλλαγή ομάδας' })
    expect(within(dialog).getByRole('listbox', { name: 'Ομάδες' })).toBeInTheDocument()
    expect(within(dialog).getAllByRole('option').map(row => row.textContent)).toEqual([
      expect.stringContaining('Όλες οι ομάδες3 παίκτες'), expect.stringContaining('U141 παίκτης'), expect.stringContaining('U162 παίκτες')])
    expect(within(dialog).getByLabelText('Επιλεγμένη ομάδα')).toBeInTheDocument()
    const english = /[A-Za-z]{2,}/
    expect(words(container)).not.toMatch(english)
    const search = within(dialog).getByRole('combobox', { name: 'Βρείτε ομάδα' })
    expect(search).toHaveAttribute('placeholder', 'Βρείτε ομάδα')
    await userEvent.type(search, 'ζζ')
    expect(await within(dialog).findByText('Καμία ομάδα για «ζζ»')).toBeInTheDocument()
    expect(words(container)).not.toMatch(english)
    await userEvent.clear(search)
    await userEvent.click(within(dialog).getByRole('option', { name: /^U16/ }))
    await waitFor(() => expect(pick).toHaveBeenCalledWith('U16', expect.anything()))
    expect(await screen.findByText('Τώρα βλέπετε: U16.')).toBeInTheDocument()
  })

  it('reads as before in English', async () => {
    show(<SquadSwitcher coachId="c" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Squad: All squads. 3 players' }))
    const dialog = screen.getByRole('dialog', { name: 'Switch squad' })
    expect(within(dialog).getByRole('option', { name: /^U14/ }).textContent).toContain('1 player')
    expect(within(dialog).getByLabelText('Current squad')).toBeInTheDocument()
    await userEvent.type(within(dialog).getByRole('combobox', { name: 'Find a squad' }), 'zz')
    expect(await within(dialog).findByText('No squads match “zz”')).toBeInTheDocument()
  })
})

describe('TRAK-1096: the child picker', () => {
  it('says "children" when nothing is found, in English and in Greek', async () => {
    const { unmount } = show(<ChildSwitcher />)
    await userEvent.click(screen.getByRole('button', { name: /^Child: Paolo Maldini/ }))
    await userEvent.type(screen.getByRole('combobox', { name: 'Find a child' }), 'zz')
    expect(await screen.findByText('No children match “zz”')).toBeInTheDocument()
    unmount()
    await showLanguage('el')
    show(<ChildSwitcher />)
    await userEvent.click(screen.getByRole('button', { name: /^Παιδί: Paolo Maldini/ }))
    expect(screen.getByRole('dialog', { name: 'Αλλαγή παιδιού' })).toBeInTheDocument()
    await userEvent.type(screen.getByRole('combobox', { name: 'Βρείτε παιδί' }), 'ζζ')
    expect(await screen.findByText('Κανένα παιδί για «ζζ»')).toBeInTheDocument()
  })
})
