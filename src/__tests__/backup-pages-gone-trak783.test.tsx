/**
 * TRAK-783 (Kostas, 8 Dec): the backup pages are gone. The old log's pages (retired since TRAK-426 wherever Training and
 * Matches are on) and the old Library at /coach/trainings (kept for an academy with Training off) no longer exist, so
 * even where Training and Matches are both off, their addresses land where TRAK-426, TRAK-288 and TRAK-419 sent them:
 * Training, Past trainings, Matches for the quick match log, and Drills for the Library. Old logs stay in the database.
 * Driven through the rendered app; test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { renderApp } from '../../tests/support/render-app'
import { signInAs } from '../../tests/support/session'
import { server } from '../../tests/msw/server'
import { rpc, table } from '../../tests/msw/supabase'

let n = 0
beforeEach(() => {
  const coach = { id: `coach-783-${++n}` }
  signInAs(coach)
  server.use(
    table('player_watches', []),
    table('profiles', [{ id: 'p', user_id: coach.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: coach.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('coach_calendar_events', []),
    table('coach_sessions', []),
    table('squad_players', [{ id: 'sp-1', coach_user_id: coach.id, player_name: 'Theodoros Zagorakis', age_group: 'U16', status: 'active' }]),
    table('session_attendance', []),
    table('event_absences', []),
    table('training_plans', []),
    // Training and Matches both off: the academies the old pages were kept for.
    rpc('feature_on', () => false),
  )
})
afterEach(() => server.events.removeAllListeners())

describe('TRAK-783: the backup pages are gone', { timeout: 30_000 }, () => {
  it('the old log\'s and the old Library\'s addresses open Training, Past trainings, Matches or Drills, with both switches off', async () => {
    for (const [from, to] of [
      ['/coach/sessions', '/coach/training'], ['/coach/sessions/add', '/coach/training'], ['/coach/sessions/quick', '/coach/matches'],
      ['/coach/sessions/list', '/coach/training/past'], ['/coach/sessions/s-1', '/coach/training/past'],
      // TRAK-419: the old Library's addresses open Training › Drills, a theme's its drills.
      ['/coach/trainings', '/coach/training/drills'], ['/coach/trainings/goalkeeping', '/coach/training/drills/all?show=Goalkeeping'],
      ['/coach/trainings/play-it-right/moment/m-1', '/coach/training/drills'],
    ] as const) {
      const view = renderApp(from)
      await waitFor(() => expect(window.location.pathname + window.location.search, from).toBe(to))
      // The old pages' own words never show.
      expect(screen.queryByText('What are you logging?')).toBeNull()
      view.unmount()
    }
  })
})
