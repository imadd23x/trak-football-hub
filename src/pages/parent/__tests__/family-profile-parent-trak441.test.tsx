/**
 * TRAK-441 slice 6, TRAK-992 (one Settings design), behind the academy's family_look switch: the parent's Profile. Who
 * they are, Your children (each opening that child's page, with the consent withdrawal and the child's login), then
 * the Settings rows every role has. Nothing on it names a job or a note. With the switch off, today's Profile. Test
 * people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

let n = 0
let PARENT = { id: 'season-profile-parent' }
const CHILD = 'child-giourkas-sp'
const NOTE = 'Tires after an hour; keep it between us.'
let switchOn = true
let noteReads = 0
const realMatchMedia = window.matchMedia
function screenIs(laptop: boolean) {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(laptop ? 1440 : 390)
}

const PLAN = {
  squad_player_id: 'sq-sp', squad: 'U16', coach_name: 'Otto Rehhagel', time_zone: 'Asia/Dubai',
  starts_on: '2098-09-01', ends_on: '2099-06-30', eval_every: 'month', eval_day: 0, last_evaluation_on: null,
  position: 'Right back', also_plays: ['Centre back'], roles: [],
  season_objectives: [{ id: 'so-1', place: 1, title: 'Win the ball back in their half', looks_like: 'We press as a unit.' }],
  objectives: [{ id: 'po-1', slot: 1, title: 'Deliver from wide areas', status: 'open', current: 'on_track', supports: null,
    history: [{ due_on: '2026-10-11', status: 'not_yet' }, { due_on: '2026-11-08', status: 'on_track' }] }],
  is_new: false, shared_at: '2098-09-01T10:00:00Z',
}
const EVALUATION = { id: 'eval-sp', squad_player_id: 'sq-sp', session_id: null, evaluation_id: 'ev-1', created_at: '2026-11-08T10:00:00Z',
  coach_user_id: 'coach-sp', coach_rating: 7.5, work_rate: 9.2, tactical: 7.1, attitude: 8.2, technical: 7.4, physical: 6.3, coachability: 8.5,
  private_note: NOTE }

beforeEach(() => {
  localStorage.clear()
  switchOn = true
  noteReads = 0
  PARENT = { id: `season-profile-parent-${++n}` }
  signInAs(PARENT)
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
      const asked = new URL(request.url).searchParams.get('user_id') ?? ''
      if (asked.includes(PARENT.id)) return HttpResponse.json({ id: 'p', user_id: PARENT.id, role: 'parent', full_name: 'Eleni Seitaridi', nationality: null })
      return HttpResponse.json([{ user_id: CHILD, full_name: 'Giourkas Seitaridis' }])
    }),
    http.get(`${SUPABASE_URL}/rest/v1/coach_assessments`, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')
      const found = [EVALUATION].filter(row => !id || id === `eq.${row.id}`)
      return HttpResponse.json(request.headers.get('accept')?.includes('vnd.pgrst.object') ? (found[0] ?? null) : found)
    }),
    http.get(`${SUPABASE_URL}/rest/v1/coach_shared_feedback`, () => { noteReads++; return HttpResponse.json([{ body: NOTE }]) }),
    table('player_parent_links', [{ player_user_id: CHILD }]),
    table('player_details', [{ position: 'Defender', current_club: 'Rehearsal FC', age_group: 'U16' }]),
    table('parental_consents', [{ id: '7b0e3c3a-4a3c-4a6b-9d2a-3d1f0c2b1a11' }]), table('squad_players', [{ id: 'sq-sp', coach_user_id: 'coach-sp' }]),
    table('recognition_awards', []), table('matches', []), table('game_for_family', []), table('game_review_for_family', []),
    table('notification_settings', [{ event_reminders: true }]),
    rpcRows('child_events', []), rpcRows('family_training_history', []), rpcRows('get_children_awaiting_consent', []),
    rpcRows('get_roster_children_awaiting_consent', []), rpcRows('get_my_child_logins', []), rpcRows('get_my_approved_children_awaiting_signup', []),
    // The guardian made two logins: Giourkas's, and one for a child who hasn't signed in yet.
    rpcRows('get_my_child_credentials', [{ roster_child_id: '7b0e3c3a-4a3c-4a6b-9d2a-3d1f0c2b1a21', first_name: 'Giourkas', username: 'giourkas2' },
      { roster_child_id: '7b0e3c3a-4a3c-4a6b-9d2a-3d1f0c2b1a22', first_name: 'Vasilis', username: 'vasilis19' }]),
    rpcRows('season_plan_for_player', [PLAN]), rpc('mark_season_plan_seen', () => null),
    rpc('evaluation_progress', () => [{ assessment_id: 'eval-sp', due_on: '2026-11-08', objectives: PLAN.objectives.map(o => ({ id: o.id, title: o.title, status: 'on_track', history: o.history })) }]),
    rpcRows('family_academy', [{ name: 'Rehearsal FC', logo_url: null }]),
    rpcRows('my_calendar_link', [{ created_at: '2026-11-01T10:00:00Z', last_fetched_at: '2026-11-15T10:00:00Z' }]),
    rpc('guardian_consent_applies', () => true),
    rpc('family_feature_on', ({ p_feature }) => switchOn && p_feature === 'family_look'),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; vi.restoreAllMocks(); delete document.documentElement.dataset.layout })

const BAND_WORDS = /Exceptional|Good|Steady|Developing|Difficult/ // TRAK-556: the five bands
/** A parent's page never has the coach's note, the job, or the words for them. */
function expectNothingHeldBack() {
  const shown = document.body.textContent ?? ''
  expect(shown).not.toContain(NOTE)
  expect(shown).not.toMatch(/\b(jobs?|notes?)\b/i)
}

