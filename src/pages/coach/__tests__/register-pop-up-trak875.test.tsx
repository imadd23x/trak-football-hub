/**
 * TRAK-875 (Coach mockup 4/13, Imad 17 Dec): after a training the coach takes the register without opening the session,
 * in a centred pop-up (a sheet on a phone), with All here; Save turns it into "How did it go?" (Notes), which can be
 * skipped. From Past trainings' rows and the Next training card here; Home's to-do and Events use the same pop-up.
 * Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const onTheMinute = (ms: number) => Math.ceil(ms / MINUTE) * MINUTE
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const hm = (ms: number) => new Date(ms).toISOString().slice(11, 16)

let n = 0
let COACH = { id: 'coach-875' }
function training(id: string, start: number, over: Record<string, unknown> = {}) {
  return {
    id, coach_user_id: COACH.id, squad: 'U16', title: `Training ${id}`, event_type: 'training', published: true, status: 'scheduled',
    starts_at: new Date(start).toISOString(), ends_at: new Date(start + 90 * MINUTE).toISOString(),
    event_date: ymd(start), start_time: `${hm(start)}:00`, venue: 'Pitch 2', family_note: null, ...over,
  }
}
const practice = (position: number, name: string, over: Record<string, unknown> = {}) => ({
  position, name, minutes: 15, how: '', tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '',
  source: 'own', drill_id: null, library_session: null, ...over,
})

/** Trainings, plans, registers (completed sessions by event) and Notes as the database keeps them. Notes written are
 *  kept for the test to read. */
function database(events: Record<string, unknown>[], plans: Record<string, Record<string, unknown>[]> = {},
  registers: Record<string, string> = {}, startNotes: Record<string, unknown>[] = []) {
  const notes = [...startNotes]
  const written: Record<string, unknown>[] = []
  // One row by eq.<id>; every row asked for by in.(…); everything when unfiltered.
  const eq = (url: URL, key: string) => url.searchParams.get(key)?.match(/^eq\.(.*)$/)?.[1]
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
      const id = eq(new URL(request.url), 'id')
      return HttpResponse.json(id ? events.filter(e => e.id === id) : events)
    }),
    http.get(`${SUPABASE_URL}/rest/v1/training_plans`, ({ request }) => {
      const id = eq(new URL(request.url), 'event_id')
      const rows = Object.keys(plans).map(event_id => ({ event_id, updated_at: '2026-11-01T10:00:00Z' }))
      return HttpResponse.json(id ? rows.filter(r => r.event_id === id) : rows)
    }),
    http.get(`${SUPABASE_URL}/rest/v1/training_plan_practices`, ({ request }) => {
      const id = eq(new URL(request.url), 'event_id')
      if (id) return HttpResponse.json(plans[id] ?? [])
      return HttpResponse.json(Object.entries(plans).flatMap(([event_id, rows]) => rows.map(row => ({ event_id, ...row }))))
    }),
    http.get(`${SUPABASE_URL}/rest/v1/coach_sessions`, () =>
      HttpResponse.json(Object.entries(registers).map(([event_id, id]) => ({ id, event_id })))),
    http.get(`${SUPABASE_URL}/rest/v1/training_notes`, () => HttpResponse.json(notes)),
    http.post(`${SUPABASE_URL}/rest/v1/training_notes`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      written.push(body)
      notes.push(body)
      return HttpResponse.json({ event_id: body.event_id })
    }),
  )
  return written
}

