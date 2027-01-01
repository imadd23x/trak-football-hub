/**
 * TRAK-1077 (Player reports 4/12, index TRAK-1073): on a laptop and a tablet the report is the same story as on a
 * phone, told wide: a labelled chapter rail with this chapter marked, the chapter's name and next step beside what it
 * shows, Focus mode and a plain way out of it. Every width has the report period menu: every sent report, two in one
 * month told apart by their day, New and the lock kept, its own address in place of this one so Back still leaves for
 * the list; another report opens on Overview and counts as opened once. A turned screen keeps the chapter.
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
const report = (from: string, day: string, before: string | null): PlayerReport => ({
  squad_player_id: 'sq-1077', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-09-01', period_from: from,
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
  const me = { id: `player-1077-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1077', coach_user_id: 'coach-1077', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1077', squad_player_id: 'sq-1077' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1077', full_name: 'Xabi Alonso' }]), table('player_reflections', []),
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

const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
const at = () => screen.getByTestId('story-body').getAttribute('data-chapter')
const rail = () => screen.findByRole('navigation', { name: 'Chapters' }, { timeout: 8000 })

describe('TRAK-1077: the story on a laptop and a tablet', () => {
  it('a laptop: the chapter rail, labelled, this chapter marked; the next step beside the chapter', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-dec16')
    const chapters = await rail()
    expect(within(chapters).getByRole('list')).toHaveAccessibleName('Step 1 of 6')
    expect(within(chapters).getAllByRole('button').map(b => b.textContent))
      .toEqual(['01Overview', '02Progress', '03Matchdays', '04Training', '05Coach’s note', '06Up next'])
    expect(within(chapters).getByRole('button', { name: 'Overview' })).toHaveAttribute('aria-current', 'step')
    // Overview is the one card: its words and Start my story beside the jersey.
    const cover = (await screen.findByRole('heading', { name: 'Your game, Lamine.' })).closest('section')!
    await user.click(within(cover).getByRole('button', { name: /Start my story/ }))
    expect(at()).toBe('progress')
    expect(screen.getByRole('heading', { name: 'Work rate', level: 2 })).toHaveAttribute('id', 'story-lead')
    expect(within(chapters).getByRole('button', { name: 'Progress' })).toHaveAttribute('aria-current', 'step')
    expect(within(chapters).getByRole('list')).toHaveAccessibleName('Step 2 of 6')
    // Matchdays says its name once, beside the matches.
    await user.click(within(chapters).getByRole('button', { name: 'Matchdays' }))
    expect(screen.getAllByText('Matchdays', { selector: 'h2, h2 *' })).toHaveLength(1)
    await user.click(within(chapters).getByRole('button', { name: 'Coach’s note' }))
    expect(at()).toBe('coach')
    // The next step names the next chapter (the rail has a button of that name too).
    await user.click(screen.getAllByRole('button', { name: /^Up next/ }).find(b => !chapters.contains(b))!)
    expect(at()).toBe('next')
    expect(screen.getByRole('button', { name: /Full report/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /See my card/ })).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(at()).toBe('coach')
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(at()).toBe('training')
  })

  it('Focus mode fills the screen with the same chapter; Exit focus mode and Escape step back to the pop-up', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-dec16')
    await rail()
    await user.click(screen.getByRole('button', { name: /Start my story/ }))
    await user.click(screen.getByRole('button', { name: 'Focus mode' }))
    const exit = await screen.findByRole('button', { name: 'Exit focus mode' })
    expect(exit.closest('[data-story-screen]')).not.toBeNull()
    expect(at()).toBe('progress')
    await waitFor(() => expect(exit).toHaveFocus())
    await user.keyboard('{Escape}')
    const focus = await screen.findByRole('button', { name: 'Focus mode' })
    expect(focus.closest('[data-story-screen]')).toBeNull()
    expect(at()).toBe('progress')
    expect(window.location.pathname).toBe('/player/development/reports/ev-dec16')
    await user.click(focus)
    await user.click(await screen.findByRole('button', { name: 'Exit focus mode' }))
    expect(await screen.findByRole('button', { name: 'Focus mode' })).toBeInTheDocument()
    expect(at()).toBe('progress')
  })

  it('the report period: every report, two Decembers by their day, New and the lock kept; another opens on Overview and Back leaves for the list', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports')
    await user.click((await screen.findAllByRole('link', { name: 'December report' }, { timeout: 8000 }))[0]!)
    const chapters = await rail()
    await waitFor(() => expect(opens).toEqual(['ev-dec16']))
    await user.click(within(chapters).getByRole('button', { name: 'Matchdays' }))
    await user.click(screen.getByRole('button', { name: /^December report · Wed 16 Dec/ }))
    const items = await screen.findAllByRole('menuitem')
    expect(items.map(i => i.textContent)).toEqual([
      expect.stringMatching(/^December report · Wed 16 Dec/), expect.stringMatching(/^December report · Wed 2 Dec.*New/),
      expect.stringMatching(/^November report · Wed 4 Nov.*New/), expect.stringMatching(/^October report · Wed 7 Oct.*Self-reflection first/)])
    await user.click(items[1]!)
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports/ev-dec2'))
    await waitFor(() => expect(at()).toBe('overview'))
    expect(screen.getByRole('heading', { name: 'Your game, Lamine.' }).closest('section')).toHaveTextContent('Report period 5 Nov to 2 Dec')
    await waitFor(() => expect(opens).toEqual(['ev-dec16', 'ev-dec2']))
    // Focus mode isn't another opening.
    await user.click(screen.getByRole('button', { name: 'Focus mode' }))
    await user.click(await screen.findByRole('button', { name: 'Exit focus mode' }))
    // The locked one opens on its gate.
    await user.click(await screen.findByRole('button', { name: /^December report · Wed 2 Dec/ }))
    await user.click(await screen.findByRole('menuitem', { name: /October report/ }))
    expect(await within(await dialog()).findByText('Self-reflection first')).toBeInTheDocument()
    expect(opens).toEqual(['ev-dec16', 'ev-dec2'])
    // Each switch took this one's place: one Back is the list.
    act(() => window.history.back())
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }, 20_000)

  it('a phone: the period menu beside the chapter menu; turned into a laptop, the same chapter, focus on Focus mode', async () => {
    kind = 'phone'
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-dec16')
    const story = await dialog()
    await user.click(await within(story).findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
    await user.click(within(story).getByRole('button', { name: /^Matchdays/ }))
    expect(at()).toBe('matchdays')
    expect(within(story).getByRole('button', { name: /^December report · Wed 16 Dec/ })).toBeInTheDocument()
    turn('laptop')
    await rail()
    expect(at()).toBe('matchdays')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Focus mode' })).toHaveFocus())
    turn('phone')
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Chapters' })).toBeNull())
    expect(at()).toBe('matchdays')
    expect(opens).toEqual(['ev-dec16'])
  })
})
