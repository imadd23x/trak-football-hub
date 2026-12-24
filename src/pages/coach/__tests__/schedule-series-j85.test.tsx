// @story J8
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { atMorningToday } from '../../../../tests/support/clock'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { chooseCardAction, endActions } from '../../../../tests/support/schedule-actions'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { localTodayISO, toAcademyInstant, toInstant } from '@/lib/event-time'
import { pickDate, pickTime } from '../../../../tests/support/arc-pickers'

/**
 * TRAK-128 (J8.5). The coach enters a weekly training once, with an end date,
 * on one or more weekdays; each date is its own row under one series_id.
 * Editing, cancelling, publishing or deleting a week asks: only this week, or
 * this and following weeks. Driven through the rendered app and the real SDK.
 */

const COACH = { id: 'coach-1' }
const today = localTodayISO()
const shift = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const EVENTS = `${SUPABASE_URL}/rest/v1/coach_calendar_events`
// A Monday two to three weeks out, and the Wednesday eight weeks on: near
// enough that the date picker reaches it in a tap or two (TRAK-157).
const MONDAY = shift(today, 14 + ((8 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7))
const LAST_WEDNESDAY = shift(MONDAY, 51)

const week = (id: string, offset: number, over: Record<string, unknown> = {}) => {
  const date = shift(today, offset)
  return {
    id, coach_user_id: COACH.id, title: 'Training', event_type: 'training', series_id: 'series-1',
    starts_at: toInstant(date, '18:00'), ends_at: null, event_date: date, start_time: '18:00:00',
    venue: 'Academy Pitch 2', opponent: null, notes: null, published: true, source: 'manual',
    meet_time: null, kit: null, home_away: null, status: 'scheduled', cancel_reason: null, ...over,
  }
}

type Write = { method: string; query: string; body: unknown }
let writes: Write[]
let rows: Record<string, unknown>[]
let emailNudges: number

function fixtures() {
  writes = []
  emailNudges = 0
  // Last week, this week (today), and two more; the one after next is cancelled.
  rows = [week('w0', -7), week('w1', 0), week('w2', 7, { status: 'cancelled' }), week('w3', 14)]
  const write = (method: string) => async ({ request }: { request: Request }) => {
    const body = method === 'delete' ? null : await request.json()
    writes.push({ method, query: decodeURIComponent(new URL(request.url).search), body })
    const n = Array.isArray(body) ? body.length : 1
    return HttpResponse.json(Array.from({ length: n }, (_, i) => ({ id: `written-${i}` })), { status: method === 'post' ? 201 : 200 })
  }
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(EVENTS, () => HttpResponse.json(rows)),
    table('coach_sessions', []),
    // TRAK-176: a new event waits for the coach's squads.
    table('squad_players', []),
    // TRAK-294: Training off, so its nav tab doesn't add a second "Training" to the page.
    // TRAK-288: Games off too: with it on, a new match asks its competition.
    rpc('feature_on', ({ p_feature }) => p_feature !== 'training' && p_feature !== 'games'),
    http.post(EVENTS, write('post')),
    http.patch(EVENTS, write('patch')),
    http.delete(EVENTS, write('delete')),
    // TRAK-135: the app asks the server to send queued family emails.
    http.post(`${SUPABASE_URL}/functions/v1/send-event-emails`, () => {
      emailNudges++
      return HttpResponse.json({ accepted: true }, { status: 202 })
    }),
  )
}

async function open() {
  renderApp('/coach/schedule')
  // The colour key says "Training" before the events arrive, so wait for today's card too. (These tests used to pass
  // only after an earlier test in this file had loaded the page once.)
  await waitFor(() => expect(screen.getAllByText('Training').length).toBeGreaterThan(1))
  await waitFor(() => expect(screen.queryByRole('note', { name: 'This screen is coming soon' })).toBeNull())
}

