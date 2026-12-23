import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { pickDate, pickTime } from '../../../../tests/support/arc-pickers'
import { localTodayISO, toInstant } from '@/lib/event-time'

/**
 * TRAK-182 part 8 (Imad's plan 8a–8g): the coach's "+" opens a menu, then the
 * shortest form that makes a real record, then a check, and back to "+".
 * New event saves a draft here; Log match continues on the log's Squad step;
 * today's started training offers its register. Escape steps back one state.
 */

const COACH = { id: 'coach-quick' }
const EVENTS = `${SUPABASE_URL}/rest/v1/coach_calendar_events`
let inserted: Record<string, unknown>[]
let rows: Record<string, unknown>[]
let eventReads: number
let eventsOn: boolean

beforeEach(() => {
  signInAs(COACH)
  inserted = []
  rows = []
  eventReads = 0
  eventsOn = true
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(EVENTS, () => { eventReads++; return HttpResponse.json(rows) }),
    http.post(EVENTS, async ({ request }) => {
      inserted.push(...await request.json() as Record<string, unknown>[])
      return HttpResponse.json([{ id: 'new-1' }], { status: 201 })
    }),
    table('coach_sessions', []),
    table('squad_players', []),
    table('session_attendance', []),
    table('event_absences', []),
    // TRAK-288: Games off, so Log match is still the quick match log.
    // Coach–player P18: tasks off too, and TRAK-602 announcements and TRAK-745 awards, so the menu is Assess player and New event.
    rpc('feature_on', ({ p_feature }) => !['games', 'tasks', 'announcements', 'awards'].includes(p_feature as string) && eventsOn),
  )
})
afterEach(() => { server.events.removeAllListeners() })

async function openMenu() {
  renderApp('/coach/schedule')
  const plus = await screen.findByRole('button', { name: 'Create' })
  expect(plus).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(plus)
  return screen.findByRole('menu', { name: 'Create' })
}

/** TRAK-259: the "+" is Arc's glass menu; closed is what its trigger says (its panel morphs back into it). */
const closed = () => waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveAttribute('aria-expanded', 'false'))

