/**
 * TRAK-639 (Club drills 3/7, parent TRAK-636): the Club drills page. The academy's own drills in All drills' look,
 * grouped as the staff group them (Attacking, Defending, Attacking and defending, Set pieces), with those groups as the
 * filters, a search through club drills only, and on each card the club's picture, players · time, how many of the
 * coach's trainings used it, and the bookmark (My drills). The drills here are invented. Test people are named after
 * footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

let n = 0
let COACH = { id: 'coach-639' }
const ORG = 'org-639'
const row = (i: number, extra: Record<string, unknown> = {}) => ({
  id: `club-${i}`, organization_id: ORG, name: `Club drill ${i}`, their_name: '', kind: 'game', club_group: 'attacking',
  time_label: '6×3′', minutes: 18, players: '23 + 2 GK', pitches: '1', area: '', why: 'Play forward quickly.',
  how: ['Two teams to goals.'], watch: ['First touch forward.'], pictures: [`${ORG}/club-${i}/1.jpg`], position: i,
  created_at: '2026-11-29T00:00:00Z', updated_at: '2026-11-29T00:00:00Z', ...extra,
})
const DRILLS = [
  row(1, { name: 'Press the receiver', kind: 'skill', club_group: 'defending', time_label: '4×2′', players: '20 players' }),
  row(2, { name: 'Wide overload' }),
  row(3, { name: 'Half-pitch game', club_group: 'both' }),
  row(4, { name: 'Corner routines', kind: 'setpieces', club_group: 'setpieces', time_label: '2×15′' }),
  row(5, { name: 'Third-man run', position: 0 }),
]
/** Two saved trainings used "Wide overload"; one used "Press the receiver". */
const USES = [
  { event_id: 'ev-1', club_drill: 'club-2' }, { event_id: 'ev-2', club_drill: 'club-2' }, { event_id: 'ev-2', club_drill: 'club-2' },
  { event_id: 'ev-1', club_drill: 'club-1' },
]

function bookmarks(start: string[]) {
  let rows = start.map(d => ({ drill: d, created_at: '2026-11-29T00:00:00Z' }))
  const added: string[] = []
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/coach_drill_bookmarks`, () => HttpResponse.json([...rows].reverse())),
    http.post(`${SUPABASE_URL}/rest/v1/coach_drill_bookmarks`, async ({ request }) => {
      const body = await request.json() as { drill: string }
      added.push(body.drill)
      rows = [...rows, { drill: body.drill, created_at: new Date().toISOString() }]
      return new HttpResponse(null, { status: 201 })
    }),
  )
  return added
}

beforeEach(() => {
  COACH = { id: `coach-639-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Rui Costa', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U23', organization_id: ORG }]),
    table('organizations', [{ id: ORG, name: 'Lisbon Athletic', logo_url: null }]),
    // TRAK-640: "Used in" reads the trainings' titles and times.
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, () => HttpResponse.json(['ev-1', 'ev-2'].map((id, i) => ({
      id, title: `Training ${i + 1}`, starts_at: `2026-11-0${i + 6}T10:30:00Z`, event_date: `2026-11-0${i + 6}`, start_time: '10:30:00' })))),
    table('squad_player_profiles', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('training_plans', []), table('training_notes', []), table('training_plan_drafts', []), table('coach_drills', []),
    table('training_plan_practices', USES),
    table('squad_players', Array.from({ length: 12 }, (_, i) => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `P ${i}`, age_group: 'U23', status: 'active' }))),
    table('club_drills', [...DRILLS].sort((a, b) => a.position - b.position)),
    rpc('feature_on', () => true),
    http.post(`${SUPABASE_URL}/storage/v1/object/sign/club-drills`, async ({ request }) => {
      const { paths } = await request.json() as { paths: string[] }
      return HttpResponse.json(paths.map(path => ({ path, signedURL: `/object/sign/club-drills/${path}?token=t`, error: null })))
    }),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

const names = (list: HTMLElement) => within(list).getAllByRole('link').map(a => a.querySelector('span > span')?.textContent)

