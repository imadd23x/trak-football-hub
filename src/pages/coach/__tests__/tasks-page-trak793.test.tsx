/**
 * TRAK-793 (Kostas, 10 Dec): the coach's Sent tasks page is called Tasks, at /coach/tasks, with an open New task form on
 * top, the same form as "+" › Send a task, as Announcements has its New announcement form. What was sent is listed below,
 * under Sent. Send empties the form and the new task joins the list. On a phone, "+" › Send a task opens this page; the
 * old address still opens it. Test people are named after footballers.
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc } from '../../../../tests/msw/supabase'
import { pickDate } from '../../../../tests/support/arc-pickers'
import { localTodayISO } from '@/lib/event-time'

let n = 0
let COACH = { id: 'coach-793' }
let sent: Record<string, unknown>[]
let listed: Record<string, unknown>[]

const addDays = (day: string, days: number) => {
  const d = new Date(`${day}T12:00:00`)
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}
const sentTask = (id: string, title: string) => ({ task_id: id, squad: 'U16', squad_player_id: null, player_name: null, answer_kind: 'got_it',
  title, due_at: new Date(Date.now() + 3 * 86_400_000).toISOString(), sent_at: new Date().toISOString(), time_zone: 'Europe/Athens' })

beforeEach(() => {
  COACH = { id: `coach-793-${++n}` }
  signInAs(COACH)
  sent = []
  listed = [sentTask('t-1', 'Bring your boots for the team photo')]
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
    ]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => ['events', 'tasks', 'announcements'].includes(p_feature as string)),
    rpc('coach_tasks', () => listed),
    rpc('task_answers', () => []),
    rpc('create_task', args => {
      sent.push(args)
      listed = [sentTask('t-2', String(args.p_title)), ...listed]
      return 't-2'
    }),
  )
})

describe('TRAK-793: Tasks, with the New task form on top', { timeout: 30_000 }, () => {
  it('has the New task form above what was sent, under Sent', async () => {
    renderApp('/coach/tasks')
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    const form = screen.getByRole('region', { name: 'New task' })
    expect(within(form).getByRole('textbox', { name: 'What to do' })).toBeInTheDocument()
    expect(within(form).getByRole('button', { name: 'Send' })).toBeInTheDocument()
    const list = screen.getByRole('region', { name: 'Sent' })
    expect(await within(list).findByText('Bring your boots for the team photo')).toBeInTheDocument()
    // The form comes first on the page.
    expect(form.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sends from the page, empties the form, and lists the new task first', async () => {
    renderApp('/coach/tasks')
    const form = await screen.findByRole('region', { name: 'New task' })
    const what = within(form).getByRole('textbox', { name: 'What to do' })
    await userEvent.type(what, 'Bring your shin pads')
    await userEvent.click(within(within(form).getByRole('group', { name: 'They answer' })).getByRole('button', { name: 'Done' }))
    const day = addDays(localTodayISO(), 3)
    await pickDate(userEvent.setup(), 'Due', day)
    await userEvent.click(within(form).getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toEqual([{ p_squad: 'U16', p_squad_player_id: null, p_answer_kind: 'done', p_title: 'Bring your shin pads', p_due_on: day }]))
    expect(await screen.findByText('Sent to U16')).toBeInTheDocument()
    // Empty again, back to Got it, and no preview left.
    await waitFor(() => expect(what).toHaveValue(''))
    expect(within(within(form).getByRole('group', { name: 'They answer' })).getByRole('button', { name: 'Got it' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('task-preview')).not.toBeInTheDocument()
    const list = screen.getByRole('region', { name: 'Sent' })
    await waitFor(() => expect(within(list).getAllByRole('article').map(card => card.querySelectorAll('p')[1]?.textContent))
      .toEqual(['Bring your shin pads', 'Bring your boots for the team photo']))
  })

  it('opens from the old Sent tasks address', async () => {
    renderApp('/coach/sent-tasks')
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    await waitFor(() => expect(window.location.pathname).toBe('/coach/tasks'))
  })

  it('on a phone, "+" › Send a task opens Tasks at its form', async () => {
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByRole('button', { name: 'Quick add' }))
    const menu = await screen.findByRole('menu', { name: 'Quick add' })
    await userEvent.click(await within(menu).findByRole('menuitem', { name: 'Send a task' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/coach/tasks')
    expect(screen.getByRole('region', { name: 'New task' })).toBeInTheDocument()
  })
})
