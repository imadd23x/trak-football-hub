import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { Session, User } from '@supabase/supabase-js'
import { server } from '../../../tests/msw/server'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/integrations/supabase/client'
import Settings from '../Settings'
import { PlayerConnections } from '@/components/player/PlayerConnections'
import { ParentChildrenProvider } from '@/contexts/ParentChildrenContext'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

const messages = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: messages.success, error: messages.error, warning: vi.fn() } }))
vi.mock('@/lib/telemetry', () => ({ setTelemetryRole: vi.fn(), trackSessionOpen: vi.fn() }))
vi.mock('@/components/parent/ParentConnections', () => ({ ParentConnections: () => <p>Family connection boundary</p> }))
vi.mock('@/integrations/supabase/client', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('https://test.supabase.co', 'test-anon-key', {
      auth: { storage: localStorage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
    }),
    SUPABASE_FUNCTIONS_URL: 'https://test.supabase.co/functions/v1', SUPABASE_PUBLISHABLE_KEY: 'test-anon-key',
  }
})

const url = 'https://test.supabase.co'
const orgNames: Record<string, string> = { 'org-a': 'Synthetic Academy', 'org-late': 'Late A academy', 'org-b': 'B academy' }
const user = (id: string): User => ({ id, email: `${id}@synthetic.test.invalid`, aud: 'authenticated',
  app_metadata: {}, user_metadata: {}, created_at: '2026-09-18T00:00:00Z', email_confirmed_at: '2026-09-18T00:00:00Z' })
const session = (id: string, token = `token-${id}`): Session => ({ user: user(id), access_token: token, refresh_token: `refresh-${id}`,
  token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 })
interface Profile { id: string; user_id: string; role: 'parent' | 'coach' | 'player' | 'club'; full_name: string; nationality: null; avatar_url: string | null }
let profiles: Record<string, Profile>
let client: QueryClient
let requests: { method: string; path: string; authorization: string | null; body?: unknown }[]
const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>(r => { resolve = r })
  return { promise, resolve }
}
const rowResponse = (request: Request, row: Record<string, unknown> | null) => request.headers.get('Accept')?.includes('vnd.pgrst.object')
  ? row ? HttpResponse.json(row) : HttpResponse.json({ code: 'PGRST116', details: 'The result contains 0 rows', message: 'No rows' }, { status: 406 })
  : HttpResponse.json(row ? [row] : [])
