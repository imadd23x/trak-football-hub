/**
 * TRAK-703 (Player frame 12/14, index TRAK-690): with the player_frame switch on, Profile is one column: You, Your
 * details, App, the parent invite card and Account (no Calendar or "Who can see your Trak" since the catalogue redesign),
 * and no longer lists the reports (they move to Development › Reports). With the switch off, today's Profile still lists them. Test people are footballers.
 * TRAK-856: the player look is always on, so the tests of these screens without it went; the look's own tests cover them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL } from '../../../../tests/msw/supabase'

let n = 0
let PLAYER = { id: 'player-703' }
let frameOn = true
const PLAN = {
  squad_player_id: 'squad-1', squad: 'U16', coach_name: 'Otto Rehhagel', time_zone: 'Asia/Dubai',
  starts_on: '2098-09-01', ends_on: '2099-06-30', eval_every: 'month', eval_day: 0, last_evaluation_on: null,
  position: 'Right back', also_plays: [], roles: [], season_objectives: [], objectives: [], is_new: false, shared_at: '2098-09-01T10:00:00Z',
}

beforeEach(() => {
  localStorage.clear()
  frameOn = true
  PLAYER = { id: `player-703-${++n}` }
  signInAs(PLAYER)
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
      const asked = new URL(request.url).searchParams.get('user_id') ?? ''
      if (asked.includes(PLAYER.id)) return HttpResponse.json({ id: 'p', user_id: PLAYER.id, role: 'player', full_name: 'Giourkas Seitaridis' })
      return HttpResponse.json([{ user_id: 'coach-1', full_name: 'Otto Rehhagel' }, { user_id: 'parent-1', full_name: 'Eleni Seitaridi' }])
    }),
    table('player_details', [{ user_id: PLAYER.id, current_club: 'Sign-up FC', age_group: 'U15' }]),
    table('squad_players', [{ id: 'squad-1', coach_user_id: 'coach-1', linked_player_id: PLAYER.id, age_group: 'U16', status: 'active' }]),
    table('player_parent_links', [{ parent_user_id: 'parent-1' }]),
    table('coach_assessments', []), table('game_for_family', []), table('game_for_player', []), table('game_review_for_family', []),
    table('report_for_player', [{ evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '',
      report: { squad_player_id: 'squad-1', player_name: 'Giourkas Seitaridis', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-08-01',
        report_day: '2026-10-25', last_report_day: null, before_season: null, assessments: [], matches: [], objectives: [], trainings: { attended: 0, total: 0 } } }]),
    rpcRows('season_plan_for_player', [PLAN]),
    rpcRows('family_academy', [{ name: 'Rehearsal FC', logo_url: null }]),
    rpcRows('my_calendar_link', []),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('TRAK-703: Profile in the player frame', () => {

  it("switch off: today's Profile, with the reports list", async () => {
    frameOn = false
    renderApp('/player/profile')
    const reports = await screen.findByRole('region', { name: 'Reports' }, { timeout: 8000 })
    expect(within(reports).getByRole('link', { name: /October/ })).toHaveAttribute('href', '/player/report/ev-oct')
    expect(screen.queryByRole('region', { name: 'Who can see your Trak' })).toBeNull()
  }, 20_000)
})
