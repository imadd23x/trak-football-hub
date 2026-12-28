/**
 * TRAK-1043 (Imad, 28 Dec): Trak records nothing about what a person opens. A made-up player, parent and coach sign in
 * and open their pages: no request carries a usage record, and the browser keeps no "session open" marker. The one
 * thing left is on the server: a parent's report is handed over by open_family_report() when its page opens, once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../tests/support/render-app'
import { signInAs } from '../../../tests/support/session'
import { server } from '../../../tests/msw/server'
import { parentReports, rpc, rpcRows, table, SUPABASE_URL } from '../../../tests/msw/supabase'

let n = 0
// A new child for each test: the app keeps what it has read.
let CHILD = ''
const report = (id: string, report_day: string) => ({
  evaluation_id: id, sent_at: `${report_day}T18:00:00Z`, note: 'A brave month.',
  report: { squad_player_id: 'sq-1043', player_name: 'Franco Baresi', squad: 'U16', season_starts_on: '2026-08-01',
    period_from: '2026-08-01', report_day, last_report_day: null, before_season: null, matches: [],
    objectives: [{ id: 'o1', title: 'Scan before receiving', at_last_report: null, now: 'on_track' }],
    trainings: { attended: 6, total: 8 },
    assessments: [{ id: `a-${id}`, day: report_day, work_rate: 8, technical: 7, physical: 7, coachability: 8, attitude: 7, tactical: 7 }] },
})
const REPORTS = [report('ev-sep', '2026-09-27'), report('ev-oct', '2026-10-25')]

let sent: { url: string; body: string }[] = []
const listen = async ({ request }: { request: Request }) => {
  const copy = request.clone()
  sent.push({ url: copy.url, body: copy.method === 'GET' ? '' : await copy.text() })
}
/** Every key ever written to the browser's storage, even if removed since. */
let stored: string[] = []

const realMatchMedia = window.matchMedia
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear()
  sent = []; stored = []; CHILD = `child-1043-${++n}`
  const setItem = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) { stored.push(key); setItem.call(this, key, value) })
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: false })) as typeof window.matchMedia
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390)
  server.events.on('request:start', listen)
  server.use(
    table('squad_players', [{ id: 'sq-1043', coach_user_id: 'coach-1043', player_name: 'Franco Baresi', age_group: 'U16', linked_player_id: CHILD }]),
    table('coach_assessments', []), table('recognition_awards', []), table('matches', []), table('game_for_player', []),
    table('game_for_family', []), table('game_review_for_family', []), table('event_absences', []),
    table('notification_settings', []), table('player_parent_links', [{ player_user_id: CHILD }]), table('parental_consents', []),
    table('player_details', [{ position: 'Defender', current_club: 'Rehearsal FC', age_group: 'U16' }]), table('coach_shared_feedback', []),
    table('report_for_player', REPORTS), ...parentReports(REPORTS),
    rpcRows('child_events', []), rpcRows('season_plan_for_player', []), rpcRows('family_training_history', []),
    rpcRows('family_academy', [{ name: 'Rehearsal FC', logo_url: null }]), rpcRows('child_training_attendance', []),
    rpcRows('get_children_awaiting_consent', []), rpcRows('get_roster_children_awaiting_consent', []),
    rpcRows('get_my_child_logins', []), rpcRows('get_my_approved_children_awaiting_signup', []),
    rpc('evaluation_progress', () => []), rpc('guardian_consent_applies', () => true),
    rpc('get_player_invites_for_current_user', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look'),
    // Answered, so an old-style write would succeed and be caught below rather than fail unseen.
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, () => new HttpResponse(null, { status: 201 })),
  )
})
afterEach(() => { cleanup(); server.events.removeAllListeners(); window.matchMedia = realMatchMedia; vi.restoreAllMocks(); delete document.documentElement.dataset.layout })

