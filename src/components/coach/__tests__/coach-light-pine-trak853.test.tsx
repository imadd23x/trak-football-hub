import { beforeEach, describe, expect, it } from 'vitest'
import { cleanup, renderHook, screen, waitFor } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc } from '../../../../tests/msw/supabase'
import { useLightPine } from '@/lib/light-pine'

/** TRAK-853 (Light Pine 3/9): while a coach is in the app, the coach frame puts light Pine on <html>, so pop-ups
 *  portalled to <body> take it too. There is no switch. Leaving the frame takes it off. */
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

describe('TRAK-853: light Pine for coaches', { timeout: 20_000 }, () => {
  it("a coach's pages are in light Pine; leaving the frame takes it off", async () => {
    expect(html()).toEqual({ pine: false, theme: undefined })
    renderApp('/coach/home')
    await screen.findByRole('button', { name: 'Quick add' })
    await waitFor(() => expect(html()).toEqual({ pine: true, theme: 'light' }))
    cleanup()
    expect(html()).toEqual({ pine: false, theme: undefined })
  })

  it('off, the hook leaves the page as it is', () => {
    renderHook(() => useLightPine(false))
    expect(html()).toEqual({ pine: false, theme: undefined })
  })
})