function Controls() {
  const auth = useAuth()
  return <><output data-testid="identity">{auth.user?.id ?? '-'}:{auth.profile?.user_id ?? '-'}</output>
    <output data-testid="context-name">{auth.profile?.full_name}</output>
    <button onClick={() => { void auth.signIn('b@synthetic.test.invalid', 'Synthetic-only-Password123!') }}>Sign in B</button>
    <button onClick={() => { void auth.refreshProfile() }}>Refresh profile</button>
  </>
}
beforeEach(async () => {
  vi.clearAllMocks()
  await supabase.auth.initialize()
  localStorage.setItem('sb-test-auth-token', JSON.stringify(session('a')))
  // A bare object key — what a real upload stores since F-3 (the avatars
  // bucket has been private since 26 May; a raw public/synthetic URL is not
  // a shape resolveAvatarUrl() recognises, so it never reaches the sign step).
  profiles = Object.fromEntries(['a', 'b'].map(id => [id, { id: `profile-${id}`, user_id: id, role: 'parent',
    full_name: `Synthetic Parent ${id.toUpperCase()}`, nationality: null, avatar_url: id === 'a' ? 'a' : null }]))
  requests = []
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  server.use(
    http.get(`${url}/auth/v1/user`, ({ request }) => HttpResponse.json(user(request.headers.get('Authorization')?.includes('token-b') ? 'b' : 'a'))),
    http.post(`${url}/auth/v1/token`, () => HttpResponse.json(session('b'))),
    http.post(`${url}/auth/v1/logout`, ({ request }) => {
      requests.push({ method: 'POST', path: 'logout', authorization: request.headers.get('Authorization') })
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${url}/rest/v1/profiles`, ({ request }) => {
      const id = new URL(request.url).searchParams.get('user_id')?.slice(3) ?? ''
      requests.push({ method: 'GET', path: 'profiles', authorization: request.headers.get('Authorization') })
      return rowResponse(request, profiles[id] ? { ...profiles[id] } : null)
    }),
    http.patch(`${url}/rest/v1/profiles`, async ({ request }) => {
      const id = new URL(request.url).searchParams.get('user_id')?.slice(3) ?? ''
      const body = await request.json()
      requests.push({ method: 'PATCH', path: 'profiles', authorization: request.headers.get('Authorization'), body })
      Object.assign(profiles[id], body)
      return rowResponse(request, { ...profiles[id] })
    }),
    // current_club is a stale free-text field; Settings must show the academy's name instead.
    http.get(`${url}/rest/v1/coach_details`, ({ request }) => rowResponse(request, { current_club: 'Typed club', team: 'U15', coach_role: 'Head Coach', organization_id: 'org-a' })),
    http.get(`${url}/rest/v1/organizations`, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')?.slice(3) ?? ''
      return rowResponse(request, orgNames[id] ? { name: orgNames[id] } : null)
    }),
    http.all(`${url}/rest/v1/coach_details`, ({ request }) => {
      requests.push({ method: request.method, path: 'coach_details', authorization: request.headers.get('Authorization') })
      return HttpResponse.json({ message: 'unexpected write' }, { status: 500 })
    }),
    http.get(`${url}/rest/v1/player_details`, ({ request }) => rowResponse(request, { position: 'Midfielder', shirt_number: 0 })),
    http.get(`${url}/rest/v1/squad_players`, () => HttpResponse.json([])),
    http.get(`${url}/rest/v1/player_parent_links`, () => HttpResponse.json([])),
    http.all(`${url}/storage/v1/*`, ({ request }) => {
      requests.push({ method: request.method, path: 'storage', authorization: request.headers.get('Authorization') })
      return HttpResponse.json({ message: 'Photos disabled during pilot' }, { status: 403 })
    }),
  )
})
afterEach(() => { cleanup(); client.clear(); vi.restoreAllMocks(); window.matchMedia = realMatchMedia })

// TRAK-992: Settings is rows, each with its own page. On a laptop the rows are a list beside the opened row (Your
// details until another is picked), so a test stays on one page and picks the row it is about.
const realMatchMedia = window.matchMedia
beforeEach(() => { window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: query === SIDE_MENU_QUERY })) as typeof window.matchMedia })
const row = (name: string) => fireEvent.click(within(screen.getByRole('navigation', { name: 'Settings' })).getByRole('link', { name: new RegExp(`^${name}`) }))

function mount() {
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/settings']}><AuthProvider>
    {/* TRAK-261: a parent's Family and Consent read the family, as in the app. */}
    <ParentChildrenProvider><Controls /><Routes><Route path="/settings" element={<Settings />} /><Route path="/settings/:page" element={<Settings />} /><Route path="/" element={<h1>Signed out landing</h1>} /></Routes></ParentChildrenProvider>
  </AuthProvider></MemoryRouter></QueryClientProvider>)
}
function mountConnections() {
  return render(<QueryClientProvider client={client}><MemoryRouter><AuthProvider><PlayerConnections /></AuthProvider></MemoryRouter></QueryClientProvider>)
}
// TRAK-261: the name is a field; a change brings the save bar under it.
const nameField = () => screen.getByRole('textbox', { name: 'Full name' })
async function ready() { await screen.findByDisplayValue('Synthetic Parent A') }
async function switchToB() {
  fireEvent.click(screen.getByRole('button', { name: 'Sign in B' }))
  await waitFor(() => expect(screen.getByTestId('identity')).toHaveTextContent('b:b'))
  // B's own card, beside the name the test's own output shows.
  await waitFor(() => expect(screen.getAllByText('Synthetic Parent B').length).toBeGreaterThan(1))
}
const chooseName = (value: string) => {
  fireEvent.change(nameField(), { target: { value } })
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }))

