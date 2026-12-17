/**
 * TRAK-877 (Coach mockup 6/13, Imad, 17 Dec): "the 'how long' should be a select dropdown (ui arc) … starting from 10
 * mins, 15, 20, 25, up to 60 mins. Also, for the rename of the drill or exercise, use ui arc's inline edit component.
 * Also in training plan, remove the 'everyone plays' helper line." Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { localParts } from '@/lib/event-time'
import { listOptions, pickOption } from '@/test/arc-select'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const start = Math.ceil((Date.now() + DAY) / MINUTE) * MINUTE
let n = 0
let COACH = { id: 'coach-877' }

beforeEach(() => {
  COACH = { id: `coach-877-${++n}` }
  signInAs(COACH)
  const at = localParts(new Date(start).toISOString())
  const training = { id: 'soon', coach_user_id: COACH.id, squad: 'U16', title: 'Pressing triggers', event_type: 'training', published: true,
    status: 'scheduled', starts_at: new Date(start).toISOString(), ends_at: new Date(start + 90 * MINUTE).toISOString(),
    event_date: at.date, start_time: `${at.time}:00`, venue: 'Pitch 2', family_note: null }
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Carlo Ancelotti', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16' }]),
    table('squad_players', Array.from({ length: 16 }, (_, i) => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `P ${i}`, age_group: 'U16', status: 'active' }))),
    table('squad_player_profiles', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('training_notes', []), table('coach_drills', []), table('coach_drill_bookmarks', []), table('club_drills', []),
    rpc('feature_on', () => true),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, () => HttpResponse.json([training])),
    table('training_plans', []), table('training_plan_practices', []), table('training_plan_drafts', []),
    http.post(`${SUPABASE_URL}/rest/v1/training_plan_drafts`, () => new HttpResponse(null, { status: 201 })),
  )
})
afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-877: a part\'s length in a Select, its name in Inline edit, no "Everyone plays"', { timeout: 30_000 }, () => {
  it('How long offers 10 to 60 minutes in steps of 5, and the pick shows', async () => {
    renderApp('/coach/training/soon/plan')
    const warmup = await screen.findByRole('region', { name: 'Dry warm-up' })
    expect(within(warmup).getByRole('combobox', { name: 'How long?' })).toHaveTextContent('10 min')
    expect(await listOptions('How long?')).toEqual(['10 min', '15 min', '20 min', '25 min', '30 min', '35 min', '40 min', '45 min', '50 min', '55 min', '60 min'])
    await pickOption('How long?', '45 min')
    await waitFor(() => expect(within(warmup).getByRole('combobox', { name: 'How long?' })).toHaveTextContent('45 min'))
  })

  it('renames a part in place: Enter saves, Escape cancels, an empty name is refused', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/soon/plan')
    const warmup = await screen.findByRole('region', { name: 'Dry warm-up' })
    // The name is the part's heading, and a button that starts editing it.
    expect(within(warmup).getByRole('heading', { level: 2 })).toHaveTextContent('Dry warm-up')
    await user.click(within(warmup).getByRole('button', { name: 'Rename: Dry warm-up' }))
    const field = within(warmup).getByRole('textbox', { name: 'Rename' })
    await user.clear(field)
    await user.type(field, 'Activation{Enter}')
    const renamed = await screen.findByRole('region', { name: 'Activation' })
    expect(within(renamed).getByRole('heading', { level: 2 })).toHaveTextContent('Activation')

    // Escape leaves the name as it was.
    await user.click(within(renamed).getByRole('button', { name: 'Rename: Activation' }))
    await user.type(within(renamed).getByRole('textbox', { name: 'Rename' }), ' and mobility{Escape}')
    await waitFor(() => expect(within(renamed).queryByRole('textbox', { name: 'Rename' })).toBeNull())
    expect(screen.getByRole('region', { name: 'Activation' })).toBeInTheDocument()

    // An empty name is refused and says why.
    await user.click(within(renamed).getByRole('button', { name: 'Rename: Activation' }))
    await user.clear(within(renamed).getByRole('textbox', { name: 'Rename' }))
    await user.keyboard('{Enter}')
    expect(await within(renamed).findByText('Give the part a name.')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('region', { name: 'Activation' })).toBeInTheDocument()
  })

  it('the Game part has no "Everyone plays" line; the other parts keep theirs', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/soon/plan')
    const warmup = await screen.findByRole('region', { name: 'Dry warm-up' })
    expect(within(warmup).getByText('Part 1 of 5 · No ball')).toBeInTheDocument()
    for (const to of ['Passing & movement', 'Rondo', 'Functional drills', 'Game'])
      await user.click(screen.getByRole('button', { name: new RegExp(`^Next: ${to}`) }))
    const game = await screen.findByRole('region', { name: 'Game' })
    expect(within(game).getByText('Part 5 of 5')).toBeInTheDocument()
    expect(screen.queryByText(/Everyone plays/)).toBeNull()
  })
})
