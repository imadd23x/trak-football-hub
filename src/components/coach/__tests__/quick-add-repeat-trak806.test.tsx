import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { pickDate, pickTime } from '../../../../tests/support/arc-pickers'
import { localTodayISO } from '@/lib/event-time'

/**
 * TRAK-806 (Kostas, 13 Dec; mockup approved the same day): "+" › New event has Repeats weekly, so a coach sees it before
 * publishing anything. Since TRAK-689 it sat only behind the When pencil on the event's own page, which Save draft
 * never opens. On, Save makes every week as drafts in one series, in one write; a match and a past date have no repeat.
 */

const COACH = { id: 'coach-repeat-806' }
const EVENTS = `${SUPABASE_URL}/rest/v1/coach_calendar_events`
let inserted: Record<string, unknown>[]
let posts: number

beforeEach(() => {
  signInAs(COACH)
  inserted = []
  posts = 0
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(EVENTS, () => HttpResponse.json([])),
    http.post(EVENTS, async ({ request }) => {
      posts++
      const made = await request.json() as Record<string, unknown>[]
      inserted.push(...made)
      return HttpResponse.json(made.map((_, i) => ({ id: `new-${i + 1}` })), { status: 201 })
    }),
    table('coach_sessions', []),
    table('squad_players', []),
    table('session_attendance', []),
    table('event_absences', []),
    rpc('feature_on', ({ p_feature }) => !['games', 'tasks', 'announcements', 'awards'].includes(p_feature as string)),
  )
})
afterEach(() => { server.events.removeAllListeners() })

/** `days` after today, as YYYY-MM-DD in the coach's own calendar. */
function inDays(days: number) {
  const date = new Date(`${localTodayISO()}T12:00:00`)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

async function openNewEvent() {
  renderApp('/coach/schedule')
  await userEvent.click(await screen.findByRole('button', { name: 'Quick add' }))
  const menu = await screen.findByRole('menu', { name: 'Quick add' })
  await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
  return screen.findByRole('dialog', { name: 'New event' })
}

describe('TRAK-806: Repeats weekly in "+" › New event', { timeout: 30_000 }, () => {
  it('is offered for a training and an Other event, never for a match or a past date', async () => {
    const form = await openNewEvent()
    expect(within(form).getByRole('switch', { name: 'Repeats weekly' })).not.toBeChecked()
    await userEvent.click(within(form).getByRole('button', { name: 'Other' }))
    expect(within(form).getByRole('switch', { name: 'Repeats weekly' })).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('button', { name: 'Match' }))
    expect(within(form).queryByRole('switch', { name: 'Repeats weekly' })).toBeNull()
    await userEvent.click(within(form).getByRole('button', { name: 'Training' }))
    await pickDate(userEvent, 'Date', inDays(-1))
    expect(within(form).queryByRole('switch', { name: 'Repeats weekly' })).toBeNull()
  })

  it('turned on, Save makes every week as drafts in one series, in one write, and says how many', async () => {
    const form = await openNewEvent()
    await userEvent.type(within(form).getByLabelText('Title'), 'Finishing in the box')
    await pickTime(userEvent, 'Start', '17:30')
    await userEvent.click(within(form).getByRole('switch', { name: 'Repeats weekly' }))
    // The event's own day is already picked.
    const days = within(form).getByRole('group', { name: 'Repeat on' })
    expect(within(days).getAllByRole('button').filter(day => day.getAttribute('aria-pressed') === 'true')).toHaveLength(1)
    // No end date yet: a problem in words, and nothing saved.
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Select the date the series ends')
    expect(inserted).toEqual([])
    await pickDate(userEvent, 'Ends on', inDays(14))
    await userEvent.click(within(form).getByRole('button', { name: 'Save 3 drafts' }))
    await waitFor(() => expect(inserted).toHaveLength(3))
    expect(posts).toBe(1)
    expect(inserted.map(row => row.event_date)).toEqual([inDays(0), inDays(7), inDays(14)])
    for (const row of inserted) expect(row).toMatchObject({ event_type: 'training', published: false, title: 'Finishing in the box', start_time: '17:30:00' })
    const series = inserted[0].series_id
    expect(series).toEqual(expect.any(String))
    expect(inserted.every(row => row.series_id === series)).toBe(true)
    expect(await screen.findByText('Saved 3 events as drafts. Tap Publish when they’re ready.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull())
  })

  it("with the repeat on, More details makes the series and opens the first week's page", async () => {
    const form = await openNewEvent()
    await userEvent.click(within(form).getByRole('button', { name: 'Other' }))
    await userEvent.type(within(form).getByLabelText('What is it'), 'Team photo')
    await pickTime(userEvent, 'Start', '11:00')
    await userEvent.click(within(form).getByRole('switch', { name: 'Repeats weekly' }))
    await pickDate(userEvent, 'Ends on', inDays(7))
    await userEvent.click(within(form).getByRole('button', { name: 'More details' }))
    await waitFor(() => expect(inserted).toHaveLength(2))
    expect(inserted[0].series_id).toEqual(expect.any(String))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/events/new-1'), { timeout: 5000 })
  })

  it('turned off again, Save makes one draft and no series, as before', async () => {
    const form = await openNewEvent()
    await userEvent.type(within(form).getByLabelText('Title'), 'Rondos')
    await pickTime(userEvent, 'Start', '17:30')
    await userEvent.click(within(form).getByRole('switch', { name: 'Repeats weekly' }))
    await pickDate(userEvent, 'Ends on', inDays(14))
    await userEvent.click(within(form).getByRole('switch', { name: 'Repeats weekly' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(inserted).toHaveLength(1))
    expect(inserted[0].series_id ?? null).toBeNull()
    expect(await screen.findByText('Draft saved. Publish it from Events.')).toBeInTheDocument()
  })
})
