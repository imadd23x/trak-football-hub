/**
 * TRAK-729 (Player look 6/15, index TRAK-723): with player_frame on, an event's pop-up answers a
 * player's questions in order. A match: the top (Match, Away, the day and how far off, the kick-off in kit lettering,
 * "at" the opponent, your place in the "you" colour, the stadium photo), the facts (Meet, Ends, Kit, Where), Your job
 * with the coach's note and a lock, the line-up with "You" in the "you" colour, Team instructions; Can't make it full
 * width at the foot. On the bench: "On the bench". Left out: TRAK-704's "Not in the squad", no pitch. A training: the
 * training ground's photo, no place line, its plan. Footballers' names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const MATCH = { id: 'ev-m', event_type: 'match', title: null, event_date: inDays(4), start_time: '16:00:00', meet_time: '15:00:00',
  ends_at: null, opponent: 'Palm City', home_away: 'away', kit: 'Away, white', venue: 'Palm City Sports Ground', status: 'scheduled', sequence: 1 }
const TRAINING = { id: 'ev-t', event_type: 'training', title: 'Training', event_date: inDays(1), start_time: '17:30:00',
  venue: 'Crescent Park, pitch 2', status: 'scheduled', sequence: 1 }
const LINE_UP = [
  { squad_player_id: 'sq-729', role: 'starter', slot: 10, name: 'Lamine Yamal', formation: '4-3-3', event_id: 'ev-m' },
  { squad_player_id: 'sq-9', role: 'starter', slot: 11, name: 'Erling Haaland', formation: '4-3-3', event_id: 'ev-m' },
  { squad_player_id: 'sq-1', role: 'starter', slot: 1, name: 'Unai Simón', formation: '4-3-3', event_id: 'ev-m' },
  { squad_player_id: 'sq-22', role: 'bench', slot: null, name: 'Jude Bellingham', formation: '4-3-3', event_id: 'ev-m' },
]

let role = 'starter'
let n = 0
beforeEach(() => {
  role = 'starter'
  const me = { id: `player-729-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', shirt_number: 19 }]),
    table('squad_players', [{ id: 'sq-729', coach_user_id: 'coach-729', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', []), table('game_review_for_family', []), table('report_for_player', []),
    table('event_absences', []),
  )
  server.use(
    // child_events, filtered by id the way PostgREST does for the pop-up's read.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/child_events`, ({ request }) => {
      const id = new URL(request.url).searchParams.get('id')?.replace(/^eq\./, '')
      const rows = id ? [MATCH, TRAINING].filter(e => e.id === id) : [MATCH, TRAINING]
      return (request.headers.get('Accept') ?? '').includes('vnd.pgrst.object') ? HttpResponse.json(rows[0] ?? null) : HttpResponse.json(rows)
    }),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpc('child_training_plan', ({ p_event }) => (p_event === 'ev-t' ? [{ event_id: 'ev-t', event_date: inDays(1), session_id: null,
      position: 1, part: 'Warm-up', name: 'Rondo 5 v 2', minutes: 15, area: '', numbers: '', conditions: 'Two touches', direction: '',
      how: '', targets: '', trak_drill: null, trak_level: null }] : [])),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null, age: 16, consent_age: 14 })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'games'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
})
// The plan's tables read `role` when the test runs.
const plan = () => server.use(
  table('game_for_family', [{ event_id: 'ev-m', squad_player_id: 'sq-729', role, changed_at: null, coach_name: 'Xabi Alonso' }]),
  table('game_for_player', role === 'not_selected'
    ? [{ goals: [], job: '', note: 'Rest this week, you start on Saturday.', changed_at: null }]
    : [{ goals: [{ title: 'Win it back in five', looks_like: 'The nearest three press straight away.' }],
      job: 'Stay wide and take on your full-back.', note: 'Their left-back is quick. Go inside him early.', changed_at: null }]),
  table('game_lineup_for_players', role === 'not_selected' ? LINE_UP.slice(1) : role === 'bench'
    ? [...LINE_UP.slice(1), { ...LINE_UP[0], role: 'bench', slot: null }] : LINE_UP),
)
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
const top = async () => within(await dialog()).findByRole('region', { name: 'When' }, { timeout: 8000 })

describe('TRAK-729: an event pop-up in the player look', () => {
  it('a starter: the top, the facts, Your job with the note, the line-up, Team instructions, Can\'t make it', async () => {
    plan()
    renderApp('/player/events/ev-m')
    const hero = await top()
    expect(within(hero).queryByText('Match')).toBeNull() // TRAK-955: no kind label on the photo
    expect(within(hero).getByText('Away')).toBeInTheDocument()
    expect(within(hero).getByText(/, in 4 days$/)).toBeInTheDocument()
    expect(within(hero).getByText('16:00')).toHaveClass('font-kit')
    expect(within(hero).getByText('at Palm City')).toBeInTheDocument()
    // TRAK-967 (Mist): a starter's place is a good pill.
    expect((await within(hero).findByText("You're starting, forward")).closest('[data-status]')).toHaveAttribute('data-status', 'good')
    expect(hero.querySelector('img')!.getAttribute('src')).toBe('/events/stadium.jpg')

    const pop = await dialog()
    const facts = within(pop).getByRole('list', { name: 'Event details' })
    expect(within(facts).getAllByRole('listitem').map(li => li.textContent)).toEqual(
      [expect.stringMatching(/^Meet15:00/), 'KitAway, white', 'WherePalm City Sports Ground'])
    const job = within(pop).getByRole('region', { name: /Your job/ })
    expect(within(job).getByRole('img', { name: 'Only you can see this' })).toBeInTheDocument()
    expect(within(job).getByText('Stay wide and take on your full-back.')).toBeInTheDocument()
    expect(within(job).getByText('Coach Xabi Alonso')).toBeInTheDocument()
    expect(within(job).getByText('Their left-back is quick. Go inside him early.')).toBeInTheDocument()
    const lineUp = within(pop).getByRole('region', { name: 'Line-up' })
    expect(within(lineUp).getByText('You').parentElement).toHaveClass('ring-you')
    expect(within(lineUp).getByText('Erling')).toBeInTheDocument()
    expect(within(within(lineUp).getByRole('list', { name: 'Bench' })).getByText('Jude')).toBeInTheDocument()
    const instructions = within(pop).getByRole('region', { name: 'Team instructions' })
    expect(within(instructions).getByText('Win it back in five')).toBeInTheDocument()
    expect(within(instructions).getByText('The nearest three press straight away.')).toBeInTheDocument()
    expect(await within(pop).findByRole('button', { name: "Can't make it" })).toHaveClass('w-full')
  }, 20_000)

  it('on the bench: "On the bench" at the top', async () => {
    role = 'bench'
    plan()
    renderApp('/player/events/ev-m')
    // TRAK-967 (Mist): the bench is a plain fact pill.
    expect((await within(await top()).findByText('On the bench')).closest('[data-status]')).toHaveAttribute('data-status', 'fact')
  }, 20_000)

  it('left out: TRAK-704\'s "Not in the squad" and the coach\'s note, no pitch, no place at the top', async () => {
    role = 'not_selected'
    plan()
    renderApp('/player/events/ev-m')
    const pop = await dialog()
    expect(await within(pop).findByText('Not in the squad this week')).toBeInTheDocument()
    expect(within(pop).getByText('Rest this week, you start on Saturday.')).toBeInTheDocument()
    expect(within(pop).queryByRole('region', { name: 'Line-up' })).toBeNull()
    expect(within(await top()).queryByText(/starting|bench/i)).toBeNull()
  }, 20_000)

  it('a training: its own photo, tomorrow, the place under the time, no place line, its plan', async () => {
    plan()
    renderApp('/player/events/ev-t')
    const hero = await top()
    expect(within(hero).queryByText('Training')).toBeNull() // TRAK-955: no kind label on the photo
    expect(within(hero).getByText(/, tomorrow$/)).toBeInTheDocument()
    expect(within(hero).getByText('Crescent Park, pitch 2')).toBeInTheDocument()
    expect(hero.querySelector('img')!.getAttribute('src')).toBe('/events/training-ground.jpg')
    expect(within(hero).queryByText(/starting|bench/i)).toBeNull()
    expect(await within(await dialog()).findByText(/Rondo 5 v 2/, {}, { timeout: 8000 })).toBeInTheDocument()
  }, 20_000)
})
