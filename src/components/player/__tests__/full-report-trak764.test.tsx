/**
 * TRAK-764 (Imad, 5 Dec): with player_frame on, a report's Full report: the coach's report as sent, the player's copy.
 * Back goes to Reports. The story's last step opens it; so does the old /player/report/<id>. The look is always on
 * since TRAK-856.
 * TRAK-901 (Imad, 18 Dec): the same report as coaches and families see (ReportBody) under its name and period: the
 * tiles, Rating bands, then the cards. No Then and now, no Season so far.
 * Footballers' names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { wasOpened } from '@/lib/games/news'
import type { PlayerReport, ReportAssessment } from '@/lib/player-report'

const rated = (day: string, scores: Partial<ReportAssessment> & { all: number }): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: scores.all, tactical: scores.all, attitude: scores.all, technical: scores.all, physical: scores.all, coachability: scores.all, ...scores })
const OCT = rated('2026-10-30', { all: 5 })
const NOV = rated('2026-11-30', { all: 5, work_rate: 8 })
const report = (day: string, last: string | null, assessments: ReportAssessment[]): PlayerReport => ({
  squad_player_id: 'sq-764', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-31',
  report_day: day, last_report_day: last, before_season: null, assessments,
  matches: [
    { event_id: 'm1', day: '2026-11-28', opponent: 'Lakeside Athletic', home_away: 'home', our_score: 2, their_score: 1, job: 'Stay wide and take on your full-back.', played: true, did_job: 'yes', against_expectation: 'met' },
    { event_id: 'm2', day: '2026-11-22', opponent: 'Marina United', home_away: 'away', our_score: 1, their_score: 1, job: 'Track their overlapping full-back.', played: true, did_job: 'partly', against_expectation: 'met' },
    { event_id: 'm3', day: '2026-11-08', opponent: 'Palm City', home_away: 'away', our_score: 0, their_score: 1, job: '', played: false, did_job: null, against_expectation: null },
  ],
  objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' }],
  trainings: { attended: 24, total: 26 },
})
const REPORTS = [
  { evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: 'You have made the right wing yours this month.', report: report('2026-11-30', '2026-10-30', [OCT, NOV]) },
  { evaluation_id: 'ev-oct', sent_at: '2026-10-30T09:00:00Z', note: '', report: report('2026-10-30', null, [OCT]) },
]

let me = { id: '' }
let n = 0
beforeEach(() => {
  me = { id: `player-764-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-764', coach_user_id: 'coach-764', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-764', squad_player_id: 'sq-764' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-764', full_name: 'Xabi Alonso' }]),
    table('report_for_player', REPORTS),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const page = () => screen.findByRole('article', { name: 'November report' }, { timeout: 8000 })

describe('TRAK-764: the Full report', () => {
  it("the coach's report as sent, as coaches and families see it: tiles, Rating bands, then the cards", async () => {
    renderApp('/player/development/reports/ev-nov/full')
    const full = await page()
    expect(within(full).getByText('Report period 31 Oct to 30 Nov')).toBeInTheDocument()
    const heads = within(full).getAllByRole('heading', { level: 3 }).map(h => h.textContent)
    // Season so far is the Rating bands chart's own title, as on every copy; the old page's Season so far columns are gone.
    expect(heads).toEqual(['Overall', 'Trainings', 'Matches', 'Rating bands', 'Season so far', 'Objectives', 'Match by match', 'From your coach'])
    expect(within(full).queryByRole('list', { name: 'This season' })).toBeNull()
    expect(within(full).queryByText(/Then and now|Match jobs done/)).toBeNull()
    // The player's own copy: his match jobs and the coach's note.
    expect(within(full).getByText('Job: Stay wide and take on your full-back.')).toBeInTheDocument()
    expect(within(full).getByText('You have made the right wing yours this month.')).toBeInTheDocument()
    await waitFor(() => expect(wasOpened(me.id, me.id, 'report', 'ev-nov', '2026-11-30T09:00:00Z')).toBe(true))
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/player/development/reports')
  }, 20_000)

  it("the story's last step opens it", async () => {
    renderApp('/player/development/reports/ev-nov')
    // TRAK-1076: the story's last chapter is Up next; extra arrows stay on it.
    await screen.findByRole('list', { name: /^Step 1 of \d$/ }, { timeout: 8000 })
    for (let i = 0; i < 6; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.click(await screen.findByRole('button', { name: 'Full report' }))
    expect(await page()).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  }, 20_000)

  it('the old address opens the Full report', async () => {
    renderApp('/player/report/ev-nov')
    expect(await page()).toBeInTheDocument()
  }, 20_000)
})
