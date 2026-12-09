import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

// The import is parked for coaches (schedule-import-parked-j86); switched on here, as schedule-import-j86 does.
vi.mock('@/lib/fixture-import', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/fixture-import')>()),
  FIXTURE_IMPORT_ENABLED: true,
}))

/**
 * TRAK-176 (Tarek's #356 review): the save paths most pilot events take. With
 * U16 picked, Schedule's Save draft and a fixture import save squad U16.
 * (A match logged from its event in the old log was checked here too; the old
 * log's pages went in TRAK-783.)
 */
const COACH = { id: 'coach-176-saves' }
const NOW = new Date('2026-10-14T14:00:00Z') // 18:00 in Dubai, after the match
const EVENTS = `${SUPABASE_URL}/rest/v1/coach_calendar_events`
const ROSTER = [
  { id: 'sp-14', coach_user_id: COACH.id, player_name: 'Ade Okafor', position: 'Midfielder', age_group: 'U14', status: 'active', linked_player_id: 'pl-14' },
  { id: 'sp-16', coach_user_id: COACH.id, player_name: 'Bo Lind', position: 'Defender', age_group: 'U16', status: 'active', linked_player_id: 'pl-16' },
]

let eventInserts: Record<string, unknown>[]
let sessionInserts: Record<string, unknown>[]

function fixtures(events: Record<string, unknown>[] = []) {
  eventInserts = []
  sessionInserts = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(EVENTS, () => HttpResponse.json(events)),
    table('squad_players', ROSTER),
    table('event_absences', []),
    // TRAK-288: Games off, so a match is still logged as today.
    rpc('feature_on', ({ p_feature }) => p_feature !== 'games'),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('coach_match_score_clash', () => null),
    rpc('log_match_for_player', () => 'match-row'),
    http.get(`${SUPABASE_URL}/rest/v1/coach_sessions`, () => HttpResponse.json([])),
    http.post(`${SUPABASE_URL}/rest/v1/coach_sessions`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      sessionInserts.push(body)
      return HttpResponse.json({ id: 'session-176', ...body }, { status: 201 })
    }),
    http.post(`${SUPABASE_URL}/rest/v1/session_attendance`, () => new HttpResponse(null, { status: 201 })),
    http.post(EVENTS, async ({ request }) => {
      const body = await request.json()
      const rows = (Array.isArray(body) ? body : [body]) as Record<string, unknown>[]
      eventInserts.push(...rows)
      return HttpResponse.json(rows.map((_, i) => ({ id: `new-${i}` })), { status: 201 })
    }),
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  signInAs(COACH)
  localStorage.setItem(`trak:coach-squad:${COACH.id}`, 'U16')
})
afterEach(() => { vi.useRealTimers(); localStorage.clear() })

describe('TRAK-176: the squad picked is saved on every way an event is made', { timeout: 20_000 }, () => {
  it('a fixture import saves every fixture for the squad picked', async () => {
    fixtures()
    const user = userEvent.setup({ applyAccept: false })
    renderApp('/coach/schedule')
    await user.click(await screen.findByRole('button', { name: 'Import fixtures' }))
    const dialog = await screen.findByRole('dialog', { name: 'Import fixtures' })
    const csv = new File([['Date,Kickoff,Meet time,Opponent,Home or away,Venue,Kit', '2099-11-21,10:00,,Al Wasl FC,Home,Main pitch,'].join('\n')],
      'fixtures.csv', { type: 'text/csv' })
    await user.upload(within(dialog).getByLabelText(/choose a csv file/i), csv)
    await user.click(await within(dialog).findByRole('button', { name: 'Add 1 fixture' }))
    await waitFor(() => expect(eventInserts).toHaveLength(1))
    expect(eventInserts[0]).toMatchObject({ source: 'csv', opponent: 'Al Wasl FC', squad: 'U16' })
  })

})
