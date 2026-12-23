import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../tests/msw/server'
import { SUPABASE_URL, rpc, table } from '../../../tests/msw/supabase'
import Settings from '../Settings'
import { ParentChildrenProvider } from '@/contexts/ParentChildrenContext'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

type Role = 'player' | 'coach' | 'parent' | 'club'
const state = vi.hoisted(() => ({
  role: 'player' as Role,
  email: 'settings@example.test',
  success: vi.fn(),
  error: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'settings-user', email: state.email },
    profile: { role: state.role, full_name: 'Settings User' },
    signOut: state.signOut,
    refreshProfile: vi.fn(),
  }),
}))
vi.mock('@/lib/settings-account', async () => {
  const { supabase } = await import('@/integrations/supabase/client')
  return {
    getSettingsAccount: async (id: string) => ({ user: { id, email: 'settings@example.test' }, client: supabase }),
    assertSettingsAccount: async () => undefined,
  }
})
vi.mock('@/components/parent/ParentConnections', () => ({
  ParentConnections: () => <p>Linked children component</p>,
}))
vi.mock('sonner', () => ({ toast: { success: state.success, error: state.error } }))

beforeEach(() => {
  vi.clearAllMocks()
  state.role = 'player'
  state.email = 'settings@example.test'
  server.use(
    // TRAK-136: no row means reminders are on.
    table('notification_settings', []),
    table('player_details', [{ position: 'Midfielder', shirt_number: 8 }]),
    table('coach_details', [{ team: 'U15', coach_role: 'Head Coach', organization_id: 'org-test' }]),
    table('organizations', [{ name: 'Test Academy' }]),
    table('squad_players', []),
    table('player_parent_links', []),
    // TRAK-133: Settings → Calendar reads whether a calendar link exists.
    rpc('my_calendar_link', () => []),
    // TRAK-765: with the player look off, a player keeps this page.
    rpc('family_feature_on', () => false),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

// TRAK-992: Settings is rows, each with its own page. On a laptop the rows are a list beside the opened row (Your
// details until another is picked), so a test picks the row it is about.
const realMatchMedia = window.matchMedia
beforeEach(() => { window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: query === SIDE_MENU_QUERY })) as typeof window.matchMedia })
const rows = () => screen.findByRole('navigation', { name: 'Settings' })
const row = async (name: string) => fireEvent.click(within(await rows()).getByRole('link', { name: new RegExp(`^${name}`) }))

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  // TRAK-261: a parent's Family and Consent read the family, as in the app.
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/settings']}><ParentChildrenProvider><Settings /></ParentChildrenProvider></MemoryRouter></QueryClientProvider>)
}