describe('TRAK-639: the Club drills page', { timeout: 20_000 }, () => {
  it('the club\'s drills grouped as the staff group them, in the club\'s order, with what\'s on each card', async () => {
    bookmarks([])
    renderApp('/coach/training/drills/club')
    expect(await screen.findByRole('heading', { level: 1, name: 'Club drills' })).toBeInTheDocument()
    expect(await screen.findByText('Lisbon Athletic’s own drills, from your staff’s training plans. Only your club sees them.')).toBeInTheDocument()
    const groups = await screen.findAllByRole('heading', { level: 2 })
    expect(groups.map(h => h.textContent)).toEqual(['Attacking', 'Defending', 'Attacking and defending', 'Set pieces'])
    const attacking = within(screen.getByRole('region', { name: 'Attacking' })).getByRole('list')
    expect(names(attacking)).toEqual(['Third-man run', 'Wide overload'])
    const wide = within(attacking).getByRole('link', { name: /Wide overload/ })
    expect(wide).toHaveAttribute('href', '/coach/training/drills/club/club-2')
    expect(within(wide).getByText('Game related')).toBeInTheDocument()
    expect(within(wide).getByText('23 + 2 GK · 6×3′')).toBeInTheDocument()
    expect(await within(wide).findByText('Used in 2 trainings')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Defending' })).getByText('Used in 1 training')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Set pieces' })).getByText('Used in 0 trainings')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Set pieces' })).getByText('Set pieces', { selector: 'a span span' })).toBeInTheDocument()
  })

  it('the filters are the staff\'s groups; one at a time, kept in the address', async () => {
    bookmarks([])
    const user = userEvent.setup()
    renderApp('/coach/training/drills/club')
    await screen.findByRole('region', { name: 'Attacking' })
    await user.click(screen.getByRole('button', { name: 'Defending' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Attacking' })).toBeNull())
    expect(screen.getAllByRole('link', { name: /Press the receiver/ })).toHaveLength(1)
    expect(window.location.search).toBe('?show=defending')
  })

  it('the search looks only through club drills', async () => {
    bookmarks([])
    const user = userEvent.setup()
    renderApp('/coach/training/drills/club')
    await screen.findByRole('region', { name: 'Attacking' })
    await user.type(screen.getByRole('searchbox', { name: 'Search drills' }), 'overload')
    const found = await screen.findByRole('list', { name: 'Club drills found' })
    expect(names(found)).toEqual(['Wide overload'])
    await user.clear(screen.getByRole('searchbox', { name: 'Search drills' }))
    await user.type(screen.getByRole('searchbox', { name: 'Search drills' }), 'rondo')
    expect(await screen.findByText(/No drills match/)).toBeInTheDocument()
  })

  it('no club drills (or the switch off): says so', async () => {
    bookmarks([])
    server.use(table('club_drills', []))
    renderApp('/coach/training/drills/club')
    expect(await screen.findByText('Your club has no drills here yet.')).toBeInTheDocument()
  })
})

describe('TRAK-639: club drills in Saved drills (TRAK-935: once My drills)', { timeout: 20_000 }, () => {
  it('the bookmark saves a club drill, and Saved drills shows it', async () => {
    const added = bookmarks([])
    const user = userEvent.setup()
    renderApp('/coach/training/drills/club')
    await user.click(await screen.findByRole('button', { name: /Save drill.*Wide overload/ }))
    await waitFor(() => expect(added).toEqual(['c:club-2']))
    renderApp('/coach/training/drills?show=saved')
    const list = await screen.findByRole('region', { name: /^Saved drills\s*1$/ })
    await waitFor(() => expect(within(list).getAllByRole('list').map(names)).toEqual([['Wide overload']]))
  })

  it('the Drills tab counts saved club drills, and shows them first', async () => {
    bookmarks(['c:club-2', 'lib-keep-the-ball'])
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    const saved = await screen.findByRole('button', { name: /^Saved drills\s*2$/ })
    expect(saved).toHaveAttribute('aria-pressed', 'false')
    await user.click(saved)
    const list = await screen.findByRole('region', { name: /^Saved drills\s*2$/ })
    await waitFor(() => expect(within(list).getAllByRole('list').map(names)).toEqual([['Wide overload'], ['Keep the ball']]))
  })
})
