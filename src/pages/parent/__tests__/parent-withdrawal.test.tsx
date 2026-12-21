import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import App from '@/App'
import { supabase } from '@/integrations/supabase/client'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../tests/msw/supabase'

const childA = '99000000-0000-4000-8000-000000000001'
const childB = '99000000-0000-4000-8000-000000000002'
const endpoint = (name: string) => `${SUPABASE_URL}/rest/v1/${name}`
let seq = 600
let session: Session
let active: Set<string>
let matchReads: number
let reads: string[]
let writes: { parent: string; child: string }[]
let response: number | string | null
let status: number
let readFailure: boolean
let hold: Promise<void> | null
let release: (() => void) | undefined
let unexpected: string[]
const sessions = new Map<string, Session>()
function makeSession(): Session {
  const id = `99000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`
  const expiresAt = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp: expiresAt, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic-signature'
  const value: Session = { access_token: token, refresh_token: `synthetic-${id}`, token_type: 'bearer', expires_in: 3600, expires_at: expiresAt,
    user: { id, email: `parent-${seq}@synthetic.test.invalid`, aud: 'authenticated', role: 'authenticated',
      app_metadata: { provider: 'email' }, user_metadata: {}, email_confirmed_at: '2026-09-18T08:00:00Z', created_at: '2026-09-18T08:00:00Z' } }
  sessions.set(token, value)
  return value
}
function account(request: Request) {
  const found = sessions.get((request.headers.get('authorization') ?? '').replace(/^Bearer /, ''))
  expect(found).toBeDefined()
  return found!
}
beforeEach(() => {
  vi.stubEnv('DEV', false)
  matchReads = 0
  session = makeSession(); active = new Set([childA, childB]); reads = []; writes = []
  response = 1; status = 200; readFailure = false; hold = null; release = undefined; unexpected = []
  server.use(
    http.get(`${SUPABASE_URL}/auth/v1/user`, ({ request }) => HttpResponse.json(account(request).user)),
    http.get(endpoint('profiles'), ({ request }) => {
      const me = account(request); const q = new URL(request.url).searchParams
      if (q.get('select') === 'user_id,full_name') return HttpResponse.json([
        { user_id: childA, full_name: 'Amber Synthetic' }, { user_id: childB, full_name: 'Indigo Synthetic' }])
      expect(q.get('user_id')).toBe(`eq.${me.user.id}`)
      return HttpResponse.json([{ id: me.user.id, user_id: me.user.id, role: 'parent', full_name: 'Synthetic Parent' }])
    }),
    http.get(endpoint('player_parent_links'), ({ request }) => {
      expect(new URL(request.url).searchParams.get('parent_user_id')).toBe(`eq.${account(request).user.id}`)
      return HttpResponse.json([{ player_user_id: childA }, { player_user_id: childB }])
    }),
    http.get(endpoint('parental_consents'), ({ request }) => {
      const me = account(request); const q = new URL(request.url).searchParams
      expect(q.get('parent_user_id')).toBe(`eq.${me.user.id}`)
      expect(q.get('withdrawn_at')).toBe('is.null')
      const child = q.get('player_user_id')!.slice(3); reads.push(child)
      if (readFailure) return HttpResponse.json({ message: 'Synthetic unavailable' }, { status: 503 })
      return HttpResponse.json(active.has(child) ? [{ id: '99000000-0000-4000-8000-000000000003' }] : [])
    }),
    // TRAK-177: both children are under their academy's consent age unless a test says otherwise.
    http.post(endpoint('rpc/guardian_consent_applies'), () => HttpResponse.json(true)),
    http.post(endpoint('rpc/withdraw_parental_consent'), async ({ request }) => {
      const me = account(request); const body = await request.json() as { p_player_user_id: string }
      expect(Object.keys(body)).toEqual(['p_player_user_id'])
      writes.push({ parent: me.user.id, child: body.p_player_user_id })
      const reply = response, code = status
      if (hold) await hold
      if (code === 200) active.delete(body.p_player_user_id)
      return HttpResponse.json(reply, { status: code })
    }),
    http.get(endpoint('matches'), () => {
      matchReads++
      return HttpResponse.json(active.has(childA) ? [{ id: childA, opponent: 'Cached Amber match', match_date: '2026-09-20', computed_rating: 0 }] : [])
    }),
    http.get(endpoint('player_details'), () => HttpResponse.json([])),
    http.get(endpoint('squad_players'), () => HttpResponse.json([])),
    http.post(endpoint('rpc/get_roster_children_awaiting_consent'), () => HttpResponse.json([])),
    http.post(endpoint('rpc/get_my_child_logins'), () => HttpResponse.json([])),
    http.post(endpoint('rpc/get_my_approved_children_awaiting_signup'), () => HttpResponse.json([])),
    http.post(endpoint('rpc/get_my_child_credentials'), () => HttpResponse.json([])),
    http.post(endpoint('rpc/get_children_awaiting_consent'), () => HttpResponse.json([])),
    // J8.8 (TRAK-131): Home reads the selected child's events.
    http.post(endpoint('rpc/child_events'), () => HttpResponse.json([])),
    http.post(endpoint('rpc/season_plan_for_player'), () => HttpResponse.json([])), // TRAK-399: Home's Season plan card
    http.post(endpoint('rpc/family_feature_on'), () => HttpResponse.json(false)), // TRAK-441: family_look off, today's Home
    http.post(endpoint('telemetry_events'), () => new HttpResponse(null, { status: 201 })),
    // TRAK-681 fix 11: a signed-in page reads what this person has already seen; none here.
    http.get(endpoint('user_seen_marks'), () => HttpResponse.json([])),
    http.all('*', ({ request }) => { unexpected.push(`${request.method} ${request.url}`); return new HttpResponse(null, { status: 500 }) }),
  )
})
afterEach(() => { cleanup(); release?.(); expect(unexpected).toEqual([]); vi.unstubAllEnvs() })
async function open() {
  await supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token })
  window.history.replaceState({}, '', '/parent/profile'); render(<App />)
  await screen.findByText('Parent account with 2 children linked')
}
const section = (name: string) => screen.getByRole('region', { name: `Consent for ${name}` })
async function confirm(name = 'Amber Synthetic') {
  await userEvent.click(await screen.findByRole('button', { name: `Withdraw consent for ${name}` }))
  await userEvent.click(screen.getByRole('button', { name: `Confirm withdrawal for ${name}` }))
}
// TRAK-177 item 1 (live run 3, 16 Oct): a child at or over their academy's consent age
// gives their own consent, so the guardian's Profile has no consent line for them.
describe('parent Profile: no consent line for a child who consents for themselves', () => {
  it('shows a line for the child the guardian approves, and none for one who decides alone', async () => {
    active = new Set([childA])
    server.use(http.post(endpoint('rpc/guardian_consent_applies'), async ({ request }) =>
      HttpResponse.json((await request.json() as { p_child: string }).p_child !== childB)))
    await open()
    expect(await screen.findByRole('button', { name: 'Withdraw consent for Amber Synthetic' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Consent for Indigo Synthetic' })).toBeNull())
    expect(screen.queryByText(/no active consent recorded for Indigo/)).not.toBeInTheDocument()
  })

  // Kostas's #352 review: an approval given at 14 carries over until the child chooses
  // (player_consent_required), so the guardian must still be able to withdraw it,
  // whatever guardian_consent_applies says.
  it('keeps the line and Withdraw for an approval that still counts after the child reaches the consent age', async () => {
    active = new Set([childA, childB])
    server.use(http.post(endpoint('rpc/guardian_consent_applies'), () => HttpResponse.json(false)))
    await open()
    expect(await screen.findByRole('button', { name: 'Withdraw consent for Indigo Synthetic' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Withdraw consent for Amber Synthetic' })).toBeInTheDocument()
  })

  it('keeps the line when it cannot tell (the old wording, never a guess to hide it)', async () => {
    active = new Set([childA])
    server.use(http.post(endpoint('rpc/guardian_consent_applies'), () => HttpResponse.json({ message: 'Synthetic unavailable' }, { status: 503 })))
    await open()
    expect(await screen.findByText('You have no active consent recorded for Indigo Synthetic.')).toBeInTheDocument()
  })
})

describe('parent Profile consent withdrawal through real App and SDK', () => {
  // TRAK-181 (live run 3, 16 Oct): no "Following" picker on Profile; one consent line per child.
  it('shows one consent section per child and no Following picker', async () => {
    await open()
    expect(await screen.findByRole('button', { name: 'Withdraw consent for Amber Synthetic' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Withdraw consent for Indigo Synthetic' })).toBeInTheDocument()
    expect(screen.getAllByRole('region', { name: /^Consent for / })).toHaveLength(2)
    expect(screen.queryByRole('combobox', { name: 'Following' })).not.toBeInTheDocument()
  })
  it('exposes the promised control, confirms the named child, and leaves the second child approved', async () => {
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw consent for Amber Synthetic' }))
    expect(writes).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Keep consent' }))
    expect(writes).toEqual([])
    await confirm()
    await screen.findByText('Your consent for Amber Synthetic has been withdrawn.')
    expect(writes).toEqual([{ parent: session.user.id, child: childA }])
    expect(active.has(childB)).toBe(true)
    // The other child's line is untouched.
    expect(within(section('Indigo Synthetic')).getByRole('button', { name: 'Withdraw consent for Indigo Synthetic' })).toBeEnabled()
    expect(within(section('Indigo Synthetic')).queryByText(/has been withdrawn/)).not.toBeInTheDocument()
  })
  it('drops the selected child history cache after withdrawal before the normal stale interval', async () => {
    await open()
    await userEvent.click(screen.getByRole('tab', { name: 'Home' }))
    // TRAK-194: Home lists no matches; its summary card is the cached match data on screen.
    await screen.findByRole('region', { name: 'Recorded matches summary' })
    expect(matchReads).toBe(1)
    await userEvent.click(screen.getByRole('tab', { name: 'Profile' }))
    await confirm()
    await screen.findByText('Your consent for Amber Synthetic has been withdrawn.')
    await userEvent.click(screen.getByRole('tab', { name: 'Home' }))
    await waitFor(() => expect(matchReads).toBe(2))
    expect(screen.queryByRole('region', { name: 'Recorded matches summary' })).not.toBeInTheDocument()
  })
  it("a confirmation for one child is only that child's, and never offers the other's", async () => {
    await open()
    await screen.findByRole('button', { name: 'Withdraw consent for Indigo Synthetic' })
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw consent for Amber Synthetic' }))
    expect(within(section('Amber Synthetic')).getByRole('button', { name: 'Confirm withdrawal for Amber Synthetic' })).toBeInTheDocument()
    expect(within(section('Indigo Synthetic')).queryByRole('button', { name: /Confirm withdrawal/ })).not.toBeInTheDocument()
    expect(within(section('Indigo Synthetic')).getByRole('button', { name: 'Withdraw consent for Indigo Synthetic' })).toBeInTheDocument()
    expect(writes).toEqual([])
  })
  it('accepts an idempotent zero response', async () => {
    response = 0; await open(); await confirm()
    await screen.findByText('Your consent for Amber Synthetic has been withdrawn.')
    expect(writes).toHaveLength(1)
  })
  it('reconciles a rejected write and can retry only after reading active status again', async () => {
    status = 503; await open(); await confirm()
    await screen.findByText(/Couldn.t confirm whether your consent was withdrawn/)
    expect(writes).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Check consent status' }))
    await screen.findByRole('button', { name: 'Withdraw consent for Amber Synthetic' })
    status = 200; await confirm()
    await screen.findByText('Your consent for Amber Synthetic has been withdrawn.')
    expect(writes).toHaveLength(2)
  })
  it('shows no active own approval without claiming the child is globally unapproved', async () => {
    active.delete(childA); await open()
    await screen.findByText('You have no active consent recorded for Amber Synthetic.')
    expect(within(section('Amber Synthetic')).queryByRole('button', { name: /Withdraw consent for/ })).not.toBeInTheDocument()
    expect(writes).toEqual([])
  })
  it('does not turn a failed status read into no approval and provides a working retry', async () => {
    readFailure = true; await open()
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2))
    expect(screen.queryByText(/You have no active consent/)).not.toBeInTheDocument()
    readFailure = false
    await userEvent.click(within(section('Amber Synthetic')).getByRole('button', { name: 'Check consent status' }))
    await screen.findByRole('button', { name: 'Withdraw consent for Amber Synthetic' })
  })
  it.each([null, -1, '1'])('reconciles an ambiguous reply %j before offering another write', async reply => {
    response = reply; await open(); await confirm()
    await screen.findByText(/Couldn.t confirm whether your consent was withdrawn/)
    expect(screen.queryByRole('button', { name: /Confirm withdrawal/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Check consent status' }))
    await screen.findByText('You have no active consent recorded for Amber Synthetic.')
    expect(writes).toHaveLength(1)
  })
  it("does not repeat a pending write, and its result lands on that child's line only", async () => {
    hold = new Promise(resolve => { release = resolve }); await open(); await confirm()
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(screen.getByRole('button', { name: 'Withdrawing…' })).toBeDisabled()
    expect(within(section('Indigo Synthetic')).getByRole('button', { name: 'Withdraw consent for Indigo Synthetic' })).toBeEnabled()
    await act(async () => { release!() })
    await within(section('Amber Synthetic')).findByText('Your consent for Amber Synthetic has been withdrawn.')
    expect(within(section('Indigo Synthetic')).queryByText(/has been withdrawn/)).not.toBeInTheDocument()
    expect(writes).toEqual([{ parent: session.user.id, child: childA }])
  })
  it('keeps an in-flight write bound to the parent who confirmed it', async () => {
    hold = new Promise(resolve => { release = resolve }); await open(); await confirm()
    await waitFor(() => expect(writes).toHaveLength(1))
    const first = session.user.id; session = makeSession()
    await act(async () => { await supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token }) })
    await screen.findByRole('button', { name: 'Withdraw consent for Amber Synthetic' })
    await act(async () => { release!() })
    expect(writes).toEqual([{ parent: first, child: childA }])
    expect(screen.queryByText(/has been withdrawn/)).not.toBeInTheDocument()
  })
})
