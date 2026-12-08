/**
 * TRAK-411 (Languages 6/8), part 2: Add to calendar and an event's details in Greek. A parent reads the formal σας, a
 * player the informal σου; English stays word for word, the same for both.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { server } from '../../../../tests/msw/server'
import { rpc } from '../../../../tests/msw/supabase'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { CalendarSettings } from '@/components/trak/AddToCalendar'
import { EventDetails } from '@/components/player/EventDetails'
import type { PlayerEvent } from '@/lib/player-events'

const auth = vi.hoisted(() => ({ role: 'parent' }))
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'cal-411', email: 'p@example.test', app_metadata: {} }, profile: { role: auth.role } }),
}))

let link: { created_at: string; last_fetched_at: string | null } | null
beforeEach(() => {
  auth.role = 'parent'
  link = null
  server.use(rpc('my_calendar_link', () => (link ? [link] : [])))
})
afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

const mount = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>)

const event = { id: 'e1', kind: 'match', opponent: 'Panionios', homeAway: 'away', title: null, date: '2026-11-14', time: '10:00',
  status: 'cancelled', cancelReason: 'Pitch closed', venue: 'Alimos Stadium', sequence: 2, familyNote: 'Bring water', kit: null } as unknown as PlayerEvent

describe('TRAK-411: Add to calendar in Greek', () => {
  it('says it in English as before', async () => {
    link = { created_at: '2026-11-01T10:00:00Z', last_fetched_at: null }
    mount(<CalendarSettings />)
    expect(await screen.findByText('Added; no calendar has synced yet')).toBeInTheDocument()
    expect(screen.getByText('Adding Trak again gives you a new link: calendars you added before stop updating until you add them again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Get a new link' })).toBeInTheDocument()
  })

  it('a parent reads σας', async () => {
    await showLanguage('el')
    const { unmount } = mount(<CalendarSettings />)
    expect(await screen.findByText('Δεν έχει προστεθεί ακόμα')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Προσθήκη στο Google Calendar' })).toBeInTheDocument()
    unmount()
    link = { created_at: '2026-11-01T10:00:00Z', last_fetched_at: null }
    mount(<CalendarSettings />)
    expect(await screen.findByText(/^Αν προσθέσετε ξανά το Trak, παίρνετε νέο σύνδεσμο/)).toBeInTheDocument()
    expect(screen.getByText('Οι αλλαγές της ίδιας μέρας μπορεί να αργήσουν λίγες ώρες να φανούν.')).toBeInTheDocument()
  })

  it('a player reads σου, and the last sync in hours', async () => {
    auth.role = 'player'
    link = { created_at: '2026-11-01T10:00:00Z', last_fetched_at: new Date(Date.now() - 2 * 3600_000 - 60_000).toISOString() }
    await showLanguage('el')
    mount(<CalendarSettings />)
    expect(await screen.findByText(/σου πριν σταματούν|Αν προσθέσεις ξανά το Trak/)).toBeInTheDocument()
    // Just past midnight the sync was yesterday: either way it is said in Greek.
    expect(screen.getByText(/^Τελευταίος συγχρονισμός (πριν από 2 ώρες|χθες)$/)).toBeInTheDocument()
  })
})

describe('TRAK-411: an event’s details in Greek', () => {
  it('says it in English as before', () => {
    mount(<EventDetails event={event} changes={['Time changed']} />)
    expect(screen.getByText('Changed since you last looked')).toBeInTheDocument()
    expect(screen.getByText('This event is cancelled.')).toBeInTheDocument()
    expect(screen.getByText('Alimos Stadium (Away)')).toBeInTheDocument()
    expect(screen.getByText('Notes')).toBeInTheDocument()
  })

  it('says it in Greek with Greek showing', async () => {
    await showLanguage('el')
    mount(<EventDetails event={event} />)
    expect(screen.getByText('Αυτή η δραστηριότητα ακυρώθηκε.')).toBeInTheDocument()
    expect(screen.getByText('Alimos Stadium (Εκτός)')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Στοιχεία δραστηριότητας' })).toBeInTheDocument()
    expect(screen.getByText('Σημειώσεις')).toBeInTheDocument()
  })
})
