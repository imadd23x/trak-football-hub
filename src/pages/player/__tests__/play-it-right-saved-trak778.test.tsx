/**
 * TRAK-778 (Stats and Development 5/6, index TRAK-773): a player's Play It Right progress is on their account. The week's
 * bars and count read the moments they've played; Play a moment opens the next one not played; a pick saves that moment
 * once (its id only: never the call, never a score). Saving failing still counts it on this visit. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { weekCalls } from '@/lib/play-it-right-player'

let n = 0
function backend(played: string[], status = 201) {
  const me = { id: `player-778-${++n}` }
  signInAs(me)
  const saved: unknown[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Rodri Hernández' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-778', coach_user_id: 'coach-778', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
    table('play_it_right_played', played.map(moment_id => ({ moment_id }))),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, async ({ request }) => {
      saved.push({ body: await request.json(), on_conflict: new URL(request.url).searchParams.get('on_conflict'), prefer: request.headers.get('prefer') })
      return new HttpResponse(status === 201 ? null : JSON.stringify({ message: 'down' }), { status })
    }),
  )
  return saved
}

afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-778: progress on the account', () => {
  it('the week counts what was played before; Play opens the next; a pick saves that moment\'s id once', async () => {
    const user = userEvent.setup()
    const week = weekCalls(1)
    const saved = backend([week[0].id, week[1].id, 'o30'])
    renderApp('/player/development/play-it-right')
    const card = await screen.findByRole('region', { name: 'Commitment' }, { timeout: 8000 })
    await waitFor(() => expect(card).toHaveTextContent(`2 of ${week.length} moments this week`))
    expect(card.querySelectorAll('[data-done]')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Play a moment' }))
    expect(await screen.findByRole('article', { name: week[2].title })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: week[2].opts[3] }))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]).toMatchObject({ body: { moment_id: week[2].id }, on_conflict: 'user_id,moment_id' })
    expect(String((saved[0] as { prefer: string }).prefer)).toContain('resolution=ignore-duplicates')

    await user.click(screen.getByRole('link', { name: 'Play It Right' }))
    expect(await screen.findByRole('region', { name: 'Commitment' })).toHaveTextContent(`3 of ${week.length} moments this week`)
  }, 30_000)

  it('playing a moment played before saves nothing again', async () => {
    const user = userEvent.setup()
    const week = weekCalls(1)
    const saved = backend([week[0].id])
    renderApp(`/player/development/play-it-right/${week[0].id}`)
    await user.click(await screen.findByRole('button', { name: week[0].opts[0] }, { timeout: 8000 }))
    expect(await screen.findByText('Your call was the best call')).toBeInTheDocument()
    expect(saved).toHaveLength(0)
  }, 30_000)

  it('saving fails: the moment still counts on this visit', async () => {
    const user = userEvent.setup()
    const week = weekCalls(1)
    backend([], 503)
    renderApp(`/player/development/play-it-right/${week[0].id}`)
    await user.click(await screen.findByRole('button', { name: week[0].opts[1] }, { timeout: 8000 }))
    await user.click(screen.getByRole('link', { name: 'Play It Right' }))
    expect(await screen.findByRole('region', { name: 'Commitment' })).toHaveTextContent(`1 of ${week.length} moments this week`)
  }, 30_000)
})