describe('settings controls reflect supported behavior', () => {
  it.each<Role>(['player', 'coach', 'parent', 'club'])('does not revive ineffective controls from old storage for %s', async role => {
    state.role = role
    // An existing browser can still have these old values. They must never
    // appear as promises about delivery or server-enforced access.
    const legacy = JSON.stringify({ notifyMatchUpdates: false, passportVisibility: 'link' })
    localStorage.setItem('trak.settings.v1', legacy)
    mount()
    const list = await rows()
    // Your details. TRAK-460: only a coach has a picture to add (their own); G7 keeps every other role off photos.
    expect(screen.queryByRole('button', { name: 'Change profile photo' })).not.toBeInTheDocument()
    if (role === 'coach') expect(document.querySelector('input[type="file"]')).toBeInTheDocument()
    else expect(document.querySelector('input[type="file"]')).not.toBeInTheDocument()
    // TRAK-71: a player has no position or shirt-number editor here.
    if (role === 'player') expect(screen.queryByDisplayValue('8')).toBeNull()
    // TRAK-72 item 11: the academy's name, shown read-only.
    if (role === 'coach') await screen.findAllByText('Test Academy')
    // TRAK-261 (Imad, 22 Oct): a parent's family and consent are in Settings too.
    if (role === 'parent') for (const name of ['Family', 'Consent']) expect(within(list).getByRole('link', { name })).toBeInTheDocument()

    // The switches are read from the database, never from old browser values: J8.13's reminder
    // setting for a parent or a player (TRAK-136), a coach's in-app switch (TRAK-261).
    if (role === 'club') expect(within(list).queryByRole('link', { name: /^Notifications/ })).toBeNull()
    else {
      await row('Notifications')
      expect(await screen.findByRole('switch', { name: role === 'coach' ? "Can't make it" : 'Event reminders' })).toBeChecked()
      // TRAK-614: Needs you left Home, and its switch left Settings.
      expect(screen.getAllByRole('switch')).toHaveLength(1)
    }
    expect(screen.queryByText('Who can see my passport')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Anyone with link' })).not.toBeInTheDocument()

    await row('Account')
    expect(screen.getByRole('button', { name: 'Send reset email' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeEnabled()
    expect(localStorage.getItem('trak.settings.v1')).toBe(legacy)
  })

  it.each<Role>(['player', 'coach', 'parent', 'club'])('offers Settings → Calendar to players and parents only (TRAK-133): %s', async role => {
    state.role = role
    mount()
    if (role === 'player' || role === 'parent') {
      await row('Calendar')
      expect(await screen.findByText(/Not added yet/)).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Calendar' })).toBeInTheDocument()
    } else {
      expect(within(await rows()).queryByRole('link', { name: /^Calendar/ })).toBeNull()
    }
  })

  it('still sends password recovery for the signed-in account', async () => {
    const requests: unknown[] = []
    server.use(http.post(`${SUPABASE_URL}/auth/v1/recover`, async ({ request }) => {
      requests.push(await request.json())
      expect(new URL(request.url).searchParams.get('redirect_to')).toBe(`${window.location.origin}/reset-password?lang=en`) // TRAK-412: the screen language
      return HttpResponse.json({})
    }))
    mount()
    // TRAK-765: a player's Settings waits for the look switch (on, it would open Profile instead).
    await row('Account')
    fireEvent.click(await screen.findByRole('button', { name: 'Send reset email' }))
    await waitFor(() => expect(state.success).toHaveBeenCalledWith('Check your email for a reset link'))
    expect(requests).toEqual([expect.objectContaining({ email: 'settings@example.test' })])
  })

  it('explains retained records and makes no deletion request when cancelled', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const deletion = vi.fn(() => HttpResponse.json(null))
    server.use(http.post(`${SUPABASE_URL}/rest/v1/rpc/delete_my_account`, deletion))
    try {
      mount()
      await row('Account')
      fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }))
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining('academy history and consent records may be retained'))
      expect(confirm).not.toHaveBeenCalledWith(expect.stringContaining('deletes all your data'))
      expect(await screen.findByRole('button', { name: 'Delete my account' })).toBeEnabled()
      expect(deletion).not.toHaveBeenCalled()
      expect(state.signOut).not.toHaveBeenCalled()
    } finally {
      confirm.mockRestore()
    }
  })

  // TRAK-155: deleting a guardian account withdraws the approvals they gave, so
  // the parent is told before confirming. Other roles have no approvals.
  it.each<[Role, boolean]>([['parent', true], ['player', false], ['coach', false]])('says deletion withdraws approvals only to a parent (%s)', async (role, warned) => {
    state.role = role
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    try {
      mount()
      await row('Account')
      fireEvent.click(await screen.findByRole('button', { name: 'Delete my account' }))
      const text = String(confirm.mock.calls[0]?.[0] ?? '')
      expect(text.includes('withdraws the approvals you gave')).toBe(warned)
    } finally {
      confirm.mockRestore()
    }
  })

  it('keeps a failed name save editable and persists only the valid retry to this account', async () => {
    state.role = 'parent'
    const requests: unknown[] = []
    let fail = true
    server.use(http.patch(`${SUPABASE_URL}/rest/v1/profiles`, async ({ request }) => {
      expect(new URL(request.url).searchParams.get('user_id')).toBe('eq.settings-user')
      requests.push(await request.json())
      return fail ? HttpResponse.json({ message: 'Temporarily unavailable' }, { status: 503 })
        : HttpResponse.json({ user_id: 'settings-user', full_name: 'Revised Name' })
    }))
    mount()
    // TRAK-261: the name is a field; the save bar appears once it changes.
    const draft = screen.getByRole('textbox', { name: 'Full name' })
    expect(draft).toHaveValue('Settings User')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    fireEvent.change(draft, { target: { value: ' Revised Name ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(state.error).toHaveBeenCalledWith('Could not save name'))
    expect(draft).toBeInTheDocument()
    expect(draft).toHaveValue(' Revised Name ')
    expect(state.success).not.toHaveBeenCalled()

    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(state.success).toHaveBeenCalledWith('Name updated'))
    expect(requests).toEqual([{ full_name: 'Revised Name' }, { full_name: 'Revised Name' }])
    expect(screen.getByRole('textbox', { name: 'Full name' })).toHaveValue('Revised Name')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument())
  })

  // TRAK-103: a player's name is the academy's roster name. The database
  // refuses a rename, so Settings shows it without an edit control.
  it('shows a player their name read-only, set by the academy, and sends no rename', async () => {
    const renames: unknown[] = []
    server.use(http.patch(`${SUPABASE_URL}/rest/v1/profiles`, async ({ request }) => { renames.push(await request.json()); return HttpResponse.json({}) }))
    mount()
    expect((await screen.findAllByText('Settings User')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('textbox', { name: 'Full name' })).toBeNull()
    // TRAK-494 (Kostas, 20 Nov): no "Your academy sets your name." line; the name shows with no edit control.
    expect(screen.queryByText('Your academy sets your name.')).toBeNull()
    expect(renames).toEqual([])
  })

  it.each<Role>(['parent', 'coach'])('CONTROL a %s can still edit their name', async role => {
    state.role = role
    mount()
    expect(await screen.findByRole('textbox', { name: 'Full name' })).toHaveValue('Settings User')
    expect(screen.queryByText('Your academy sets your name.')).toBeNull()
  })
})

// TRAK-261 (Imad, 22 Oct): each role exactly its rows; Billing became How Trak works. TRAK-992: the one order.
describe('Settings rows', () => {
  it.each<[Role, string[]]>([
    // TRAK-406: everyone has Language, after Your details (and a coach's Club).
    ['coach', ['Your details', 'Club', 'Language', 'Notifications', 'How Trak works', 'Account']],
    ['parent', ['Your details', 'Language', 'Family', 'Consent', 'Notifications', 'Calendar', 'How Trak works', 'Account']],
    ['player', ['Your details', 'Language', 'Notifications', 'Calendar', 'How Trak works', 'Account']],
    ['club', ['Your details', 'Language', 'Access', 'How Trak works', 'Account']],
  ])('a %s sees exactly their rows', async (role, names) => {
    state.role = role
    mount()
    const nav = await rows()
    // A row's name is its first words; what it is set to now follows ("Language English").
    expect(within(nav).getAllByRole('link').map(link => link.querySelector('span span')?.textContent)).toEqual(names)
    // The first row is open until another is picked.
    expect(screen.getByRole('heading', { level: 2, name: 'Your details' })).toBeInTheDocument()
    // TRAK-418: a coach reads their own page; everyone else the shared one. The row opens it.
    expect(within(nav).getByRole('link', { name: 'How Trak works' })).toHaveAttribute('href', role === 'coach' ? '/coach/how-trak-works' : '/how-it-works')
  })

  it("a coach's switches each save their own column and nothing else", async () => {
    state.role = 'coach'
    const saves: Record<string, unknown>[] = []
    server.use(http.post(`${SUPABASE_URL}/rest/v1/notification_settings`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      saves.push(body)
      return HttpResponse.json(body, { status: 201 })
    }))
    mount()
    await row('Notifications')
    expect(within(await rows()).getByRole('link', { name: 'Notifications On' })).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('switch', { name: "Can't make it" }))
    await waitFor(() => expect(screen.getByRole('switch', { name: "Can't make it" })).not.toBeChecked())
    expect(saves).toEqual([{ user_id: 'settings-user', cant_make_it_alerts: false }])
  })
})

