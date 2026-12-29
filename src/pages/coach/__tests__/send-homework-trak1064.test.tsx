import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table } from '../../../../tests/msw/supabase'
import { pickDate } from '../../../../tests/support/arc-pickers'
import { localTodayISO } from '@/lib/event-time'
import { i18n, showLanguage } from '@/lib/i18n'

/**
 * TRAK-1064: on Tasks › New task the form is a task from the start, with nothing about Play It Right to choose first.
 * Send homework, beside What to do, swaps the words and They answer for the topics; Write a task, in the same place,
 * goes back with the words kept. Test people are named after footballers.
 */

let n = 0
let sent: [string, Record<string, unknown>][]

beforeEach(() => {
  const COACH = { id: `coach-1064-${++n}` }
  signInAs(COACH)
  sent = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []), table('season_plans', []), table('player_objectives', []),
    table('play_it_right_homework', []), rpcRows('coach_player_birth_dates', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1', age: 15, position: 'Defender' },
    ]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'tasks'),
    rpc('coach_tasks', () => []),
    rpc('create_task', args => { sent.push(['task', args]); return 'task-1' }),
    rpc('send_play_it_right_topic', args => { sent.push(['homework', args]); return 'task-2' }),
  )
})
afterEach(async () => { cleanup(); localStorage.clear(); await i18n.changeLanguage('en') })

const newTask = async () => {
  renderApp('/coach/tasks')
  return within(await screen.findByRole('region', { name: 'New task' }))
}
const what = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'What to do' })

describe('TRAK-1064: Send homework', { timeout: 20_000 }, () => {
  it('starts as a task: What to do, then They answer, and no What row', async () => {
    const form = await newTask()
    expect(form.getByText('What to do')).toBeInTheDocument()
    const answer = form.getByRole('group', { name: 'They answer' })
    expect(what().compareDocumentPosition(answer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(form.queryByRole('group', { name: 'What' })).toBeNull()
    expect(form.queryByText('Play It Right')).toBeNull()
  })

  it('one tap swaps in the topics; Write a task goes back with the words and the answer kept', async () => {
    const form = await newTask()
    await userEvent.type(what(), 'Bring your shin pads')
    await userEvent.click(within(form.getByRole('group', { name: 'They answer' })).getByRole('button', { name: 'Done' }))
    await userEvent.click(form.getByRole('button', { name: 'Send homework' }))
    expect(await form.findByRole('group', { name: 'This week\'s topics' })).toBeInTheDocument()
    expect(form.queryByRole('textbox', { name: 'What to do' })).toBeNull()
    expect(form.queryByRole('group', { name: 'They answer' })).toBeNull()
    // The same button, so a keyboard keeps its place.
    const back = form.getByRole('button', { name: 'Write a task' })
    expect(back).toHaveFocus()
    await userEvent.click(back)
    expect(what()).toHaveValue('Bring your shin pads')
    expect(within(form.getByRole('group', { name: 'They answer' })).getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true')
    expect(form.queryByRole('group', { name: 'This week\'s topics' })).toBeNull()
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(form.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toEqual([['task', { p_squad: 'U16', p_squad_player_id: null, p_answer_kind: 'done', p_title: 'Bring your shin pads', p_due_on: localTodayISO() }]]))
  })

  it('sending homework leaves a half-written task where it was', async () => {
    const form = await newTask()
    await userEvent.type(what(), 'Bring your')
    await userEvent.click(form.getByRole('button', { name: 'Send homework' }))
    await form.findByRole('group', { name: 'This week\'s topics' })
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(form.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent.map(([kind]) => kind)).toEqual(['homework']))
    await screen.findByText('Sent to U16')
    await userEvent.click(form.getByRole('button', { name: 'Write a task' }))
    expect(what()).toHaveValue('Bring your')
  })

  it('the way back is there when the topics don\'t load', async () => {
    server.use(http.get('*/rest/v1/play_it_right_homework', () => HttpResponse.json({ message: 'down' }, { status: 400 })))
    const form = await newTask()
    await userEvent.click(form.getByRole('button', { name: 'Send homework' }))
    expect(await form.findByRole('button', { name: 'Retry' }, { timeout: 10_000 })).toBeInTheDocument()
    await userEvent.click(form.getByRole('button', { name: 'Write a task' }))
    expect(what()).toBeInTheDocument()
  })

  it('says both in Greek', async () => {
    await showLanguage('el')
    renderApp('/coach/tasks')
    await userEvent.click(await screen.findByRole('button', { name: 'Άσκηση για το σπίτι' }, { timeout: 8000 }))
    expect(await screen.findByRole('button', { name: 'Γράψτε εργασία' })).toBeInTheDocument()
  })
})
