import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { pickTime } from '../../../../tests/support/arc-pickers'
import { localTodayISO } from '@/lib/event-time'
import { openNewEvent } from '@/lib/create-day'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

/**
 * TRAK-712 (TRAK-711 step 1, Imad 3 Dec): on a laptop, Create › New event opens in the centred pop-up, the page
 * dimmed behind it, not in a card hanging from the button. Same fields, same buttons, same words. Escape and Close
 * shut it and save nothing; focus goes back to Create. Matches' Add match and Training's Add training open it too.
 * A phone is unchanged (quick-add-trak182.test.tsx).
 */
const COACH = { id: 'coach-712' }
const EVENTS = `${SUPABASE_URL}/rest/v1/coach_calendar_events`
let inserted: Record<string, unknown>[]

const realMatchMedia = window.matchMedia
const screenIs = (laptop: boolean) => {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
}

beforeEach(() => {
  signInAs(COACH)
  inserted = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(EVENTS, () => HttpResponse.json([])),
    http.post(EVENTS, async ({ request }) => {
      inserted.push(...await request.json() as Record<string, unknown>[])
      return HttpResponse.json([{ id: 'new-1' }], { status: 201 })
    }),
    table('coach_sessions', []),
    table('squad_players', []),
    table('session_attendance', []),
    table('event_absences', []),
    rpc('feature_on', ({ p_feature }) => p_feature !== 'tasks' && p_feature !== 'announcements'),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; server.events.removeAllListeners() })

// The first page load is slow (lazy routes).
const createButton = () => screen.findByRole('button', { name: 'Create' }, { timeout: 5_000 })

async function openNewEventFromCreate() {
  await userEvent.click(await createButton())
  const menu = await screen.findByRole('menu', { name: 'Create' })
  await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
  return screen.findByRole('dialog', { name: 'New event' })
}

describe('TRAK-712: New event on a laptop opens in the centred pop-up', { timeout: 20_000 }, () => {
  it('opens in the centred card with the same form; Save draft saves, says so, and hands focus back to Create', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openNewEventFromCreate()
    // The laptop's pop-up (TRAK-450), not a card hanging from the button.
    expect(dialog.closest('[data-card]')).not.toBeNull()
    expect(dialog.closest('[data-face]')).toBeNull()
    // Create stays closed behind it (hidden from screen readers while the pop-up is open).
    expect(screen.getByRole('button', { name: 'Create', hidden: true })).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))
    // The same form: type, title, date, start, More details, Save draft.
    expect(within(dialog).getByRole('group', { name: 'Event type' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'More details' })).toBeInTheDocument()
    await pickTime(userEvent, 'Start', '17:30')
    await userEvent.type(within(dialog).getByLabelText('Title'), 'Finishing in the box')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(inserted).toHaveLength(1))
    expect(inserted[0]).toMatchObject({ coach_user_id: COACH.id, event_type: 'training', published: false, start_time: '17:30:00', event_date: localTodayISO(), title: 'Finishing in the box' })
    expect(await screen.findByText('Draft saved. Publish it from Events.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull())
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus())
  })

  it('Escape closes it, saves nothing, and keeps what was typed for next time', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openNewEventFromCreate()
    await userEvent.type(within(dialog).getByLabelText('Title'), 'Rondos')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull())
    expect(inserted).toEqual([])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus())
    const again = await openNewEventFromCreate()
    expect(within(again).getByLabelText('Title')).toHaveValue('Rondos')
  })

  it('Close shuts it too', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    const dialog = await openNewEventFromCreate()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull())
    expect(inserted).toEqual([])
  })

  it("a page's Add match opens the same pop-up, set to Match", async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    await createButton()
    act(() => openNewEvent('match'))
    const dialog = await screen.findByRole('dialog', { name: 'New event' })
    expect(dialog.closest('[data-card]')).not.toBeNull()
    expect(within(dialog).getByRole('button', { name: 'Match' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByLabelText('Opponent')).toBeInTheDocument()
  })

  it('a phone keeps the form growing out of the "+"', async () => {
    screenIs(false)
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByRole('button', { name: 'Create' }))
    const menu = await screen.findByRole('menu', { name: 'Create' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    expect(form.closest('[data-face]')).not.toBeNull()
    expect(form.closest('[data-card]')).toBeNull()
  })
})
