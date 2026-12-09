import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

/**
 * TRAK-138 (J8.15), live run 3 (16 Oct): "Log match" on a published match
 * saved a second session with no event_id, so the week showed two pills for one
 * game and Log match stayed on offer. Decided (Imad, 16 Oct): a past event and
 * its log are one item, and everyone counts as there except those the coach
 * taps (or whose family said "Can't make it"). Driven through the rendered app,
 * clock pinned to 18:00 in Dubai.
 */

const COACH = { id: 'coach-1' }
const DAY = '2026-10-14'
const NOW = new Date('2026-10-14T14:00:00Z')

const MATCH = {
  id: 'match-1', coach_user_id: COACH.id, title: 'vs Synthetic Rovers', event_type: 'match',
  starts_at: '2026-10-14T11:00:00Z', ends_at: null, event_date: DAY, start_time: '15:00:00',
  venue: 'Academy Pitch 2', opponent: 'Synthetic Rovers', notes: null, published: true, source: 'manual',
  meet_time: null, kit: null, home_away: 'home', status: 'scheduled', cancel_reason: null, series_id: null,
}

const SQUAD = [
  { id: 'sp-1', player_name: 'Ade Okafor', linked_player_id: 'u-1', position: 'Attacker', age_group: 'U16', age: 15 },
  { id: 'sp-2', player_name: 'Bea Lin', linked_player_id: 'u-2', position: 'Defender', age_group: 'U16', age: 15 },
  { id: 'sp-3', player_name: 'Cal Moss', linked_player_id: 'u-3', position: 'Midfielder', age_group: 'U16', age: 15 },
]

let sessions: Record<string, unknown>[]
let inserted: Record<string, unknown>[]
let insertReply: () => Response
let logged: Record<string, unknown>[]

function fixtures() {
  sessions = []
  inserted = []
  logged = []
  insertReply = () => HttpResponse.json({ id: 'session-1', ...inserted[inserted.length - 1] }, { status: 201 })
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    table('coach_calendar_events', [MATCH]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_sessions`, () => HttpResponse.json(sessions)),
    http.post(`${SUPABASE_URL}/rest/v1/coach_sessions`, async ({ request }) => {
      const raw = await request.json()
      inserted.push((Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown>)
      return insertReply()
    }),
    http.post(`${SUPABASE_URL}/rest/v1/session_attendance`, () => HttpResponse.json(null, { status: 201 })),
    table('session_attendance', []),
    table('squad_players', SQUAD),
    // Bea's family said "Can't make it".
    table('event_absences', [{ squad_player_id: 'sp-2', reason: 'family' }]),
    // TRAK-288: Games off, so a match is still logged as today.
    rpc('feature_on', ({ p_feature }) => p_feature !== 'games'),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('coach_match_score_clash', () => []),
    rpc('log_match_for_player', args => { logged.push(args); return null }),
  )
}

describe('TRAK-138: a match logged from its event is that event', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    signInAs(COACH)
  })
  afterEach(() => vi.useRealTimers())

  it('once logged, the event offers no second Log match and says it is logged', async () => {
    fixtures()
    sessions = [{ id: 'session-1', title: 'vs Synthetic Rovers', session_type: 'match', session_date: DAY,
      competition: 'League', venue: 'Home', notes: '1-0', event_id: 'match-1' }]
    renderApp('/coach/schedule')
    expect(await screen.findByText('Match logged')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log match for vs Synthetic Rovers' })).toBeNull()
  }, 20_000)
})