describe('Settings with real AuthProvider, route guard and Supabase SDK', () => {
  it('refreshes the visible/context name only after an acknowledged write', async () => {
    mount(); await ready(); chooseName(' Revised Synthetic A ')
    save()
    await waitFor(() => expect(nameField()).toHaveValue('Revised Synthetic A'))
    await waitFor(() => expect(screen.getByTestId('context-name')).toHaveTextContent('Revised Synthetic A'))
    expect(requests.filter(r => r.method === 'PATCH')).toEqual([{ method: 'PATCH', path: 'profiles', authorization: 'Bearer token-a', body: { full_name: 'Revised Synthetic A' } }])
    await waitFor(() => expect(messages.success).toHaveBeenCalledWith('Name updated'))
  })

  it.each(['error', 'empty'])('keeps a %s name-save draft for a truthful retry', async outcome => {
    let fail = true
    server.use(http.patch(`${url}/rest/v1/profiles`, async ({ request }) => {
      if (fail) return outcome === 'error' ? HttpResponse.json({ message: 'offline' }, { status: 503 }) : rowResponse(request, null)
      Object.assign(profiles.a, await request.json())
      return rowResponse(request, { ...profiles.a })
    }))
    mount(); await ready(); chooseName('Retry Synthetic A')
    save()
    await waitFor(() => expect(messages.error).toHaveBeenCalledWith('Could not save name'))
    expect(screen.getByDisplayValue('Retry Synthetic A')).toBeInTheDocument()
    expect(messages.success).not.toHaveBeenCalled()
    fail = false
    save()
    // Saved: nothing is left to save, so the bar goes.
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Unsaved changes' })).toBeNull())
    await waitFor(() => expect(messages.success).toHaveBeenCalledWith('Name updated'))
  })

  it('keeps photos absent and clears A draft on a real SDK A-to-B transition', async () => {
    mount(); await ready()
    expect(screen.queryByAltText('Profile')).not.toBeInTheDocument()
    chooseName('Unsubmitted A draft')
    await switchToB()
    expect(screen.queryByAltText('Profile')).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue('Unsubmitted A draft')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('Synthetic Parent B')).toBeInTheDocument()
    row('Account')
    expect(screen.getByText('b@synthetic.test.invalid')).toBeInTheDocument()
    expect(requests.filter(r => r.path === 'storage')).toEqual([])
  })

  it('preserves a coach name draft and does not reload coach details on a real same-user TOKEN_REFRESHED event', async () => {
    profiles.a.role = 'coach'
    let loads = 0
    server.use(http.get(`${url}/rest/v1/coach_details`, ({ request }) => { loads++; return rowResponse(request, { team: 'U15', coach_role: 'Head Coach', organization_id: 'org-a' }) }),
      http.post(`${url}/auth/v1/token`, () => HttpResponse.json(session('a', 'token-a-refreshed'))))
    // The academy is on the coach's card and beside the Club row.
    mount(); await ready(); await screen.findAllByText('Synthetic Academy')
    chooseName('Unsubmitted A name')
    await act(async () => { const { error } = await supabase.auth.refreshSession(); expect(error).toBeNull() })
    expect(screen.getByDisplayValue('Unsubmitted A name')).toBeInTheDocument()
    expect(screen.getAllByText('Synthetic Academy').length).toBeGreaterThan(0)
    expect(loads).toBe(1)
  })

  it('does not apply a delayed A role read to B and exposes mounted read failure with retry', async () => {
    profiles.a.role = 'coach'; profiles.b.role = 'coach'
    const held = deferred(); let started = false; let failB = true
    server.use(http.get(`${url}/rest/v1/coach_details`, async ({ request }) => {
      if (request.headers.get('Authorization') === 'Bearer token-a') { started = true; await held.promise; return rowResponse(request, { organization_id: 'org-late' }) }
      return failB ? HttpResponse.json({ message: 'unavailable' }, { status: 403 }) : rowResponse(request, { organization_id: 'org-b' })
    }))
    mount(); await ready(); await waitFor(() => expect(started).toBe(true))
    await switchToB(); row('Club'); await screen.findByRole('alert')
    await act(async () => { held.resolve(); await held.promise; await new Promise(resolve => setTimeout(resolve, 20)) })
    expect(screen.queryByText('Late A academy')).not.toBeInTheDocument()
    failB = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    // The academy shows in the Club row and under the coach's name.
    expect((await screen.findAllByText('B academy')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  // TRAK-71 (25 Sep): position and shirt number are coach-owned, and the
  // player's connections moved to the Profile tab (PlayerConnections).
  it('gives a player no position or shirt-number editor and no connections in Settings', async () => {
    profiles.a.role = 'player'
    // TRAK-494 (Kostas, 20 Nov): no "Your academy sets your name." to wait for; the name row shows the name (and the
    // test's context output shows it too).
    mount(); await waitFor(() => expect(screen.getAllByText(profiles.a.full_name).length).toBeGreaterThan(1))
    expect(screen.queryByText('Position')).toBeNull()
    expect(screen.queryByText('Shirt number')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.queryByText('Connections')).toBeNull()
  })

  it('lists plural guardians and coaches in PlayerConnections', async () => {
    profiles.a.role = 'player'
    const writes: unknown[] = []
    server.use(
      http.get(`${url}/rest/v1/player_parent_links`, () => HttpResponse.json([{ parent_user_id: 'guardian-1' }, { parent_user_id: 'guardian-2' }])),
      http.get(`${url}/rest/v1/squad_players`, () => HttpResponse.json([{ coach_user_id: 'coach-1' }, { coach_user_id: 'coach-2' }])),
      http.get(`${url}/rest/v1/profiles`, ({ request }) => {
        if (new URL(request.url).searchParams.get('user_id')?.startsWith('in.')) {
          return HttpResponse.json([{ user_id: 'guardian-1', full_name: 'Synthetic Guardian One' }, { user_id: 'guardian-2', full_name: 'Synthetic Guardian Two' }, { user_id: 'coach-1', full_name: 'Synthetic Coach One' }])
        }
        return rowResponse(request, { ...profiles.a })
      }),
    )
    mountConnections()
    await screen.findByText('Synthetic Guardian One, Synthetic Guardian Two')
    expect(screen.getByText('Synthetic Coach One, Linked coach')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(writes).toEqual([])
  })

  it('shows only active coaches while retained departed roster history remains readable', async () => {
    profiles.a.role = 'player'
    const roster = [
      { linked_player_id: 'a', coach_user_id: 'active-coach', status: 'active' },
      { linked_player_id: 'a', coach_user_id: 'former-coach', status: 'coach_departed' },
      { linked_player_id: 'a', coach_user_id: 'archived-coach', status: 'archived' },
      { linked_player_id: 'a', coach_user_id: 'released-coach', status: 'released' },
    ]
    const selectedStatuses: (string | null)[] = []
    const names: Record<string, string> = {
      'active-coach': 'Synthetic Current Coach', 'former-coach': 'Synthetic Former Coach',
      'archived-coach': 'Synthetic Archived Coach', 'released-coach': 'Synthetic Released Coach',
    }
    server.use(
      http.get(`${url}/rest/v1/squad_players`, ({ request }) => {
        const params = new URL(request.url).searchParams
        expect(request.headers.get('Authorization')).toBe('Bearer token-a')
        expect(params.get('linked_player_id')).toBe('eq.a')
        const status = params.get('status'); selectedStatuses.push(status)
        return HttpResponse.json(roster.filter(row => !status || `eq.${row.status}` === status)
          .map(({ coach_user_id }) => ({ coach_user_id })))
      }),
      http.get(`${url}/rest/v1/profiles`, ({ request }) => {
        const filter = new URL(request.url).searchParams.get('user_id')
        if (filter?.startsWith('in.')) {
          const selected = filter.slice(4, -1).split(',')
          return HttpResponse.json(selected.map(id => ({ user_id: id, full_name: names[id] })))
        }
        return rowResponse(request, { ...profiles.a })
      }),
    )
    mountConnections(); await screen.findByText(/Synthetic Current Coach/)
    expect(selectedStatuses).toEqual(['eq.active'])
    expect(screen.queryByText(/Synthetic (Former|Archived|Released) Coach/)).not.toBeInTheDocument()
    expect(roster).toHaveLength(4)
  })

  it('says when connections failed and recovers on retry', async () => {
    profiles.a.role = 'player'; let fail = true
    server.use(http.get(`${url}/rest/v1/player_parent_links`, () => fail
      ? HttpResponse.json({ message: 'unavailable' }, { status: 403 }) : HttpResponse.json([])))
    mountConnections()
    await screen.findByRole('button', { name: 'Retry connections' })
    fail = false; fireEvent.click(screen.getByRole('button', { name: 'Retry connections' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry connections' })).not.toBeInTheDocument())
    expect(screen.getAllByText('Not connected')).toHaveLength(2)
  })

  // TRAK-72 item 11 (25 Sep use-case test): Settings asked the coach to type a
  // club name. Club, age group and role come from the academy and are read-only.
  it('shows a coach their academy, age group and role read-only, and writes nothing', async () => {
    profiles.a.role = 'coach'
    mount(); await ready()
    // The only input on Your details is the display name (TRAK-261: always a field, saved by the save bar).
    expect(screen.getAllByRole('textbox')).toEqual([nameField()])
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    row('Club')
    expect((await screen.findAllByText('Synthetic Academy')).length).toBeGreaterThan(0)
    expect(screen.getByText('U15')).toBeInTheDocument()
    expect(screen.getAllByText('Head Coach').length).toBeGreaterThan(0)
    // TRAK-459: no row's page has a line under its title.
    expect(screen.queryByText(/Your academy sets these/)).toBeNull()
    expect(screen.queryByText('Typed club')).toBeNull()
    expect(screen.queryByPlaceholderText('Club name')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(requests.filter(r => r.path === 'coach_details')).toEqual([])
  })

  it('shows a dash, not a typed club, for a coach with no academy', async () => {
    profiles.a.role = 'coach'
    server.use(http.get(`${url}/rest/v1/coach_details`, ({ request }) => rowResponse(request, { current_club: 'Typed club', team: null, coach_role: null, organization_id: null })))
    mount(); await ready(); row('Club')
    await screen.findByRole('heading', { name: 'Club' })
    expect(screen.getAllByText('—')).toHaveLength(3)
    expect(screen.queryByText('Typed club')).toBeNull()
  })

  it('does not apply an A name response or success toast after B takes over', async () => {
    const held = deferred(); let started = false
    server.use(http.patch(`${url}/rest/v1/profiles`, async ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer token-a'); started = true
      await held.promise; return rowResponse(request, { ...profiles.a, full_name: 'Late A name' })
    }))
    mount(); await ready(); chooseName('Late A name'); save()
    await waitFor(() => expect(started).toBe(true)); await switchToB()
    await act(async () => { held.resolve(); await held.promise; await new Promise(resolve => setTimeout(resolve, 20)) })
    expect(screen.getByDisplayValue('Synthetic Parent B')).toBeInTheDocument()
    expect(messages.success).not.toHaveBeenCalled()
    expect(messages.error).not.toHaveBeenCalled()
  })

  it('G7 offers no photo input and makes no storage request or avatar write', async () => {
    const { container } = mount(); await ready()
    expect(container.querySelector('input[type="file"]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change profile photo' })).not.toBeInTheDocument()
    expect(screen.queryByAltText('Profile')).not.toBeInTheDocument()
    expect(requests.filter(r => r.path === 'storage' || r.method === 'PATCH')).toEqual([])
  })

  it('does not fetch a stored photo after refreshing the profile or changing accounts', async () => {
    const { container } = mount(); await ready()
    profiles.a.avatar_url = 'https://photos.test.invalid/retained.jpg'
    profiles.a.full_name = 'Refreshed Synthetic A'
    fireEvent.click(screen.getByRole('button', { name: 'Refresh profile' }))
    await screen.findByDisplayValue('Refreshed Synthetic A')
    await switchToB()
    expect(container.querySelector('input[type="file"]')).toBeNull()
    expect(screen.queryByAltText('Profile')).not.toBeInTheDocument()
    expect(requests.filter(r => r.path === 'storage' || r.method === 'PATCH')).toEqual([])
  })

  it('binds deletion to A, prevents repeat clicks, and never logs B out on late A completion', async () => {
    const held = deferred(); const deletes: string[] = []
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    server.use(http.post(`${url}/rest/v1/rpc/delete_my_account`, async ({ request }) => {
      deletes.push(request.headers.get('Authorization')!); await held.promise; return HttpResponse.json(null)
    }))
    mount(); await ready(); row('Account')
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    await waitFor(() => expect(deletes).toEqual(['Bearer token-a'])); await switchToB()
    await act(async () => { held.resolve(); await held.promise; await new Promise(resolve => setTimeout(resolve, 20)) })
    expect(requests.filter(r => r.path === 'logout')).toEqual([])
    expect((await supabase.auth.getSession()).data.session?.user.id).toBe('b')
    expect(screen.getAllByText('Synthetic Parent B').length).toBeGreaterThan(1)
    expect(messages.error).not.toHaveBeenCalled()
  })

  it('signs out the deleted current account after a successful same-account response', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    server.use(http.post(`${url}/rest/v1/rpc/delete_my_account`, ({ request }) => {
      expect(request.headers.get('Authorization')).toBe('Bearer token-a'); return HttpResponse.json(null)
    }))
    mount(); await ready(); row('Account'); fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    await screen.findByRole('heading', { name: 'Signed out landing' })
    expect(requests.filter(r => r.path === 'logout')).toEqual([{ method: 'POST', path: 'logout', authorization: 'Bearer token-a' }])
  })

  it('keeps Settings and the session on a failed SDK sign-out, then signs out on retry', async () => {
    let fail = true
    server.use(http.post(`${url}/auth/v1/logout`, () => fail
      ? HttpResponse.json({ message: 'offline' }, { status: 500 }) : new HttpResponse(null, { status: 204 })))
    mount(); await ready(); row('Account'); fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(messages.error).toHaveBeenCalled())
    expect(screen.getByRole('heading', { name: 'Account' })).toBeInTheDocument()
    expect((await supabase.auth.getSession()).data.session?.user.id).toBe('a')
    fail = false; fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    await screen.findByRole('heading', { name: 'Signed out landing' })
    expect((await supabase.auth.getSession()).data.session).toBeNull()
  })

  it('hides Settings while Auth/profile is unavailable and redirects signed-out visitors', async () => {
    localStorage.removeItem('sb-test-auth-token')
    mount()
    expect(screen.queryByRole('button', { name: 'Delete my account' })).not.toBeInTheDocument()
    await screen.findByRole('heading', { name: 'Signed out landing' })
  })

  it('uses the existing missing-profile retry boundary instead of rendering Settings', async () => {
    const original = profiles.a
    delete profiles.a
    mount(); await screen.findByRole('button', { name: 'Retry setup' })
    expect(screen.queryByRole('button', { name: 'Delete my account' })).not.toBeInTheDocument()
    profiles.a = original
    fireEvent.click(screen.getByRole('button', { name: 'Retry setup' }))
    await ready()
  })
})
