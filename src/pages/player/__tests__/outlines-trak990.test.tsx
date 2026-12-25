/**
 * TRAK-990: a page opens as its own outline. One that has nothing to wait for any more, or whose read failed, never
 * keeps it: it moves on, or says so with Retry. Test people are footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { addDays, format } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { ShirtBadge } from '@/components/player/ShirtBadge'

const day = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd')
const SEASON = { squad: 'U16', squad_player_id: 'sq-990', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false, starts_on: day(-60), ends_on: day(5),
  shared_at: `${day(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null, last_evaluation_on: day(-23), time_zone: 'UTC', season_objectives: [],
  objectives: [{ id: 'o1', slot: 1, title: 'Scans before receiving', status: 'open', current: null, supports: null, history: [] }] }

let n = 0
function backend(on: string[]) {
  const me = { id: `player-990-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-990', coach_user_id: 'coach-990', age_group: 'U16', status: 'active', player_reflections: [{ report_day: null }] }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []), table('report_for_family', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...on].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpcRows('season_plan_for_player', [SEASON]), table('player_reflections', []),
  )
}

describe('TRAK-990: an outline never stays for nothing', () => {
  afterEach(() => { cleanup(); window.history.replaceState({}, '', '/') })

  it('the self-reflection leads Home where the academy has it off', async () => {
    backend([])
    renderApp('/player/home/self-reflection')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'), { timeout: 4_000 })
  })

  it('the self-reflection says when what was sent before could not be read, and tries again', async () => {
    backend(['idp'])
    let up = false
    server.use(http.get(`${SUPABASE_URL}/rest/v1/player_reflections`, () => up ? HttpResponse.json([]) : HttpResponse.json({ message: 'down' }, { status: 500 })))
    renderApp('/player/home/self-reflection')
    const retry = await screen.findByRole('button', { name: /retry|try again/i }, { timeout: 6_000 })
    up = true
    await userEvent.click(retry)
    expect(await screen.findByRole('heading', { name: 'Scans before receiving' }, { timeout: 4_000 })).toBeInTheDocument()
  }, 15_000)

  it("keeps the shirt's place until the number is known; a player without one has the face", () => {
    const { container, rerender } = render(<ShirtBadge shirt={undefined} name="Pedri González" />)
    expect(container.querySelector('.bone')).toHaveClass('size-11')
    expect(screen.queryByRole('img', { name: /Pedri/ })).not.toBeInTheDocument()
    rerender(<ShirtBadge shirt={null} name="Pedri González" />)
    expect(container.querySelector('.bone')).toBeNull()
    expect(screen.getByRole('img', { name: /Pedri/ })).toBeInTheDocument()
    rerender(<ShirtBadge shirt={8} name="Pedri González" />)
    expect(container).toHaveTextContent('8')
  })
})