beforeEach(() => {
  COACH = { id: `coach-875-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Pep Guardiola', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Trak Test Academy', logo_url: null }]),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Mohamed Salah', age_group: 'U16', status: 'active' },
      { id: 'sp-2', coach_user_id: COACH.id, player_name: 'Virgil van Dijk', age_group: 'U16', status: 'active' },
    ]),
    table('session_attendance', [{ session_id: 'session-done', squad_player_id: 'sp-1', status: 'present' },
      { session_id: 'session-done', squad_player_id: 'sp-2', status: 'present' }]),
    table('event_absences', []),
    table('coach_drills', []),
    table('training_plan_drafts', []),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', () => true),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

/** TRAK-584: the card is the "Next training" region, as Matches' is "Next match"; the training's name is under the label. */
async function nextCard(title: string) {
  const card = await screen.findByRole('region', { name: 'Next training' }, { timeout: 5000 })
  await within(card).findByText(title, { selector: 'p' }, { timeout: 5000 })
  return card
}
const menu = async (user: ReturnType<typeof userEvent.setup>, card: HTMLElement, main: string) => {
  await user.click(within(card).getByRole('button', { name: `${main} more actions` }))
  const items = (await screen.findAllByRole('menuitem')).map(item => item.textContent)
  await user.keyboard('{Escape}')
  return items
}


/** The register the pop-up saved: the present list sent to take_event_register. */
function registerCalls() {
  const calls: Record<string, unknown>[] = []
  server.use(rpc('take_event_register', args => { calls.push(args); return 'session-new' }))
  return calls
}

describe('TRAK-875: the register from outside the session, then "How did it go?"', { timeout: 30_000 }, () => {
  it('Past trainings: a training with no register takes it from its row; All here; Save, then Skip and close', async () => {
    const user = userEvent.setup()
    const written = database([training('done', onTheMinute(Date.now() - 2 * DAY), { title: 'Pressing triggers' }),
      training('kept', onTheMinute(Date.now() - 4 * DAY), { title: 'Finishing' })], {}, { kept: 'session-done' })
    const calls = registerCalls()
    renderApp('/coach/training/past')
    const past = await screen.findByRole('list', { name: 'Past trainings' }, { timeout: 5000 })
    const row = (await within(past).findByRole('link', { name: /Pressing triggers/ })).closest('li')!
    // The button says it: no status word repeats it (it read "No register taken" beside "Take register").
    expect(row).not.toHaveTextContent(/No register taken|Finished/)
    // The button sits beside the row's link, not in it.
    const take = within(row).getByRole('button', { name: 'Take register' })
    expect(take.closest('a')).toBeNull()
    // A training whose register was taken keeps its count and has no button.
    const kept = (await within(past).findByRole('link', { name: /Finishing/ })).closest('li')!
    expect(within(kept).queryByRole('button', { name: 'Take register' })).toBeNull()

    await user.click(take)
    const dialog = await screen.findByRole('dialog', { name: 'Take register' })
    expect(await within(dialog).findByText('2 present, 0 absent')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'All here' })).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Mohamed Salah: present' }))
    expect(within(dialog).getByText('1 present, 1 absent')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'All here' }))
    expect(within(dialog).getByText('2 present, 0 absent')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save register' }))
    await waitFor(() => expect(calls).toEqual([{ p_event_id: 'done', p_present: ['sp-1', 'sp-2'] }]))

    // The same pop-up asks how it went.
    const notes = await screen.findByRole('dialog', { name: 'How did it go?' })
    expect(within(notes).getByText('Would you run this session again?')).toBeInTheDocument()
    await user.click(within(notes).getByRole('button', { name: 'Skip and close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(written).toEqual([expect.objectContaining({ event_id: 'done', again: null })])
  })

  it('the Next training card after the training, with no register: Take register first, Notes behind it', async () => {
    const user = userEvent.setup()
    const written = database([training('today', onTheMinute(Date.now() - 3 * HOUR), { title: 'Pressing triggers' })])
    const calls = registerCalls()
    renderApp('/coach/training')
    const card = await screen.findByRole('region', { name: 'Next training' }, { timeout: 5000 })
    await user.click(await within(card).findByRole('button', { name: 'Take register more actions' }))
    expect((await screen.findAllByRole('menuitem')).map(item => item.textContent)).toEqual(['Notes', 'Logistics'])
    await user.keyboard('{Escape}')
    await user.click(within(card).getByRole('button', { name: 'Take register' }))
    const dialog = await screen.findByRole('dialog', { name: 'Take register' })
    await user.click(await within(dialog).findByRole('button', { name: 'Save register' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    const notes = await screen.findByRole('dialog', { name: 'How did it go?' })
    await user.click(within(notes).getByRole('button', { name: /^Yes$/ }))
    await user.click(within(notes).getByRole('button', { name: 'Save and close' }))
    await waitFor(() => expect(written).toEqual([expect.objectContaining({ event_id: 'today', again: 'yes' })]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
