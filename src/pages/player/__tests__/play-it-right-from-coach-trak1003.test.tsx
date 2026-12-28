/**
 * TRAK-1003 (Play It Right, new look 11/15): a topic a coach sent waits on Play It Right under From Coach: the topic, the
 * coach's line, the day and Play. Its page says who it's from and the line. Playing it to its end answers the homework;
 * its practice alone does not. TRAK-1007: homework from before the topics is a plain row in To do. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { loadCurriculum, topicById, type RoundOf } from '@/lib/library/curriculum'

const PLAY_IT_RIGHT = '/player/development/play-it-right'
const LINE = 'You cover Dellas when he steps in.'
const DUE = new Date(Date.now() + 5 * 86_400_000).toISOString()
const task = (id: string, title: string, answered = false) => ({
  task_id: id, title, source_type: 'play_it_right', source_id: `h-${id}`, answer_kind: 'done', due_at: DUE, time_zone: 'Europe/Athens',
  answered, outdated: false, updated: false, coach_name: 'Otto Rehhagel', sent_at: '2026-12-28T09:00:00Z',
})
/** What each homework's send stored: a topic and the coach's line, or one of the parts from before the topics. */
const HOMEWORK: Record<string, { part: string; moment_ids: string[]; why_line: string | null }> = {
  'task-topic': { part: 'tec05', moment_ids: ['tec051', 'tec055', 'tec052', 'tec058', 'tec053', 'tec059'], why_line: LINE },
  'task-done': { part: 'tac01', moment_ids: [], why_line: null },
  'task-old': { part: 'match', moment_ids: [], why_line: null },
}

let n = 0
function backend(played: string[] = []) {
  const me = { id: `player-1003-${++n}` }
  signInAs(me)
  const answered: unknown[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Angelos Charisteas' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: `${new Date().getUTCFullYear() - 15}-01-01` }]),
    table('squad_players', [{ id: 'sq-1003', coach_user_id: 'coach-1003', age_group: 'U16', status: 'active', position: 'Defender' }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_help_contacts', () => [{ contact_name: null, contact_phone: null, helpline_name: null, helpline_phone: null, emergency_phone: '112', ambulance_phone: '112' }]),
    rpc('my_tasks', () => [task('task-topic', 'Play It Right: First touch'), task('task-done', 'Play It Right: Find space', true), task('task-old', 'Play It Right: Match day')]),
    rpc('my_play_it_right_homework', ({ p_task_id }) => [HOMEWORK[p_task_id as string]]),
    rpc('respond_to_task', body => { answered.push(body); return null }),
    table('play_it_right_best', []), rpc('save_play_it_right_best', body => (body as { p_best: number }).p_best),
    table('play_it_right_played', played.map(moment_id => ({ moment_id, played_at: '2026-12-20T10:00:00Z' }))),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => new HttpResponse(null, { status: 201 })),
  )
  return answered
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('TRAK-1003: a topic from the coach', () => {
  it('waits on Play It Right under From Coach: the topic, the line, the day and Play; nothing else of the coach\'s', async () => {
    backend()
    renderApp(PLAY_IT_RIGHT)
    const from = within(await screen.findByRole('region', { name: 'From Coach Otto Rehhagel' }, { timeout: 8000 }))
    expect(await from.findByRole('link', { name: 'First touch' })).toHaveAttribute('href', `${PLAY_IT_RIGHT}/topic/tec05`)
    expect(from.getByText(LINE)).toBeInTheDocument()
    expect(from.getByText(/^From Coach Otto Rehhagel, homework, due /)).toBeInTheDocument()
    // Only the topic still to play: not the one answered, not homework from before the topics.
    expect(from.getAllByRole('listitem')).toHaveLength(1)
    await userEvent.click(from.getByRole('button', { name: 'Play: First touch' }))
    await waitFor(() => expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/tec05/play`))
  }, 30_000)

  it('TRAK-1007: homework from before the topics is a plain row: its title as sent and Done, nothing to open', async () => {
    const answered = backend()
    // An academy without the player frame, whose Home has My tasks.
    server.use(rpc('family_feature_on', () => false), ...['matches', 'coach_assessments', 'coach_shared_feedback', 'recognition_awards'].map(name => table(name, [])),
      rpcRows('child_events', []), rpc('season_plan_for_player', () => []), rpc('my_announcements', () => []), rpc('get_player_invites_for_current_user', () => []))
    renderApp('/player/home')
    const old = await screen.findByRole('heading', { name: 'Play It Right: Match day' }, { timeout: 8000 })
    expect(within(old).queryByRole('link')).toBeNull()
    const row = within(old.closest('article')!)
    await userEvent.click(await row.findByRole('button', { name: 'Done: Play It Right: Match day' }))
    expect(row.getAllByRole('button')).toHaveLength(1)
    await waitFor(() => expect(answered).toEqual([expect.objectContaining({ p_task_id: 'task-old' })]))
  }, 30_000)

  it('its page says who it\'s from and the line; played to its end, the homework is answered, once', async () => {
    const c = await loadCurriculum()
    const rounds = topicById(c, 'tec05')!.rounds
    // Played up to the second call before it was sent: the lesson goes on from there.
    const answered = backend(['tec051', 'tec055', 'tec052', 'tec058'])
    renderApp(`${PLAY_IT_RIGHT}/topic/tec05`)
    const card = within(await screen.findByRole('article', { name: 'First touch' }, { timeout: 8000 }))
    expect(await card.findByText(LINE)).toBeInTheDocument()
    expect(card.getByText(/^From Coach Otto Rehhagel, due /)).toBeInTheDocument()

    await userEvent.click(card.getByRole('button', { name: 'Play' }))
    const call = rounds[4] as RoundOf<'call'>
    await screen.findByRole('heading', { name: call.title, level: 2 }, { timeout: 8000 })
    await press(call.options[0].text)
    await press('Next')
    expect(answered).toEqual([])
    await screen.findByRole('heading', { name: 'Now try it', level: 2 })
    await press('I counted already')
    await press('Save')
    await press('Done')
    await waitFor(() => expect(answered).toEqual([{ p_task_id: 'task-topic' }]))
    expect(await screen.findByRole('heading', { name: 'Done' }, { timeout: 4000 })).toBeInTheDocument()
    expect(answered).toHaveLength(1)
  }, 40_000)

  it('its practice alone (Beat your best) is not the topic: the homework stays to do', async () => {
    const answered = backend()
    renderApp(`${PLAY_IT_RIGHT}/topic/tec05`)
    await userEvent.click(within(await screen.findByRole('region', { name: 'Beat your best' }, { timeout: 8000 })).getByRole('button', { name: 'Start' }))
    await press('I counted already')
    const field = await screen.findByRole('spinbutton', { name: 'Your number' })
    fireEvent.change(field, { target: { value: '12' } })
    fireEvent.blur(field)
    await press('Save')
    await screen.findByRole('heading', { name: 'That’s your mark' })
    await press('Done')
    await waitFor(() => expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/tec05`), { timeout: 8000 })
    expect(await screen.findByText(LINE)).toBeInTheDocument()
    expect(answered).toEqual([])
  }, 30_000)
})