const at = () => window.location.pathname

describe("TRAK-441 slice 6, TRAK-992: the parent's Profile", () => {
  it('who they are, Your children, then the Settings rows; no Consent, Settings or Sign out row', async () => {
    screenIs(false)
    renderApp('/parent/profile')
    expect(await screen.findByRole('heading', { level: 1, name: 'Profile' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getAllByText('Eleni Seitaridi').length).toBeGreaterThan(0)
    expect(await screen.findByText('Rehearsal FC')).toBeInTheDocument()
    const children = await screen.findByRole('region', { name: 'Your children' })
    // A child's row opens that child's page.
    const child = await within(children).findByRole('link', { name: /Giourkas Seitaridis/ })
    expect(child).toHaveAttribute('href', `/parent/profile/child/${CHILD}`)
    expect(await within(child).findByText('U16, Right back')).toBeInTheDocument()
    expect(await within(child).findByText('Consent given')).toBeInTheDocument()
    // A login whose child hasn't signed in yet has no page to sit on, so it stays here; Giourkas's is on his page.
    expect(await within(children).findByRole('region', { name: "Vasilis's login" })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: "Giourkas's login" })).toBeNull()

    const rows = within(screen.getByRole('region', { name: 'Settings' })).getByRole('navigation', { name: 'Settings' })
    await within(rows).findByText('In your calendar')
    await within(rows).findByText('On')
    expect(within(rows).getAllByRole('listitem').map(row => row.textContent)).toEqual([
      'Your details', 'LanguageEnglish', 'NotificationsOn', 'CalendarIn your calendar', 'How Trak works', 'Account',
    ])
    for (const [name, row] of [['Your details', 'details'], ['Language', 'language'], ['Notifications', 'notifications'], ['Calendar', 'calendar'], ['Account', 'account']]) {
      expect(within(rows).getByRole('link', { name: new RegExp(name) })).toHaveAttribute('href', `/parent/profile/${row}`)
    }
    expect(within(rows).getByRole('link', { name: 'How Trak works' })).toHaveAttribute('href', '/how-it-works')
    expect(screen.queryByRole('button', { name: 'Consent' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Withdraw consent/ })).toBeNull()
    expect(screen.queryByText('CONNECTIONS')).toBeNull()
    expectNothingHeldBack()
  })

  it("a child's page: squad, position and coach, this guardian's consent with its withdrawal, and the child's login", async () => {
    screenIs(false)
    renderApp(`/parent/profile/child/${CHILD}`)
    expect(await screen.findByRole('heading', { level: 1, name: 'Giourkas Seitaridis' }, { timeout: 5000 })).toBeInTheDocument()
    for (const value of ['U16', 'Right back', 'Otto Rehhagel']) expect(await screen.findByText(value)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Withdraw consent for Giourkas Seitaridis' })).toBeInTheDocument()
    const login = await screen.findByRole('region', { name: "Giourkas's login" })
    expect(within(login).getByText('giourkas2')).toBeInTheDocument()
    expect(within(login).getByRole('button', { name: 'Set a new password' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: "Vasilis's login" })).toBeNull()
    // The way back to Profile, once the page's outline, which has it too, is gone (TRAK-990).
    await waitFor(() => expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/parent/profile'))
    expectNothingHeldBack()
  })

  it('a row is its own page on a phone, with Sign out in Account; a child who is not theirs leads back to Profile', async () => {
    screenIs(false)
    renderApp('/parent/profile/account')
    expect(await screen.findByRole('heading', { level: 1, name: 'Account' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your children' })).toBeNull()
    cleanup()
    renderApp('/parent/profile/child/someone-else')
    await screen.findByRole('region', { name: 'Your children' }, { timeout: 5000 })
    expect(at()).toBe('/parent/profile')
  })

  it("a laptop: the rows beside the opened row; a parent's /settings links open the row on Profile", async () => {
    screenIs(true)
    renderApp('/settings#language')
    const rows = await screen.findByRole('navigation', { name: 'Settings' }, { timeout: 5000 })
    expect(at()).toBe('/parent/profile/language')
    expect(within(rows).getByRole('link', { name: /Language/ })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true')
    // The page around it is still Profile.
    expect(await screen.findByRole('region', { name: 'Your children' })).toBeInTheDocument()
    cleanup()
    // An old link to a row that moved (Family, Consent) opens Profile.
    renderApp('/settings#consent')
    await screen.findByRole('region', { name: 'Your children' }, { timeout: 5000 })
    expect(at()).toBe('/parent/profile')
  })

  it("with the switch off: today's Profile", async () => {
    switchOn = false
    screenIs(false)
    renderApp('/parent/profile')
    expect(await screen.findByText('CONNECTIONS', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Withdraw consent for Giourkas Seitaridis' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Your children' })).toBeNull())
  })
})
