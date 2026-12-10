import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc } from '../../../../tests/msw/supabase'
import { pickDate } from '../../../../tests/support/arc-pickers'
import { localTodayISO } from '@/lib/event-time'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

/**
 * TRAK-713 (TRAK-711 step 2, Imad 3 Dec): on a laptop, Create › Send a task opens its form in Create's pop-up
 * (TRAK-712), the page dimmed behind it, not in a card hanging from the button. Same fields, buttons and words. Send
 * sends to the whole squad or one player, says so, and closes. Escape sends nothing; focus goes back to Create. A phone
 * is unchanged (send-task-p18.test.tsx). Test people are named after footballers.
 */
let n = 0
let COACH = { id: 'coach-713' }
let sent: Record<string, unknown>[]

const realMatchMedia = window.matchMedia
const screenIs = (laptop: boolean) => {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
}

beforeEach(() => {
  // A new id per test: the app's query cache is keyed by user.
  COACH = { id: `coach-713-${++n}` }
  signInAs(COACH)
  sent = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
    ]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'events' || p_feature === 'tasks'),
    rpc('create_task', args => { sent.push(args); return 'task-1' }),
    rpc('coach_tasks', () => []),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

async function openFromCreate() {
  await userEvent.click(await screen.findByRole('button', { name: 'Create' }, { timeout: 5_000 }))
  const menu = await screen.findByRole('menu', { name: 'Create' })
  await userEvent.click(await within(menu).findByRole('menuitem', { name: 'Send a task' }))
  return screen.findByRole('dialog', { name: 'Send a task' })
}

describe('TRAK-713: Send a task on a laptop opens in the pop-up', { timeout: 20_000 }, () => {
  it('opens in the centred card; sends to the whole squad, says so, closes, and hands focus back to Create', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openFromCreate()
    expect(dialog.closest('[data-card]')).not.toBeNull()
    expect(dialog.closest('[data-face]')).toBeNull()
    // The same form.
    expect(within(dialog).getByRole('combobox', { name: 'To' })).toBeInTheDocument()
    expect(within(dialog).getByRole('group', { name: 'They answer' })).toBeInTheDocument()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'What to do' }), 'Bring your shin pads')
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toEqual([{ p_squad: 'U16', p_squad_player_id: null, p_answer_kind: 'got_it', p_title: 'Bring your shin pads', p_due_on: localTodayISO() }]))
    expect(await screen.findByText('Sent to U16')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Send a task' })).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus())
  })

  it('sends to one player picked in To', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openFromCreate()
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'To' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Angelos Charisteas' }))
    // Picking from the list leaves the pop-up open.
    expect(screen.getByRole('dialog', { name: 'Send a task' })).toBeInTheDocument()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'What to do' }), 'Your first touch')
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toEqual([{ p_squad: 'U16', p_squad_player_id: 'sp-1', p_answer_kind: 'got_it', p_title: 'Your first touch', p_due_on: localTodayISO() }]))
    expect(await screen.findByText('Sent to Angelos Charisteas')).toBeInTheDocument()
  })

  it('Escape closes it and sends nothing; focus goes back to Create', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openFromCreate()
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'What to do' }), 'Not this one')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Send a task' })).toBeNull())
    expect(sent).toEqual([])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus())
  })

  // TRAK-793 (Kostas, 10 Dec): a phone no longer grows the form out of the "+"; it opens Tasks, at its form.
  it('a phone opens Tasks, with its New task form, instead of a form in the "+"', async () => {
    screenIs(false)
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByRole('button', { name: 'Quick add' }, { timeout: 5_000 }))
    const menu = await screen.findByRole('menu', { name: 'Quick add' })
    await userEvent.click(await within(menu).findByRole('menuitem', { name: 'Send a task' }))
    const what = await screen.findByRole('textbox', { name: 'What to do' })
    expect(what.closest('[data-face]')).toBeNull()
    expect(what.closest('[data-card]')).toBeNull()
    expect(what.closest('section')).toHaveAccessibleName('New task')
    expect(window.location.pathname).toBe('/coach/tasks')
  })
})
