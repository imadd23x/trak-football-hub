import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, tableError, rpc } from '../../../../tests/msw/supabase'

/**
 * The match page's twin (bad-match-address.test.tsx): a training address that isn't a training's id (a typo, a
 * shortened link such as /coach/training/42ca1c9d) said "Couldn't connect" with Retry. The database refuses a malformed
 * id (Postgres 22P02) for the training and for its plan alike. It is simply no such training.
 */

const COACH = { id: 'coach-bad-training' }
// What the real backend answers for an id that isn't a UUID, as on production for /coach/matches/42ca1c9d (19 Dec).
const MALFORMED = { code: '22P02', details: null, hint: null, message: 'invalid input syntax for type uuid: "42ca1c9d"' }

beforeEach(() => {
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    rpc('feature_on', () => true),
    // Every read keyed by the address's id is refused, as on production.
    tableError('coach_calendar_events', 400, MALFORMED),
    tableError('training_plans', 400, MALFORMED),
    tableError('training_plan_practices', 400, MALFORMED),
  )
})

describe('a training address that is not a training', { timeout: 20_000 }, () => {
  it('says the training isn\'t in your events, not "Couldn\'t connect"', async () => {
    renderApp('/coach/training/42ca1c9d')
    expect(await screen.findByText('This training isn’t in your events.', undefined, { timeout: 8_000 })).toBeInTheDocument()
    expect(screen.queryByText("Couldn't connect")).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull()
  })
})
