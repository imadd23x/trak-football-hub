/**
 * TRAK-939 (J4, found in the TRAK-899 live run, step 6.5): Past trainings listed a training the coach saved as a draft
 * and never published ("Finished"). A draft is the coach's alone, so Past trainings leaves it out, as it leaves out a
 * cancelled one; a published training shows there once it has ended, not while it is still on. Coaches are footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
let COACH = { id: 'coach-939' }
function training(id: string, title: string, start: number, over: Record<string, unknown> = {}) {
  const at = new Date(start)
  return {
    id, coach_user_id: COACH.id, squad: 'U16', title, event_type: 'training', published: true, status: 'scheduled',
    starts_at: at.toISOString(), ends_at: new Date(start + 90 * MINUTE).toISOString(),
    event_date: at.toISOString().slice(0, 10), start_time: `${at.toISOString().slice(11, 16)}:00`, venue: 'Pitch 2', family_note: null, ...over,
  }
}

let n = 0
beforeEach(() => {
  COACH = { id: `coach-939-${++n}` }
  signInAs(COACH)
  const now = Date.now()
  const events = [
    training('ev-published', 'Rondos and pressing', now - 26 * HOUR),
    training('ev-draft', 'Live run training draft', now - 3 * HOUR, { published: false }),
    training('ev-cancelled', 'Finishing (called off)', now - 5 * HOUR, { status: 'cancelled' }),
    training('ev-on', 'Still on', now - 30 * MINUTE),
  ]
  // Applies the filters the read sends, as PostgREST would: published=eq.true and status=neq.cancelled.
  const kept = (url: URL) => events.filter(e => {
    const published = url.searchParams.get('published')
    const status = url.searchParams.get('status')
    return (published !== 'eq.true' || e.published === true) && (status !== 'neq.cancelled' || e.status !== 'cancelled')
  })
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => HttpResponse.json(kept(new URL(request.url)))),
    table('training_plans', []), table('training_plan_practices', []), table('training_notes', []), table('coach_sessions', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Jürgen Klopp', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', [{ id: 'sp-1', coach_user_id: COACH.id, player_name: 'Mohamed Salah', age_group: 'U16', status: 'active' }]),
    table('session_attendance', []), table('event_absences', []), table('coach_drills', []), table('training_plan_drafts', []),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', () => true),
  )
})
afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-939: Past trainings', () => {
  it('lists the published training that has ended, and leaves out a draft, a cancelled one and one still on', async () => {
    renderApp('/coach/training/past')
    const list = await screen.findByRole('list', { name: 'Past trainings' }, { timeout: 8000 })
    const rows = within(list).getAllByRole('listitem').map(li => li.textContent ?? '')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('Rondos and pressing')
    expect(list.textContent).not.toContain('Live run training draft')
  }, 20_000)
})