describe('TRAK-182: the quick-add button', { timeout: 20_000 }, () => {
  // TRAK-265 (Imad, 22 Oct): Arc's Action morph. The "+" grows into the menu, which has its title and a close button.
  it('opens a menu that arrow keys move through, and Escape returns to the "+"', async () => {
    const menu = await openMenu()
    const items = within(menu).getAllByRole('menuitem').map(i => i.textContent)
    // TRAK-499 (Imad, 19 Nov): Log training and Log match are gone; Training and Matches replaced them.
    expect(items).toEqual(['Assess player', 'New event'])
    expect(screen.getByRole('button', { name: 'Close create' })).toBeInTheDocument()
    // Opening focuses the first action; the arrows wrap.
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'Assess player' })).toHaveFocus())
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'New event' })).toHaveFocus())
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'Assess player' })).toHaveFocus())
    await userEvent.keyboard('{ArrowUp}')
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'New event' })).toHaveFocus())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus())
    await closed()
  })

  // Imad, 16 Oct (Kostas's item 9): Assess player is a quick action too.
  it('Assess player goes to the assessment', async () => {
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Assess player' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/assess'))
  })

  // Imad, 16 Oct: an X to leave a form, and Back to the menu. TRAK-259: the "+" itself closes the menu.
  it('X closes the menu and a form; Back returns from a form to the menu; Escape steps back', async () => {
    await openMenu()
    await userEvent.click(screen.getByRole('button', { name: 'Close create' }))
    await closed()

    await userEvent.click(screen.getByRole('button', { name: 'Create' }))
    const menu = await screen.findByRole('menu', { name: 'Create' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    await userEvent.click(within(form).getByRole('button', { name: 'Back to create' }))
    await userEvent.click(within(await screen.findByRole('menu', { name: 'Create' })).getByRole('menuitem', { name: 'New event' }))
    const event = await screen.findByRole('dialog', { name: 'New event' })
    // Escape goes back to the menu, then folds it into the "+".
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('menu', { name: 'Create' })).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('menu', { name: 'Create' })).getByRole('menuitem', { name: 'New event' }))
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'New event' })).getByRole('button', { name: 'Close create' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull())
    expect(event).not.toBeInTheDocument()
    await closed()
  })

  it('New event saves a draft families never see, then says so', async () => {
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Select a start time')
    expect(inserted).toEqual([])
    await pickTime(userEvent, 'Start', '17:30')
    // TRAK-635: a training needs its title, here as in the full form.
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Give the training a title')
    expect(inserted).toEqual([])
    await userEvent.type(within(form).getByLabelText('Title'), 'Finishing in the box')
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(inserted).toHaveLength(1))
    expect(inserted[0]).toMatchObject({ coach_user_id: COACH.id, event_type: 'training', published: false, start_time: '17:30:00', event_date: localTodayISO(), title: 'Finishing in the box' })
    expect(await screen.findByText('Draft saved. Publish it from Events.')).toBeInTheDocument()
    // The form closes; the "+" is back.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull())
    await closed()
  })

  it('a match draft needs its opponent, and Escape steps back to the menu', async () => {
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    await userEvent.click(within(form).getByRole('button', { name: 'Match' }))
    await pickTime(userEvent, 'Kickoff', '16:00')
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Add the opponent')
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('menu', { name: 'Create' })).toBeInTheDocument()
    expect(inserted).toEqual([])
  })

  // TRAK-689 (Imad, 2 Dec): More details saves the draft and opens the event's own page, where the rest is filled in a
  // group at a time. The 4-step form is gone.
  it("More details saves the draft and opens the event's own page", async () => {
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    await userEvent.click(within(form).getByRole('button', { name: 'Match' }))
    await userEvent.type(within(form).getByLabelText('Opponent'), 'Synthetic Rovers')
    await pickTime(userEvent, 'Kickoff', '16:00')
    await userEvent.click(within(form).getByRole('button', { name: 'More details' }))
    await waitFor(() => expect(inserted).toHaveLength(1), { timeout: 5000 })
    expect(inserted[0]).toMatchObject({ event_type: 'match', opponent: 'Synthetic Rovers', published: false })
    // The coach is told the draft exists before its page opens.
    expect(await screen.findByText('Draft saved')).toBeInTheDocument()
    // Games is off here, so the match opens on the plain event page.
    await waitFor(() => expect(window.location.pathname).toBe('/coach/events/new-1'))
    expect(document.querySelector('[aria-label="Event steps"]')).toBeNull()
  })

  it('New event makes an Other event, which needs its name', async () => {
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    await userEvent.click(within(form).getByRole('button', { name: 'Other' }))
    await pickTime(userEvent, 'Start', '11:00')
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    expect(within(form).getByRole('alert')).toBeInTheDocument()
    expect(inserted).toEqual([])
    await userEvent.type(within(form).getByLabelText('What is it'), 'Team photo')
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(inserted).toHaveLength(1))
    expect(inserted[0]).toMatchObject({ event_type: 'other', title: 'Team photo', published: false })
  })

  // TRAK-426, kept by TRAK-689: a training already held is saved published and opened on its register.
  it('a training dated in the past offers Save and take the register, and opens its register', async () => {
    const published: unknown[] = []
    server.use(http.patch(EVENTS, async ({ request }) => { published.push(await request.json()); return HttpResponse.json([{ id: 'new-1' }]) }),
      http.post(`${SUPABASE_URL}/functions/v1/send-event-emails`, () => HttpResponse.json({})))
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    await userEvent.type(within(form).getByLabelText('Title'), 'Rondos')
    await pickTime(userEvent, 'Start', '17:30')
    const yesterday = new Date(`${localTodayISO()}T12:00:00`)
    yesterday.setDate(yesterday.getDate() - 1)
    await pickDate(userEvent, 'Date', `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`)
    expect(within(form).queryByRole('button', { name: 'Save draft' })).toBeNull()
    await userEvent.click(within(form).getByRole('button', { name: 'Save and take the register' }))
    // Two writes, then the page: allow for a busy machine.
    await waitFor(() => expect(published).toEqual([{ published: true }]), { timeout: 5000 })
    await waitFor(() => expect(window.location.pathname).toBe('/coach/training/new-1'), { timeout: 5000 })
  })

  // Tarek's #319 review: Home/Away starts unanswered, as on Schedule.
  it('a match draft nobody marked home or away is not saved as Home', async () => {
    const menu = await openMenu()
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    const form = await screen.findByRole('dialog', { name: 'New event' })
    await userEvent.click(within(form).getByRole('button', { name: 'Match' }))
    expect(within(form).getByRole('button', { name: 'Home' })).toHaveAttribute('aria-pressed', 'false')
    expect(within(form).getByRole('button', { name: 'Away' })).toHaveAttribute('aria-pressed', 'false')
    await userEvent.type(within(form).getByLabelText('Opponent'), 'Synthetic Rovers')
    await pickTime(userEvent, 'Kickoff', '16:00')
    const before = eventReads
    await userEvent.click(within(form).getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(inserted).toHaveLength(1))
    expect(inserted[0].home_away ?? null).toBeNull()
    // Schedule reloads its events, so the draft is there to publish.
    await waitFor(() => expect(eventReads).toBeGreaterThan(before))
  })

  it('with events switched off, New event says Coming soon and saves nothing', async () => {
    eventsOn = false
    // Its own coach: the app's query cache is shared, and the switch is cached per account.
    signInAs({ id: 'coach-quick-events-off' })
    const menu = await openMenu()
    // The menu is drawn once the events switch has answered (no Take register asked for).
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'New event' }))
    // "Coming soon" is a toast (useParked); the form never opens and nothing is written.
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(screen.queryByRole('dialog', { name: 'New event' })).toBeNull()
    expect(screen.getByRole('menu', { name: 'Create' })).toBeInTheDocument()
    expect(inserted).toEqual([])
  })

  // TRAK-499: "+" is Assess player and New event, nothing else; a training's register is taken in Training.
  it("doesn't offer today's started training's register", async () => {
    const today = localTodayISO()
    rows = [{
      id: 'today-1', coach_user_id: COACH.id, title: 'Finishing', event_type: 'training', published: true, status: 'scheduled',
      event_date: today, start_time: '00:00:00', starts_at: toInstant(today, '00:00'), ends_at: null, venue: null, opponent: null,
      notes: null, source: 'manual', meet_time: null, kit: null, home_away: null, cancel_reason: null,
    }]
    const menu = await openMenu()
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(within(menu).getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Assess player', 'New event'])
  })
})