// Picking through Arc's pickers takes a few seconds on a busy runner (TRAK-157).
describe('J8.5: a weekly training series', { timeout: 20_000 }, () => {
  afterEach(() => { server.events.removeAllListeners(); vi.useRealTimers() })
  beforeEach(() => {
    // TRAK-230: this week's 18:00 training is still to come, so it can be edited.
    atMorningToday()
    signInAs(COACH)
    fixtures()
  })

  it('cancels only this week, or this and following weeks', async () => {
    await open()
    await chooseCardAction('Training', 'Cancel')
    let sheet = screen.getByRole('dialog', { name: 'Cancel event' })
    expect(within(sheet).getByRole('button', { name: 'Only this week' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel event' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ method: 'patch', query: '?id=eq.w1&select=id', body: { status: 'cancelled' } })

    // TRAK-168: one cancelled week is offered to the team group; Done closes it.
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Event cancelled' })).getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await chooseCardAction('Training', 'Cancel')
    sheet = screen.getByRole('dialog', { name: 'Cancel event' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'This and following weeks' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel event' }))
    // Imad's #263 review: only published weeks are cancelled. Unpublished
    // drafts in the range are deleted, never left cancelled and undeletable.
    await waitFor(() => expect(writes).toHaveLength(3))
    expect(writes[1]).toMatchObject({
      method: 'patch',
      query: `?series_id=eq.series-1&event_date=gte.${today}&status=eq.scheduled&published=eq.true&select=id`,
      body: { status: 'cancelled' },
    })
    expect(writes[2]).toMatchObject({
      method: 'delete',
      query: `?series_id=eq.series-1&event_date=gte.${today}&published=eq.false&status=eq.scheduled&select=id`,
    })
    // TRAK-135: each cancel asks for the families' email; the series is one email per person.
    await waitFor(() => expect(emailNudges).toBe(2))
    // TRAK-168 (Imad, 18 Oct): the share is still offered, for this week's event
    // only; the following weeks get no message.
    const done = await screen.findByRole('dialog', { name: 'Event cancelled' })
    // What the toast used to say stays: the cancel, and the drafts removed after it.
    expect(done).toHaveTextContent('1 unpublished draft removed.')
    const whatsapp = vi.spyOn(window, 'open').mockReturnValue(null)
    await userEvent.click(within(done).getByRole('button', { name: /Share/ }))
    const text = new URL(String(whatsapp.mock.calls[0][0])).searchParams.get('text')!
    whatsapp.mockRestore()
    expect(text).toContain('/event/w1')
    expect(text.match(/trakfootball\.com\/event\//g)).toHaveLength(1)
  })

  it('publishes this and following draft weeks in one go', async () => {
    rows = rows.map(r => ({ ...r, published: false }))
    await open()
    await userEvent.click(screen.getByRole('button', { name: 'Publish Training' }))
    const sheet = screen.getByRole('dialog', { name: 'Publish event' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'This and following weeks' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({
      method: 'patch',
      query: `?series_id=eq.series-1&event_date=gte.${today}&published=eq.false&status=eq.scheduled&select=id`,
      body: { published: true },
    })
    await waitFor(() => expect(emailNudges).toBe(1)) // TRAK-135
  })

  it('deletes only this draft week, never a published one', async () => {
    rows = rows.map(r => ({ ...r, published: false }))
    await open()
    await chooseCardAction('Training', 'Delete')
    const sheet = screen.getByRole('dialog', { name: 'Delete draft' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Only this week' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ method: 'delete', query: '?id=eq.w1&select=id' })
  })

  it('marks a series week as Weekly on its card', async () => {
    await open()
    // TRAK-913: the row leads with its time, and its state line says the week repeats.
    const week = screen.getAllByText('Training', { selector: 'p' })[0].closest('li') as HTMLElement
    expect(within(week).getByText('18:00')).toBeInTheDocument()
    expect(within(week).getByText('Repeats weekly')).toBeInTheDocument()
  })
})