// TRAK-136 (J8.13): the reminder 2 days before each event is turned off here,
// never by a link in the email (Microsoft's scanner clicks links, TRAK-107).
describe('Settings → Notifications: event reminders', () => {
  const saves: Record<string, unknown>[] = []
  const saveHandler = (fail = false) => http.post(`${SUPABASE_URL}/rest/v1/notification_settings`, async ({ request }) => {
    saves.push(await request.json() as Record<string, unknown>)
    return fail
      ? HttpResponse.json({ message: 'Synthetic failure' }, { status: 500 })
      : HttpResponse.json({ event_reminders: false }, { status: 201 })
  })
  beforeEach(() => { saves.length = 0; state.role = 'parent' })

  it('is on until the parent turns it off, and saves exactly that for this account', async () => {
    server.use(saveHandler())
    mount(); await row('Notifications')
    const reminders = await screen.findByRole('switch', { name: 'Event reminders' })
    expect(reminders).toBeChecked()
    expect(screen.getByText(/an email 2 days before each event/i)).toBeInTheDocument()
    fireEvent.click(reminders)
    await waitFor(() => expect(reminders).not.toBeChecked())
    expect(saves).toEqual([{ user_id: 'settings-user', event_reminders: false }])
    expect(state.success).toHaveBeenCalledWith('Event reminders off')
  })

  it('shows a saved "off" as off', async () => {
    server.use(table('notification_settings', [{ event_reminders: false }]))
    mount(); await row('Notifications')
    expect(await screen.findByRole('switch', { name: 'Event reminders' })).not.toBeChecked()
  })

  it('a failed save stays as it was and says so', async () => {
    server.use(saveHandler(true))
    mount(); await row('Notifications')
    const reminders = await screen.findByRole('switch', { name: 'Event reminders' })
    fireEvent.click(reminders)
    await waitFor(() => expect(state.error).toHaveBeenCalledWith("Couldn't save your reminder setting. Try again."))
    expect(reminders).toBeChecked()
  })

  it('a failed read offers a retry instead of showing a switch that may be wrong', async () => {
    server.use(http.get(`${SUPABASE_URL}/rest/v1/notification_settings`, () =>
      HttpResponse.json({ message: 'Synthetic failure' }, { status: 500 })))
    mount(); await row('Notifications')
    expect(await screen.findByText("Couldn't load your reminder setting.")).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })

  it('a child who signs in with a username gets no reminders, so sees no switch', async () => {
    state.role = 'player'
    state.email = 'striker7@child.trakfootball.com'
    mount()
    expect(within(await rows()).queryByRole('link', { name: /^Notifications/ })).toBeNull()
    await row('Account')
    await screen.findByRole('button', { name: 'Ask your guardian' })
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
  })
})
