/**
 * TRAK-638 (Club drills 2/7, parent TRAK-636): Training › Drills gets a third tile, Club drills, when the academy has
 * its own drills, and Find a drill finds them first, with the club's picture. No club drills (or the switch off, which
 * the database turns into none): the tab is as before. The drills here are invented. Test people are named after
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
import { LIBRARY } from '@/lib/training/library'
import { searchClubDrills, clubDrillFromRow, playersAndTime } from '@/lib/training/club'

let n = 0
let COACH = { id: 'coach-638' }
const ORG = 'org-638'
const row = (i: number, extra: Record<string, unknown> = {}) => ({
  id: `club-${i}`, organization_id: ORG, name: `Club drill ${i}`, their_name: '', kind: 'skill', club_group: 'defending',
  time_label: '4×2′', minutes: 8, players: '20 players', pitches: '2', area: '', why: 'Win it back fast.',
  how: ['The coach starts each go.'], watch: ['Stay on your feet.'], pictures: [`${ORG}/club-${i}/1.jpg`], position: i,
  created_at: '2026-11-29T00:00:00Z', updated_at: '2026-11-29T00:00:00Z', ...extra,
})
const DRILLS = [
  row(1, { name: 'Press the receiver', their_name: 'Pressão ao recetor', how: ['Two touches, then press.'] }),
  row(2, { name: 'Wide overload', kind: 'game', club_group: 'attacking', time_label: '2×12′', players: '20 + 2 GK' }),
]
/** Signed links for the club's pictures, as Storage answers them. */
const signing = http.post(`${SUPABASE_URL}/storage/v1/object/sign/club-drills`, async ({ request }) => {
  const { paths } = await request.json() as { paths: string[] }
  return HttpResponse.json(paths.map(path => ({ path, signedURL: `/object/sign/club-drills/${path}?token=t`, error: null })))
})

beforeEach(() => {
  COACH = { id: `coach-638-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Eusébio', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U23', organization_id: ORG }]),
    table('organizations', [{ id: ORG, name: 'Lisbon Athletic', logo_url: null }]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, () => HttpResponse.json([])),
    table('squad_player_profiles', []), table('training_plan_practices', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []), table('training_plans', []),
    table('training_notes', []), table('training_plan_drafts', []), table('coach_drill_bookmarks', []), table('coach_drills', []),
    table('squad_players', Array.from({ length: 12 }, (_, i) => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `P ${i}`, age_group: 'U23', status: 'active' }))),
    rpc('feature_on', () => true),
    signing,
  )
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

// TRAK-929: the tiles left; Club drills is in the Drills tab's one menu, and every club drill is in the list.
describe('TRAK-638: Club drills on the Drills tab', { timeout: 20_000 }, () => {
  it('an academy with club drills: each in its kind, before the Library\'s; the count covers both; Club drills in the menu', async () => {
    server.use(table('club_drills', DRILLS))
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    const list = await screen.findByRole('region', { name: new RegExp(`^All drills\\s*${LIBRARY.length + 2}$`) })
    const firstOf = (kind: string) => within(within(list).getByRole('region', { name: new RegExp(`^${kind}\\s*\\d+$`) })).getAllByRole('link')[0]
    expect(firstOf('Skill')).toHaveAttribute('href', '/coach/training/drills/club/club-1')
    expect(firstOf('Game related')).toHaveAttribute('href', '/coach/training/drills/club/club-2')
    await user.click(screen.getByRole('button', { name: 'My drills and more' }))
    // Kostas, 28 Nov: between My drills and the rest.
    expect(within(await screen.findByRole('menu')).getAllByRole('menuitem').map(item => item.textContent))
      .toEqual(['My drills · 0', 'Club drills', 'Individual work', 'Goalkeeping', 'Change any practice'])
    await user.click(screen.getByRole('menuitem', { name: 'Club drills' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/training/drills/club'))
  })

  it('no club drills (or the switch off): no Club drills, and the count is the Library\'s', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    expect(await screen.findByRole('region', { name: new RegExp(`^All drills\\s*${LIBRARY.length}$`) })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'My drills and more' }))
    await screen.findByRole('menu')
    expect(screen.queryByRole('menuitem', { name: 'Club drills' })).toBeNull()
  })
})

describe('TRAK-638: the search finds club drills first', { timeout: 20_000 }, () => {
  it('club drills come first in their kind, with the club picture, then the Trak Library', async () => {
    server.use(table('club_drills', DRILLS))
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    const list = await screen.findByRole('region', { name: new RegExp(`^All drills\\s*${LIBRARY.length + 2}$`) })
    await user.type(screen.getByRole('searchbox', { name: 'Search drills' }), 'press')
    const skill = () => within(within(list).getByRole('region', { name: /^Skill\s*\d+$/ })).getAllByRole('link')
    await waitFor(() => expect(skill()[0]).toHaveAttribute('href', '/coach/training/drills/club/club-1'))
    const card = skill()[0]
    expect(within(card).getByText('Skill')).toBeInTheDocument()
    expect(await within(card).findByRole('presentation')).toHaveAttribute('src', expect.stringContaining('/club-drills/org-638/club-1/1.jpg'))
    expect(skill().slice(1).every(a => a.getAttribute('href')?.startsWith('/coach/training/drills/d/'))).toBe(true)
    expect(skill().length).toBeGreaterThan(1)
  })

  it('a club drill is found by the staff\'s own name, accents or not', async () => {
    server.use(table('club_drills', DRILLS))
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    const list = await screen.findByRole('region', { name: new RegExp(`^All drills\\s*${LIBRARY.length + 2}$`) })
    await user.type(screen.getByRole('searchbox', { name: 'Search drills' }), 'pressao recetor')
    await waitFor(() => expect(within(list).getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['/coach/training/drills/club/club-1']))
  })
})

describe('TRAK-638: club drill search and wording', () => {
  const drills = DRILLS.map(clubDrillFromRow)
  it('every word must appear: name, their name, why, how or watch', () => {
    expect(searchClubDrills('receiver', drills).map(d => d.id)).toEqual(['club-1'])
    expect(searchClubDrills('touches press', drills).map(d => d.id)).toEqual(['club-1'])
    expect(searchClubDrills('stay feet', drills).map(d => d.id)).toEqual(['club-1', 'club-2'])
    expect(searchClubDrills('receiver overload', drills)).toEqual([])
    expect(searchClubDrills('   ', drills)).toEqual([])
  })
  it('players and time in the staff\'s wording, whichever there are', () => {
    expect(playersAndTime(drills[1])).toBe('20 + 2 GK · 2×12′')
    expect(playersAndTime({ players: '', timeLabel: '15′' })).toBe('15′')
  })
  it('an unknown kind or group from the database still shows', () => {
    const odd = clubDrillFromRow({ ...DRILLS[0], kind: 'mystery', club_group: 'other', how: null, watch: null, pictures: null } as never)
    expect([odd.kind, odd.group, odd.how, odd.pictures]).toEqual(['game', 'both', [], []])
  })
})