function signIn(role: 'player' | 'parent' | 'coach', full_name: string) {
  const id = role === 'player' ? CHILD : `${role}-1043-${n}`
  signInAs({ id })
  server.use(http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
    const me = { id: 'p', user_id: id, role, full_name, nationality: null }
    if ((new URL(request.url).searchParams.get('user_id') ?? '').includes(id)) return HttpResponse.json(request.headers.get('Accept')?.includes('pgrst.object') ? me : [me])
    return HttpResponse.json([{ user_id: CHILD, full_name: 'Franco Baresi' }, { user_id: 'coach-1043', full_name: 'Arrigo Sacchi' }])
  }))
}

const opens = () => sent.filter(({ url }) => url.endsWith('/rpc/open_family_report')).map(({ body }) => JSON.parse(body) as unknown)
function expectNoUsageRecord() {
  expect(sent.length).toBeGreaterThan(0)
  expect(sent.filter(({ url, body }) => /telemetry|app_opened|feedback_opened|assessment_viewed|alert_opened|assessment_submitted/.test(url + body))).toEqual([])
  expect(stored.filter(key => key.includes('session_open'))).toEqual([])
}

describe('TRAK-1043: nothing records what a person opens', () => {
  it('a player opens Home and a report: no usage record, no marker, and no note on the server', async () => {
    signIn('player', 'Franco Baresi')
    renderApp('/player/home')
    await userEvent.click(within(await screen.findByRole('region', { name: 'Latest report' }, { timeout: 5000 })).getByRole('link', { name: /Open report/ }))
    await screen.findByRole('heading', { name: 'October report', level: 1 })
    expect(opens()).toEqual([])
    expectNoUsageRecord()
  }, 15_000)

  it("a parent opens Home, the bell and a report: only the report is asked for, by that child and report day", async () => {
    signIn('parent', 'Regina Baresi')
    renderApp('/parent/home')
    const card = await screen.findByRole('region', { name: 'Latest report' }, { timeout: 5000 })
    await userEvent.click(screen.getByRole('button', { name: /^Alerts/ }))
    await screen.findByRole('dialog', { name: 'Alerts' })
    await userEvent.keyboard('{Escape}')
    // Home has the bands; the server hasn't handed over the report yet.
    expect(opens()).toEqual([])
    await userEvent.click(within(card).getByRole('link', { name: /Open report/ }))
    await screen.findByRole('heading', { name: 'October report', level: 1 })
    expect(await screen.findByText('Scan before receiving')).toBeInTheDocument()
    await waitFor(() => expect(opens()).toEqual([{ p_child: CHILD, p_evaluation_id: 'ev-oct' }]))
    expectNoUsageRecord()
  }, 15_000)

  it("a parent's lists ask for a report's day and bands, never the report", async () => {
    signIn('parent', 'Regina Baresi')
    renderApp('/parent/home')
    await screen.findByRole('region', { name: 'Latest report' }, { timeout: 5000 })
    const lists = sent.filter(({ url }) => url.includes('/report_for_family')).map(({ url }) => new URL(url).searchParams.get('select'))
    expect(lists.length).toBeGreaterThan(0)
    for (const select of lists) expect(select?.split(',')).toEqual(['evaluation_id', 'sent_at', 'squad_player_id', 'report_day:report->>report_day', 'assessments:report->assessments', 'before_season:report->before_season'])
  }, 15_000)

  it('a report that fails to load says so, with Retry', async () => {
    signIn('parent', 'Regina Baresi')
    server.use(http.post(`${SUPABASE_URL}/rest/v1/rpc/open_family_report`, () => HttpResponse.json({ message: 'down' }, { status: 400 })))
    renderApp('/parent/report/ev-oct')
    expect(await screen.findByRole('button', { name: /retry|try again/i }, { timeout: 10_000 })).toBeInTheDocument()
  }, 20_000)

  it('a coach signs in and opens Home: no usage record and no marker', async () => {
    signIn('coach', 'Arrigo Sacchi')
    renderApp('/coach/home')
    await waitFor(() => expect(sent.some(({ url }) => url.includes('/rest/v1/profiles'))).toBe(true))
    await waitFor(() => expect(sent.length).toBeGreaterThan(5), { timeout: 5000 })
    await new Promise(resolve => setTimeout(resolve, 500))
    expectNoUsageRecord()
  }, 15_000)
})
