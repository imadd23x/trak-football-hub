/**
 * TRAK-1098 (Tarek, 31 Dec): Full report on every chapter of the story, as the reference mockup has it. Phones: an icon
 * beside the story's ×, so the header keeps its height; tablets and laptops: beside the period menu. The last chapter
 * already leads with Full report, so it has that one only. Opened from any chapter, Back comes back to it (TRAK-1085).
 * Footballers' names, synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL } from '../../../../tests/msw/supabase'
import type { PlayerReport, ReportAssessment } from '@/lib/player-report'

const rated = (day: string, all: number): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: all, tactical: all, attitude: all, technical: all, physical: all, coachability: all })
const report = (from: string, day: string, before: string | null, matches = true): PlayerReport => ({
  squad_player_id: 'sq-1085', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-09-01', period_from: from,
  report_day: day, last_report_day: before, before_season: null,
  assessments: [...(before ? [rated(before, 5)] : []), rated(day, 8)],
  matches: matches ? [{ event_id: `m-${day}`, day, opponent: 'Palm City', home_away: 'away', our_score: 2, their_score: 1, job: 'Find the pocket', played: true, did_job: 'yes', against_expectation: 'met' }] : [],
  objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' }],
  trainings: { attended: 11, total: 12 },
})
const sent = (id: string, at: string, r: PlayerReport, note = 'You ran the middle this month.') => ({ evaluation_id: id, sent_at: at, note, report: r })
const REPORTS = [
  sent('ev-dec', '2026-12-16T09:00:00Z', report('2026-11-05', '2026-12-16', '2026-11-04')),
  // A shorter report: no matches, no note.
  sent('ev-nov', '2026-11-04T09:00:00Z', report('2026-10-08', '2026-11-04', '2026-10-07', false), ''),
  sent('ev-oct', '2026-10-07T09:00:00Z', report('2026-09-01', '2026-10-07', null)),
]

let kind: 'laptop' | 'phone' = 'laptop'
type Listener = (event: { matches: boolean; media: string }) => void
const listeners = new Map<Listener, string>()
const matchMediaOff = window.matchMedia
const matches = (query: string) => kind === 'laptop' && /min-width: (1024|768)px/.test(query) && !/max-width/.test(query)
function turn(to: typeof kind) { kind = to; act(() => listeners.forEach((query, change) => change({ matches: matches(query), media: query }))) }

let opens: { type: string; metadata: Record<string, unknown> }[] = []
let n = 0
beforeEach(() => {
  kind = 'laptop'
  window.matchMedia = ((query: string) => ({
    get matches() { return matches(query) }, media: query, onchange: null, dispatchEvent: () => true,
    addEventListener: (_: string, l: Listener) => listeners.set(l, query), removeEventListener: (_: string, l: Listener) => listeners.delete(l),
    addListener: (l: Listener) => listeners.set(l, query), removeListener: (l: Listener) => listeners.delete(l),
  })) as unknown as typeof window.matchMedia
  opens = []
  const me = { id: `player-1098-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1085', coach_user_id: 'coach-1085', age_group: 'U16', status: 'active', shirt_number: 8 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1085', squad_player_id: 'sq-1085' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1085', full_name: 'Luis Enrique' }]), table('player_reflections', []),
    table('report_for_player', REPORTS),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_season_summary', () => []),
    // October waits for the self-reflection.
    rpc('my_locked_reports', () => ['ev-oct']),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, async ({ request }) => {
      const event = await request.json() as { event_type: string; metadata: Record<string, unknown> }
      if (['feedback_opened', 'assessment_viewed'].includes(event.event_type)) opens.push({ type: event.event_type, metadata: event.metadata })
      return new HttpResponse(null, { status: 201 })
    }),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); listeners.clear(); window.matchMedia = matchMediaOff })

const LIST = '/player/development/reports'
const here = () => `${window.location.pathname}${window.location.search}`
const at = () => screen.getByTestId('story-body').getAttribute('data-chapter')
const rail = () => screen.findByRole('navigation', { name: 'Chapters' }, { timeout: 8000 })
const full = (month: string) => screen.findByRole('article', { name: `${month} report` }, { timeout: 8000 })
const back = () => screen.findByRole('link', { name: 'Reports' }, { timeout: 8000 })

const fullButtons = () => screen.getAllByRole('button', { name: /Full report/ })
const CHAPTERS = ['overview', 'progress', 'matchdays', 'training', 'coach', 'next']

describe('TRAK-1098: Full report on every chapter', () => {
  it('a phone: one Full report on each chapter, beside ×; from Matchdays, Back comes back to Matchdays', async () => {
    kind = 'phone'
    const user = userEvent.setup()
    renderApp(`${LIST}/ev-dec`)
    await screen.findByTestId('story-body', {}, { timeout: 8000 })
    await waitFor(() => expect(at()).toBe('overview'))
    for (const [i, chapter] of CHAPTERS.entries()) {
      if (i) await user.keyboard('{ArrowRight}')
      expect(at()).toBe(chapter)
      expect(fullButtons()).toHaveLength(1)
      if (chapter !== 'next') expect(fullButtons()[0]!.parentElement).toContainElement(screen.getByRole('button', { name: 'Close' }))
    }
    for (let i = 0; i < 3; i++) await user.keyboard('{ArrowLeft}')
    expect(at()).toBe('matchdays')
    await user.click(fullButtons()[0]!)
    await full('December')
    expect(here()).toBe(`${LIST}/ev-dec/full?chapter=matchdays`)
    act(() => window.history.back())
    await waitFor(() => expect(at()).toBe('matchdays'))
  }, 30_000)

  it('a laptop: beside the period menu on Progress, and Back comes back to Progress', async () => {
    const user = userEvent.setup()
    renderApp(`${LIST}/ev-dec`)
    await user.click(within(await rail()).getByRole('button', { name: 'Progress' }))
    expect(at()).toBe('progress')
    const [button] = fullButtons()
    expect(fullButtons()).toHaveLength(1)
    expect(button!.parentElement).toContainElement(screen.getByRole('button', { name: /December/ }))
    await user.click(button!)
    await full('December')
    expect(here()).toBe(`${LIST}/ev-dec/full?chapter=progress`)
    await user.click(await back())
    await rail()
    expect(at()).toBe('progress')
    await user.click(within(await rail()).getByRole('button', { name: 'Up next' }))
    expect(fullButtons()).toHaveLength(1)
  }, 30_000)
})
