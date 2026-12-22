/**
 * TRAK-943 (Tarek, 20 Dec): a coach shares a match's game plan straight away. There is no "I've talked selection
 * through with the players" tick any more; Share plan and Schedule wait only for a published match, as before.
 * Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
let n = 0
let COACH = { id: 'coach-943' }

function game(published: boolean) {
  const kickOff = Math.ceil((Date.now() + 5 * DAY) / MINUTE) * MINUTE
  const at = new Date(kickOff + 4 * 60 * MINUTE).toISOString()
  return {
    id: 'g1', coach_user_id: COACH.id, squad: 'U16', title: 'vs Parkview Athletic', event_type: 'match', published, status: 'scheduled',
    starts_at: new Date(kickOff).toISOString(), ends_at: new Date(kickOff + 90 * MINUTE).toISOString(),
    event_date: at.slice(0, 10), start_time: `${at.slice(11, 16)}:00`, end_time: null, meet_time: null,
    opponent: 'Parkview Athletic', home_away: 'home', venue: 'Rehearsal Park', kit: null, kit_snapshot: null,
    family_note: null, notes: null, series_id: null, training_themes: [], cancel_reason: null,
  }
}
const child = (id: string, name: string, shirt: number) =>
  ({ id, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active', shirt_number: shirt, position: 'Midfielder', created_at: '2026-10-01T08:00:00Z' })

/** The match, its saved plan and an empty share log; Share records what it sends. */
function store(published = true) {
  const calls: { fn: string; body: unknown }[] = []
  server.use(
    table('coach_calendar_events', [game(published)]),
    table('game_plans', [{
      event_id: 'g1', strength: 'stronger', their_formation: null, key_players: [], scouting: '', format: 11, formation: '4-4-2',
      goals: [], created_at: '2026-10-28T09:00:00Z', updated_at: '2026-10-28T09:00:00Z',
    }]),
    table('game_plan_players', []),
    http.post(`${SUPABASE_URL}/rest/v1/game_plans`, async ({ request }) => {
      calls.push({ fn: 'save plan', body: await request.json() })
      return new HttpResponse(null, { status: 201 })
    }),
    http.post(`${SUPABASE_URL}/rest/v1/game_plan_players`, async ({ request }) => {
      calls.push({ fn: 'save line-up', body: await request.json() })
      return new HttpResponse(null, { status: 201 })
    }),
    http.get(`${SUPABASE_URL}/rest/v1/game_shares`, () => HttpResponse.json([])),
    rpc('game_plan_changes', () => []),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/share_game_plan`, async ({ request }) => {
      calls.push({ fn: 'share', body: await request.json() })
      return HttpResponse.json(2)
    }),
  )
  return calls
}

beforeEach(() => {
  COACH = { id: `coach-943-${++n}` }
  signInAs(COACH)
  server.use(
    table('player_watches', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', [child('zagorakis', 'Theodoros Zagorakis', 7), child('basinas', 'Angelos Basinas', 6)]),
    table('event_confirmations', []),
    table('event_absences', []),
    rpc('coach_squad_player_consent_required', () => false),
    table('coach_assessments', []),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('notification_settings', []),
    rpc('feature_on', () => true),
    table('game_evaluations', []),
    table('game_evaluation_players', []),
    table('game_evaluation_notes', []),
    table('squad_player_also_plays', []),
    table('squad_player_roles', []),
    table('squad_player_profiles', []),
    table('formation_copies', []),
  )
})
afterEach(() => { cleanup(); localStorage.clear() })

const shareStep = () => renderApp('/coach/matches/g1?tab=plan&step=share')

describe('TRAK-943: share a game plan without a tick', { timeout: 30_000 }, () => {
  it('Share plan works straight away: no tick, saves the plan, then shares', async () => {
    const user = userEvent.setup()
    const calls = store()
    shareStep()
    const card = await screen.findByRole('region', { name: 'Game plan review' })
    expect(within(card).queryByRole('checkbox')).toBeNull()
    expect(screen.queryByText(/talked selection through/)).toBeNull()
    const share = within(card).getByRole('button', { name: 'Share plan' })
    expect(share).toBeEnabled()

    await user.click(share)

    await waitFor(() => expect(calls.map(call => call.fn)).toEqual(['save plan', 'share']))
    // The database still asks for the face-to-face flag on a first share; the app gives it for the coach.
    expect(calls[1].body).toEqual({ p_event_id: 'g1', p_talked: true })
  })

  it('Schedule opens straight away too', async () => {
    const user = userEvent.setup()
    store()
    shareStep()
    await screen.findByRole('region', { name: 'Game plan review' })
    await user.click(screen.getByRole('button', { name: 'Share plan more actions' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Schedule' }))
    expect(screen.getByText('Any time before kick-off.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Only you can see this' })).toBeInTheDocument()
  })

  it('an unpublished match still waits: Share plan stays off until the match is published', async () => {
    store(false)
    shareStep()
    const card = await screen.findByRole('region', { name: 'Game plan review' })
    expect(within(card).getByText('Publish the match in Logistics first')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Share plan' })).toBeDisabled()
  })
})
