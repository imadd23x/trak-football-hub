import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table } from '../../../../tests/msw/supabase'

/**
 * TRAK-893 (B1): on Tasks › New task, the form also sends Play It Right homework. Squad average's Send Play It
 * Right homework opens the form on homework. Test people are named after footballers.
 * TRAK-1003: the form sends a topic now, where it sent one of the six parts, so the checks of sending a part are gone
 * (play-it-right-topic-trak1003.test.tsx has the topic's), and so is the check of which five moments a part sends.
 */

let n = 0
let COACH = { id: 'coach-893' }

beforeEach(() => {
  COACH = { id: `coach-893-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH.id, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', linked_player_id: 'u-2' },
    ]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'tasks'),
    rpc('coach_tasks', () => []),
    table('play_it_right_homework', []),
  )
})
afterEach(cleanup)

describe('TRAK-893: Play It Right homework from Tasks', { timeout: 20_000 }, () => {
  it('opens on homework for the squad from Squad average', async () => {
    server.use(
      table('player_watches', []), table('squad_player_profiles', []), table('squad_player_also_plays', []),
      table('squad_player_roles', []), table('player_objectives', []), rpcRows('coach_player_birth_dates', []),
      rpc('coach_squad_player_consent_required', () => false), rpc('coach_squad_season', () => []), table('season_plans', []),
    )
    renderApp('/coach/squad')
    await userEvent.click(await screen.findByRole('button', { name: 'Send Play It Right homework' }))
    // TRAK-1064: homework is already on, so the button there goes back to a task.
    expect(await screen.findByRole('button', { name: 'Write a task' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'What to do' })).toBeNull()
    // TRAK-1003: the squad's topics, where the six parts were.
    expect(await screen.findByRole('group', { name: 'This week\'s topics' })).toBeInTheDocument()
  })
})
