/**
 * TRAK-642 (Club drills 6/7, parent TRAK-636; Kostas, 28 Nov): a training's View shows each part's picture (the club's
 * own for a club drill, Trak's pitch for a Library drill), the picture and the name open the drill's page, a club
 * drill reads its time and players in the staff's wording with a "Club drill" tag, and a note sits under the title:
 * where the training is around a match ("4 days before …"), then the plan's note. The drills here are invented. Test
 * people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { matchNote } from '@/lib/training/plans'

const ORG = 'org-642'
let n = 0
let COACH = { id: 'coach-642' }
const event = (id: string, event_type: string, date: string, extra: Record<string, unknown> = {}) => ({
  id, coach_user_id: COACH.id, squad: 'U23', title: id, event_type, published: true, status: 'scheduled',
  starts_at: `${date}T10:30:00Z`, ends_at: `${date}T12:00:00Z`, event_date: date, start_time: '10:30:00', venue: 'Synthetic pitch',
  family_note: null, opponent: null, ...extra,
})
const practice = (position: number, name: string, over: Record<string, unknown> = {}) => ({
  event_id: 'ev-1', position, name, minutes: 10, how: '', tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '',
  source: 'own', drill_id: null, library_session: null, part: name, part_type: 'own', trak_drill: null, players_kind: null,
  group_size: null, trak_level: null, club_drill: null, time_label: null, ...over,
})
const PRACTICES = [
  practice(1, 'Activation', { part: 'Dry warm-up', part_type: 'warmup' }),
  practice(2, 'Press the receiver', { part: 'Rondo', part_type: 'rondo', minutes: 8, source: 'club', club_drill: 'club-1',
    time_label: '4×2′', numbers: '20 players', tell: 'Stay on your feet.' }),
  practice(3, 'Keep the ball', { part: 'Rondo', part_type: 'rondo', minutes: 15, source: 'trak', trak_drill: 'lib-keep-the-ball',
    trak_level: 3, area: '12x12 m each', numbers: '20 players, 7v3 in each grid' }),
]
const PRESS = {
  id: 'club-1', organization_id: ORG, name: 'Press the receiver', their_name: '', kind: 'skill', club_group: 'defending',
  time_label: '4×2′', minutes: 8, players: '20 players', pitches: '3', area: '', why: 'Why.', how: ['How.'], watch: ['Watch.'],
  pictures: [`${ORG}/club-1/1.jpg`], position: 1, created_at: '2026-11-29T00:00:00Z', updated_at: '2026-11-29T00:00:00Z',
}

beforeEach(() => {
  COACH = { id: `coach-642-${++n}` }
  signInAs(COACH)
  const events = [event('ev-1', 'training', '2026-11-06', { title: 'Small habits' }),
    event('match-1', 'match', '2026-11-10', { title: 'vs Santa Clara', opponent: 'Santa Clara' })]
  const eq = (url: URL, key: string) => url.searchParams.get(key)?.match(/^eq\.(.*)$/)?.[1]
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Eusébio', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U23', organization_id: ORG }]),
    table('organizations', [{ id: ORG, name: 'Lisbon Athletic', logo_url: null }]),
    table('squad_players', Array.from({ length: 20 }, (_, i) => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `P ${i}`, age_group: 'U23', status: 'active' }))),
    table('squad_player_profiles', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('training_notes', []), table('training_plan_drafts', []), table('coach_drills', []), table('coach_drill_bookmarks', []),
    table('club_drills', [PRESS]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
      const url = new URL(request.url)
      const id = eq(url, 'id'), type = eq(url, 'event_type')
      return HttpResponse.json(events.filter(e => (!id || e.id === id) && (!type || e.event_type === type)))
    }),
    http.get(`${SUPABASE_URL}/rest/v1/training_plans`, () => HttpResponse.json({ event_id: 'ev-1', updated_at: '2026-11-05T20:00:00Z',
      note: 'Balls, tall cones, low cones, flat markers' })),
    table('training_plan_practices', PRACTICES),
    rpc('feature_on', () => true),
    http.post(`${SUPABASE_URL}/storage/v1/object/sign/club-drills`, async ({ request }) => {
      const { paths } = await request.json() as { paths: string[] }
      return HttpResponse.json(paths.map(path => ({ path, signedURL: `/object/sign/club-drills/${path}?token=t`, error: null })))
    }),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

describe('TRAK-642: a training\'s View', { timeout: 30_000 }, () => {
  it('pictures, links to the drills, the club drill in the staff\'s wording, and the note', async () => {
    renderApp('/coach/training/ev-1/view')
    const list = await screen.findByRole('list', { name: 'Practices to run' })
    expect(await screen.findByText('Note: 4 days before Santa Clara. Balls, tall cones, low cones, flat markers')).toBeInTheDocument()
    const [warmup, press, keep] = within(list).getAllByRole('listitem')

    // A part with no drill page: its name, no link, no picture.
    expect(within(warmup).queryByRole('link')).toBeNull()
    expect(within(warmup).getByText('Activation')).toBeInTheDocument()

    expect(within(press).getByRole('link', { name: 'Press the receiver' })).toHaveAttribute('href', '/coach/training/drills/club/club-1')
    expect(within(press).getByText('4×2′, 20 players')).toBeInTheDocument()
    expect(within(press).getByText('Club drill')).toBeInTheDocument()
    await waitFor(() => expect(press.querySelector('img')).toHaveAttribute('src', expect.stringContaining('/club-1/1.jpg')))

    expect(within(keep).getByRole('link', { name: 'Keep the ball' })).toHaveAttribute('href', '/coach/training/drills/d/lib-keep-the-ball')
    await waitFor(() => expect(keep.querySelector('svg[data-variant="card"]')).not.toBeNull())
    expect(within(keep).queryByText('Club drill')).toBeNull()
  })
})

describe('TRAK-642: the match note', () => {
  const m = (event_date: string, opponent: string, squad: string | null = 'U23') => ({ squad, title: `vs ${opponent}`, opponent, event_date })
  const training = { event_date: '2026-11-06', squad: 'U23' }
  it('the next match up to 7 days on, else the last one up to 3 days back', () => {
    expect(matchNote(training, [m('2026-11-10', 'Santa Clara'), m('2026-11-24', 'Vizela')])).toEqual({ when: 'before', count: 4, opponent: 'Santa Clara' })
    expect(matchNote(training, [m('2026-11-07', 'Vizela')])).toEqual({ when: 'before', count: 1, opponent: 'Vizela' })
    expect(matchNote({ ...training, event_date: '2026-11-12' }, [m('2026-11-10', 'Santa Clara')])).toEqual({ when: 'after', count: 2, opponent: 'Santa Clara' })
    expect(matchNote(training, [m('2026-11-14', 'Too far'), m('2026-11-01', 'Too long ago')])).toBeNull()
    expect(matchNote(training, [m('2026-11-06', 'Same day')])).toBeNull()
    expect(matchNote(training, [m('2026-11-08', 'Other squad', 'U18')])).toBeNull()
    expect(matchNote({ ...training, event_date: null }, [m('2026-11-08', 'Any')])).toBeNull()
  })
})
