import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, tableError, rpc } from '../../../../tests/msw/supabase'

/**
 * Found in the TRAK-899 pre-live check (19 Dec): a match address that isn't a match's id (a typo, a shortened link
 * such as /coach/matches/42ca1c9d) said "Couldn't connect" with Retry. The connection was fine: the database refuses
 * a malformed id (Postgres 22P02), and the page read that refusal as a lost connection. It is simply no such match.
 */

const COACH = { id: 'coach-bad-match' }
// What the real backend answers for /coach/matches/42ca1c9d, checked on production 19 Dec.
const MALFORMED = { code: '22P02', details: null, hint: null, message: 'invalid input syntax for type uuid: "42ca1c9d"' }

beforeEach(() => {
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', []), table('squad_player_profiles', []), table('season_plans', []), table('player_watches', []),
    table('game_shares', []), rpc('game_plan_changes', () => []),
    rpc('feature_on', () => true),
    // Every read keyed by the address's id is refused, as on production.
    tableError('coach_calendar_events', 400, MALFORMED),
    tableError('game_plans', 400, MALFORMED),
    tableError('game_plan_players', 400, MALFORMED),
    tableError('game_evaluations', 400, MALFORMED),
    tableError('game_evaluation_players', 400, MALFORMED),
    tableError('game_evaluation_notes', 400, MALFORMED),
  )
})

describe('a match address that is not a match', { timeout: 20_000 }, () => {
  it('says the match isn\'t in your matches, not "Couldn\'t connect"', async () => {
    renderApp('/coach/matches/42ca1c9d')
    expect(await screen.findByText('This match isn’t in your matches.', undefined, { timeout: 8_000 })).toBeInTheDocument()
    expect(screen.queryByText("Couldn't connect")).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })
})
