/**
 * TRAK-1110 (Report look 3/11, index TRAK-1107): the report mockup's reader. On a laptop the report is its own page,
 * not a pop-up: the masthead (Trak, the report menu, focus mode, Full report, the shirt badge, ×), the chapter on its
 * colour with Back and Next inside it, and the chapter strip (read chapters filled, this one current). On a phone the
 * masthead (Trak, the report menu, Full report, ×), the progress bar, the chapter with its buttons inside, and the
 * contents button that opens the chapter list. The Next words follow the mockup; a screen reader hears "Chapter 2 of
 * 6, Progress". My reports lists every report with its period and ticks this one; a locked one stays behind its gate.
 * Escape leaves focus mode and the Full report; × leaves for Reports. Footballers' names, synthetic records.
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
const report = (from: string, day: string, before: string | null): PlayerReport => ({
  squad_player_id: 'sq-1110', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-09-01', period_from: from,
  report_day: day, last_report_day: before, before_season: null,
  assessments: [...(before ? [rated(before, 5)] : []), rated(day, 8)],
  matches: [{ event_id: `m-${day}`, day, opponent: 'Palm City', home_away: 'away', our_score: 0, their_score: 1, job: 'Hold the left', played: true, did_job: 'yes', against_expectation: 'met' }],
  objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' }],
  trainings: { attended: 11, total: 12 },
})
const sent = (id: string, at: string, r: PlayerReport) => ({ evaluation_id: id, sent_at: at, note: 'You made the right wing yours.', report: r })
const REPORTS = [
  sent('ev-dec16', '2026-12-16T09:00:00Z', report('2026-12-03', '2026-12-16', '2026-12-02')),
  sent('ev-dec2', '2026-12-02T09:00:00Z', report('2026-11-05', '2026-12-02', '2026-11-04')),
  sent('ev-nov', '2026-11-04T09:00:00Z', report('2026-10-08', '2026-11-04', '2026-10-07')),
  sent('ev-oct', '2026-10-07T09:00:00Z', report('2026-09-01', '2026-10-07', null)),
]

// The screen: a laptop or a phone, turned between them by `turn`.
let kind: 'laptop' | 'phone' = 'laptop'
type Listener = (event: { matches: boolean; media: string }) => void
const listeners = new Map<Listener, string>()
const matchMediaOff = window.matchMedia
const matches = (query: string) => kind === 'laptop' && /min-width: (1024|768)px/.test(query) && !/max-width/.test(query)
function turn(to: typeof kind) { kind = to; act(() => listeners.forEach((query, change) => change({ matches: matches(query), media: query }))) }

let opens: string[] = []
let n = 0
beforeEach(() => {
  kind = 'laptop'
  window.matchMedia = ((query: string) => ({
    get matches() { return matches(query) }, media: query, onchange: null, dispatchEvent: () => true,
    addEventListener: (_: string, l: Listener) => listeners.set(l, query), removeEventListener: (_: string, l: Listener) => listeners.delete(l),
    addListener: (l: Listener) => listeners.set(l, query), removeListener: (l: Listener) => listeners.delete(l),
  })) as unknown as typeof window.matchMedia
  opens = []
  const me = { id: `player-1110-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1110', coach_user_id: 'coach-1110', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1110', squad_player_id: 'sq-1110' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1110', full_name: 'Xabi Alonso' }]), table('player_reflections', []),
    table('report_for_player', REPORTS),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
    // October waits for the self-reflection.
    rpc('my_locked_reports', () => ['ev-oct']),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, async ({ request }) => {
      const event = await request.json() as { event_type: string; metadata: { evaluation_id: string } }
      if (event.event_type === 'feedback_opened') opens.push(event.metadata.evaluation_id)
      return new HttpResponse(null, { status: 201 })
    }),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); listeners.clear(); window.matchMedia = matchMediaOff })

const reader = () => screen.findByRole('dialog', { name: 'December report' }, { timeout: 8000 })
const at = () => screen.getByTestId('story-body').getAttribute('data-chapter')
const slide = () => screen.getByTestId('story-body').querySelector<HTMLElement>('[data-canvas]')!
// The reader's announcement; a chapter may have its own statuses too.
const announced = () => screen.getAllByRole('status').map(s => s.textContent)
const here = () => `${window.location.pathname}${window.location.search}`
const WORDS = ['Start my story', 'Matchdays', 'Training', 'Coach’s note', 'Up next']

describe('TRAK-1110: the reader on a laptop', () => {
  it('its own page: the masthead, the chapter on its colour with its buttons, the strip; the Next words; the announcement', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-dec16')
    const page = await reader()
    expect(page).toHaveAttribute('data-story-screen')
    await waitFor(() => expect(slide()).toBeInTheDocument())
    const head = page.querySelector('header')!
    expect(within(head).getByRole('img', { name: 'Trak' })).toBeInTheDocument()
    expect(within(head).getByRole('button', { name: /December report/ })).toBeInTheDocument()
    for (const name of ['Focus mode', 'Full report', 'My card', 'Close']) expect(within(head).getByRole('button', { name })).toBeInTheDocument()
    const strip = screen.getByRole('navigation', { name: 'Chapters' })
    expect(within(strip).getAllByRole('button')).toHaveLength(6)
    for (const [i, word] of WORDS.entries()) {
      await waitFor(() => expect(slide()).toBeInTheDocument())
      expect(slide().dataset.canvas).toBe(at())
      const next = within(slide()).getByRole('button', { name: word })
      if (i > 0) expect(within(slide()).getByRole('button', { name: 'Back' })).toBeInTheDocument()
      await user.click(next)
    }
    // Up next: See my card and Replay story inside the chapter, Full report still in the masthead.
    expect(at()).toBe('next')
    expect(announced()).toContain('Chapter 6 of 6, Up next')
    expect(within(slide()).getByRole('button', { name: /See my card/ })).toBeInTheDocument()
    expect(within(head).getByRole('button', { name: 'Full report' })).toBeInTheDocument()
    expect(within(strip).getByRole('button', { name: /Up next/ })).toHaveAttribute('aria-current', 'step')
    expect(within(strip).getByRole('button', { name: /Overview/ })).toHaveAttribute('data-read')
    await user.click(within(slide()).getByRole('button', { name: 'Replay story' }))
    expect(at()).toBe('overview')
    // The arrow keys turn it, and the strip jumps.
    await user.keyboard('{ArrowRight}')
    expect(at()).toBe('progress')
    expect(announced()).toContain('Chapter 2 of 6, Progress')
    await user.click(within(strip).getByRole('button', { name: /Training/ }))
    expect(at()).toBe('training')
  })

  it('focus mode drops the strip; Escape leaves focus mode, not the report; × leaves for Reports', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-dec16')
    await reader()
    await user.click(screen.getByRole('button', { name: 'Focus mode' }))
    expect(screen.queryByRole('navigation', { name: 'Chapters' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Exit focus mode' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(await screen.findByRole('navigation', { name: 'Chapters' })).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'December report' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'December report' })).toBeNull())
    expect(window.location.pathname).toBe('/player/development/reports')
  })

  it('My reports: every report with its period, this one ticked; another opens at its own address; a locked one shows its gate', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-dec16')
    await reader()
    await user.click(screen.getByRole('button', { name: /December report/ }))
    const mine = await screen.findByRole('dialog', { name: 'My reports' })
    const rows = within(mine).getAllByRole('button').filter(b => b.closest('li'))
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveAttribute('aria-current', 'true')
    expect(rows[0]).toHaveTextContent('3 Dec')
    expect(rows.filter(r => r.hasAttribute('aria-current'))).toHaveLength(1)
    await user.click(rows[2]!)
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports/ev-nov'))
    expect(await screen.findByRole('dialog', { name: 'November report' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /November report/ }))
    await user.click(within(await screen.findByRole('dialog', { name: 'My reports' })).getByRole('button', { name: /October report/ }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports/ev-oct'))
    expect(screen.queryByTestId('story-body')).toBeNull()
  })

  it('Escape leaves the Full report for the chapter it was opened from', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-dec16?chapter=matchdays')
    await reader()
    await waitFor(() => expect(at()).toBe('matchdays'))
    await user.click(screen.getByRole('button', { name: 'Full report' }))
    await screen.findByRole('heading', { name: 'December report', level: 1 }, { timeout: 8000 })
    await user.keyboard('{Escape}')
    await waitFor(() => expect(here()).toBe('/player/development/reports/ev-dec16?chapter=matchdays'))
    await waitFor(() => expect(at()).toBe('matchdays'))
  })
})

describe('TRAK-1110: the reader on a phone', () => {
  it('the masthead, the progress bar, the buttons inside the chapter and the contents button', async () => {
    const user = userEvent.setup()
    kind = 'phone'
    renderApp('/player/development/reports/ev-dec16')
    const page = await reader()
    const head = page.querySelector('header')!
    expect(within(head).getByRole('img', { name: 'Trak' })).toBeInTheDocument()
    for (const name of ['Full report', 'Close']) expect(within(head).getByRole('button', { name })).toBeInTheDocument()
    expect(within(head).queryByRole('button', { name: 'Focus mode' })).toBeNull()
    expect(within(head).queryByRole('button', { name: 'My card' })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Chapters' })).toBeNull()
    await waitFor(() => expect(screen.getByRole('list', { name: 'Step 1 of 6' })).toBeInTheDocument())
    await user.click(within(slide()).getByRole('button', { name: /Start my story/ }))
    expect(at()).toBe('progress')
    expect(announced()).toContain('Chapter 2 of 6, Progress')
    const contents = screen.getByRole('button', { name: 'Progress · 2 of 6' })
    expect(contents).toHaveTextContent('02 / 06')
    await user.click(contents)
    const list = await screen.findByRole('dialog', { name: 'Chapters' })
    expect(within(list).getByRole('button', { name: /Progress/ })).toHaveAttribute('aria-current', 'step')
    await user.click(within(list).getByRole('button', { name: /Coach’s note/ }))
    await waitFor(() => expect(at()).toBe('coach'))
    expect(within(slide()).getByRole('button', { name: 'Up next' })).toBeInTheDocument()
  })
})
