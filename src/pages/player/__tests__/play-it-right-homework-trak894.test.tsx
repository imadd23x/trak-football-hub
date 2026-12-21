/**
 * TRAK-894 (B1): a coach's Play It Right homework on the player's Home: "Play It Right: <part>", the coach, the due day,
 * Open and Done (Undo until it's due). Open shows the part and the five moments the coach's send chose; each plays as
 * any Play It Right moment, Next goes through the five, the last ends on Done back at the homework. Done is the
 * player's to press: playing the five answers nothing, and no call is ever sent. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { CALLS } from '@/lib/play-it-right-player'

const five = (part: string, from = 0) => CALLS.filter(m => m.sec === part).sort((a, b) => a.wk - b.wk).slice(from, from + 5)
const MATCH = five('match', 5)
const COMMIT = five('commit')
const due = new Date(Date.now() + 3 * 86_400_000).toISOString()
const task = (id: string, title: string, answered = false) => ({
  task_id: id, title, source_type: 'play_it_right', source_id: `hw-${id}`, answer_kind: 'done', due_at: due, time_zone: 'Europe/Athens',
  answered, outdated: false, updated: false, coach_name: 'Otto Rehhagel', sent_at: '2026-12-18T09:00:00Z',
})

let n = 0
function backend() {
  const me = { id: `player-894-${++n}` }
  signInAs(me)
  const posts: { path: string; body: unknown }[] = []
  const tasks = [task('t-squad', 'Play It Right: Match day'), task('t-mine', 'Play It Right: Commitment')]
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'POST') posts.push({ path: new URL(request.url).pathname.replace('/rest/v1/', ''), body: await request.clone().json().catch(() => null) })
  })
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Rodri Hernández' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-894', coach_user_id: 'coach-894', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('season_plan_for_player', () => []),
    rpcRows('matches_for_player', []), rpcRows('my_locked_reports', []), rpcRows('game_lineup_for_players', []),
    rpc('my_tasks', () => tasks),
    rpc('respond_to_task', ({ p_task_id }) => { tasks.forEach(row => { if (row.task_id === p_task_id) row.answered = true }); return null }),
    rpc('undo_task_response', ({ p_task_id }) => { tasks.forEach(row => { if (row.task_id === p_task_id) row.answered = false }); return null }),
    rpc('my_play_it_right_homework', ({ p_task_id }) => p_task_id === 't-squad'
      ? [{ part: 'match', moment_ids: MATCH.map(m => m.id) }]
      : p_task_id === 't-mine' ? [{ part: 'commit', moment_ids: COMMIT.map(m => m.id) }]
      : { status: 403, body: { code: '42501', message: "This task isn't one of yours", details: null, hint: null } }),
    table('play_it_right_played', []),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => new HttpResponse(null, { status: 201 })),
  )
  return posts
}

afterEach(() => { cleanup(); localStorage.clear(); server.events.removeAllListeners() })

describe('TRAK-894: Play It Right homework for the player', () => {
  it('Home shows a squad homework and a one-player homework, each with Open and Done', async () => {
    backend()
    renderApp('/player/home')
    for (const title of ['Play It Right: Match day', 'Play It Right: Commitment']) {
      const link = await screen.findByRole('link', { name: title }, { timeout: 8000 })
      const card = link.closest('article')!
      expect(card).toHaveTextContent('Otto Rehhagel')
      expect(card).toHaveTextContent('From Coach Otto Rehhagel, homework')
      expect(within(card as HTMLElement).getByRole('button', { name: 'Open' })).toBeInTheDocument()
      expect(within(card as HTMLElement).getByRole('button', { name: `Done: ${title}` })).toBeInTheDocument()
    }
  }, 30_000)

  it('Open runs exactly the five, Next through them, the last ending on Done; Done stays the player\'s to press', async () => {
    const user = userEvent.setup()
    const posts = backend()
    renderApp('/player/home')
    const card = (await screen.findByRole('link', { name: 'Play It Right: Match day' }, { timeout: 8000 })).closest('article') as HTMLElement
    await user.click(within(card).getByRole('button', { name: 'Open' }))
    expect(await screen.findByRole('heading', { name: 'Match day' })).toBeInTheDocument()
    const region = screen.getByRole('region', { name: 'The five moments' })
    const five = MATCH.map(m => within(region).getByRole('link', { name: m.title }))
    expect(within(region).getAllByRole('link')).toEqual(five)
    // The homework's own card: Done, but no Open leading to this page again.
    const own = screen.getByRole('button', { name: 'Done: Play It Right: Match day' }).closest('article') as HTMLElement
    expect(within(own).queryByRole('button', { name: 'Open' })).toBeNull()

    await user.click(five[0])
    for (const [i, moment] of MATCH.entries()) {
      expect(await screen.findByRole('article', { name: moment.title })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: moment.opts[1] }))
      if (i < 4) await user.click(await screen.findByRole('button', { name: 'Next moment' }))
    }
    // The last ends on Done, back at the homework, and the task is still open.
    expect(screen.queryByRole('button', { name: 'Next moment' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('region', { name: 'The five moments' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Done: Play It Right: Match day' })).toBeInTheDocument()
    expect(posts.filter(p => p.path.startsWith('rpc/respond_to_task'))).toEqual([])

    // Only that a moment was played is kept: its id, never the call.
    await waitFor(() => expect(posts.filter(p => p.path === 'play_it_right_played')).toHaveLength(5))
    for (const post of posts.filter(p => p.path === 'play_it_right_played')) expect(Object.keys(post.body as object)).toEqual(['moment_id'])
    // No call leaves the phone: no request anywhere carries any of the calls the player saw.
    const sent = JSON.stringify(posts.map(p => p.body))
    for (const moment of MATCH) for (const call of moment.opts) expect(sent).not.toContain(call)

    // Done is pressed: answered, with Undo until it's due.
    await user.click(screen.getByRole('button', { name: 'Done: Play It Right: Match day' }))
    await waitFor(() => expect(posts.filter(p => p.path === 'rpc/respond_to_task')).toEqual([{ path: 'rpc/respond_to_task', body: { p_task_id: 't-squad' } }]))
    await user.click(await screen.findByRole('button', { name: 'Undo Done: Play It Right: Match day' }))
    await waitFor(() => expect(posts.filter(p => p.path === 'rpc/undo_task_response')).toHaveLength(1))
  }, 60_000)

  it('a homework that isn\'t the player\'s shows nothing of it', async () => {
    backend()
    renderApp('/player/development/play-it-right/homework/t-other')
    expect(await screen.findByText('This moment isn’t here.', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'The five moments' })).toBeNull()
  }, 30_000)
})
