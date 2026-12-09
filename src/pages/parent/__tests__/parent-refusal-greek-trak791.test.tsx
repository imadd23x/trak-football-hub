/**
 * TRAK-791 (Languages extra 3, Kostas 9 Dec): a parent reading Trak in Greek who is told no by the database (here: the
 * event has started) reads why in Greek. The fixtures are TRAK-137's.
 */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import family from '@/locales/el/family.json'
import refusals from '@/locales/el/refusals.json'
import { ParentChildrenProvider } from '@/contexts/ParentChildrenContext'
import ParentEvent from '../ParentEvent'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../tests/msw/supabase'

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'parent-a', email: 'parent-a@test.invalid' },
    profile: { full_name: 'Test Parent', role: 'parent' },
    signOut: vi.fn(), refreshProfile: vi.fn(),
  }),
}))
vi.mock('@/lib/telemetry', () => ({ trackEvent: vi.fn() }))

const endpoint = (name: string) => `${SUPABASE_URL}/rest/v1/${name}`
const event = (extra: Record<string, unknown> = {}) => ({
  id: 'ev-1', event_type: 'training', title: 'Training', event_date: '2099-11-14', start_time: '10:00:00',
  starts_at: '2099-11-14T06:00:00Z', meet_time: null, venue: 'Main pitch', kit: null, opponent: null,
  home_away: null, status: 'scheduled', cancel_reason: null, sequence: 0, family_note: null, ...extra,
})

let EVENT: Record<string, unknown>
// event_absences rows, keyed by squad row: Alex-squad and Zara-squad share the event.
let ABSENCES: { event_id: string; squad_player_id: string; reason: string | null }[]
let failAbsenceRead: boolean
let refuseReport: string | null
let calls: { fn: string; body: Record<string, unknown> }[]

beforeEach(() => {
  EVENT = event(); ABSENCES = []; failAbsenceRead = false; refuseReport = null; calls = []
  server.use(
    http.get(endpoint('player_parent_links'), () => HttpResponse.json([{ player_user_id: 'Alex' }, { player_user_id: 'Zara' }])),
    http.get(endpoint('profiles'), ({ request }) => {
      const filter = new URL(request.url).searchParams.get('user_id') ?? ''
      return HttpResponse.json(['Alex', 'Zara'].filter(id => filter.includes(id)).map(user_id => ({ user_id, full_name: user_id })))
    }),
    http.get(endpoint('squad_players'), ({ request }) => {
      const child = new URL(request.url).searchParams.get('linked_player_id')?.replace(/^eq\./, '')
      return HttpResponse.json(child ? [{ id: `${child}-squad` }] : [])
    }),
    http.get(endpoint('event_absences'), ({ request }) => {
      if (failAbsenceRead) return HttpResponse.json({ code: 'XX000', message: 'unavailable' }, { status: 500 })
      const ids = new URL(request.url).searchParams.get('squad_player_id') ?? ''
      return HttpResponse.json(ABSENCES.filter(row => ids.includes(row.squad_player_id)))
    }),
    http.post(endpoint('rpc/child_events'), ({ request }) => {
      const out = [EVENT]
      return (request.headers.get('Accept') ?? '').includes('vnd.pgrst.object') ? HttpResponse.json(out[0]) : HttpResponse.json(out)
    }),
    http.post(endpoint('rpc/report_cant_make_it'), async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      calls.push({ fn: 'report', body })
      if (refuseReport) return HttpResponse.json({ code: '42501', message: refuseReport }, { status: 403 })
      ABSENCES.push({ event_id: String(body.p_event_id), squad_player_id: `${body.p_child}-squad`, reason: (body.p_reason as string) ?? null })
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(endpoint('rpc/undo_cant_make_it'), async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      calls.push({ fn: 'undo', body })
      ABSENCES = ABSENCES.filter(row => row.squad_player_id !== `${body.p_child}-squad`)
      return new HttpResponse(null, { status: 204 })
    }),
  )
})
const clients: QueryClient[] = []
afterEach(async () => { cleanup(); clients.splice(0).forEach(c => c.clear()); await i18n.changeLanguage(SOURCE_LANGUAGE) })

function renderEvent() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } })
  clients.push(client)
  return render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/parent/event/ev-1']}>
    <ParentChildrenProvider><Routes><Route path="/parent/event/:id" element={<ParentEvent />} /></Routes></ParentChildrenProvider>
  </MemoryRouter></QueryClientProvider>)
}

describe('TRAK-791: a refusal in the parent\'s language', () => {
  it('shows the database\'s refusal in Greek, and records nothing', async () => {
    await showLanguage('el')
    refuseReport = 'This event has started; tell the coach directly'
    const user = userEvent.setup()
    renderEvent()
    await user.click(await screen.findByRole('button', { name: family.cantMakeIt_parent }))
    await user.click(screen.getByRole('button', { name: family.tellCoach_parent }))
    expect(await screen.findByRole('alert')).toHaveTextContent(refusals.absenceStarted)
    expect(ABSENCES).toEqual([])
  })

  it('shows a refusal Trak has no words for as the database said it', async () => {
    await showLanguage('el')
    refuseReport = 'A brand new rule'
    const user = userEvent.setup()
    renderEvent()
    await user.click(await screen.findByRole('button', { name: family.cantMakeIt_parent }))
    await user.click(screen.getByRole('button', { name: family.tellCoach_parent }))
    expect(await screen.findByRole('alert')).toHaveTextContent('A brand new rule')
  })
})
