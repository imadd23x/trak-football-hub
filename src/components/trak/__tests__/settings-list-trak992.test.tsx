import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { Bell, BookOpen, UserRound, Users } from 'lucide-react'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'
import { SettingsList, openedItem, type SettingsItem } from '../SettingsList'

/* TRAK-992 (design rules, Settings): on a phone a card of rows, each opening its own page; on a laptop the same rows
   as a list beside the opened row. */
const ITEMS: SettingsItem[] = [
  { id: 'details', label: 'Your details', icon: UserRound, content: <p>The details page</p> },
  { id: 'parent', label: 'Your parent', icon: Users, value: 'Linked' },
  { id: 'notifications', label: 'Notifications', icon: Bell, value: 'On', content: <p>The notifications page</p> },
  { id: 'how', label: 'How Trak works', icon: BookOpen, href: '/how-it-works' },
]
const realMatchMedia = window.matchMedia
const screenIs = (laptop: boolean) => { window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia }
const show = (open?: string) => render(<MemoryRouter><SettingsList items={ITEMS} open={open} to={id => `/settings/${id}`} label="Settings" /></MemoryRouter>)
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

describe('TRAK-992: the Settings rows', () => {
  it('a phone shows the rows, each a link to its own page; a row with nothing to open is not a link', () => {
    screenIs(false)
    show()
    expect(screen.getAllByRole('link').map(link => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Your details', '/settings/details'], ['NotificationsOn', '/settings/notifications'], ['How Trak works', '/how-it-works']])
    expect(screen.getByText('Your parent').closest('a')).toBeNull()
    expect(screen.queryByText('The details page')).toBeNull()
  })

  it('a phone shows an opened row as its own page, without the rows', () => {
    screenIs(false)
    show('notifications')
    expect(screen.getByText('The notifications page')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('a laptop shows the rows beside the opened row: the first until one is picked', () => {
    screenIs(true)
    show()
    const list = screen.getByRole('navigation', { name: 'Settings' })
    expect(within(list).getAllByRole('link')).toHaveLength(3)
    expect(within(list).getByRole('link', { name: 'Your details' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('heading', { level: 2, name: 'Your details' })).toBeInTheDocument()
    expect(screen.getByText('The details page')).toBeInTheDocument()
    cleanup()
    show('notifications')
    expect(screen.getByRole('link', { name: 'Notifications On' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Your details' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('region', { name: 'Notifications' })).toHaveTextContent('The notifications page')
  })

  it('an address that names no row with a page opens none', () => {
    for (const id of [undefined, 'nothing', 'parent', 'how']) expect(openedItem(ITEMS, id)).toBeUndefined()
    expect(openedItem(ITEMS, 'details')?.label).toBe('Your details')
  })
})
