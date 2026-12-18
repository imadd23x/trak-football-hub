import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc } from '../../../../tests/msw/supabase'

/** TRAK-853 (Light Pine 3/9) put light Pine on <html> while a coach was in the app. Since TRAK-858 light Pine is the
 *  base colours (src/index.css :root), so the coach frame adds no class and no theme: pop-ups portalled to <body> have
 *  the look as every other screen does. */
const COACH = { id: 'coach-853' }
const html = () => ({ pine: document.documentElement.classList.contains('trak-pine'), theme: document.documentElement.dataset.theme })

beforeEach(() => {
  signInAs(COACH)
  server.use(
    table('player_watches', []),
    table('season_plans', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U14', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Trak Test Academy', logo_url: null }]),
    table('coach_calendar_events', []),
    table('coach_sessions', []),
    table('squad_players', []),
    table('session_attendance', []),
    table('event_absences', []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'events'),
    table('game_plans', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
  )
})

describe('TRAK-858: a coach gets the base look, with nothing added', { timeout: 20_000 }, () => {
  it("a coach's pages add no class and no theme to <html>", async () => {
    renderApp('/coach/home')
    await screen.findByRole('button', { name: 'Quick add' })
    expect(html()).toEqual({ pine: false, theme: undefined })
  })
})
