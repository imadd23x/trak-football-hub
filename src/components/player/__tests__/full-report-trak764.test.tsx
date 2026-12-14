/**
 * TRAK-764 (Imad, 5 Dec): with player_frame and player_look on, a report's Full report: the coach's report as sent, the
 * player's copy, one column. Its name and period; the four numbers (Overall with the last report's band, Match jobs
 * done, Objectives on track, Trainings attended) with no helper lines; From your coach; Then and now as band bars with
 * an arrow on each area that moved; Season so far; Match by match; Objectives. Back goes to Reports. The story's last
 * step opens it; so does the old /player/report/<id>. With the look off, the old address opens the report over Reports.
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
let look = true
beforeEach(() => {
  look = true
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
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(look ? ['player_look'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const page = () => screen.findByRole('article', { name: 'November report' }, { timeout: 8000 })

describe('TRAK-764: the Full report', () => {
  it('its parts in order: the four numbers, From your coach, Then and now, Season so far, Match by match, Objectives', async () => {
    renderApp('/player/development/reports/ev-nov/full')
    const full = await page()
    expect(within(full).getByText('Report period 31 Oct to 30 Nov')).toBeInTheDocument()
    const numbers = within(full).getAllByRole('term').map(dt => [dt.textContent, dt.nextElementSibling?.textContent])
    expect(numbers).toEqual([
      ['Overall', 'SteadyLast report: Steady'],
      ['Match jobs done', '1of 2'],
      ['Objectives on track', '1of 1'],
      ['Trainings attended', '24of 26'],
    ])
    // No helper lines under the numbers.
    expect(within(full).queryByText(/Of the matches played|On track or met|This period/)).toBeNull()
    const parts = within(full).getAllByRole('heading', { level: 2 }).map(h => h.textContent)
    expect(parts).toEqual(['From your coach', 'Then and now', 'Season so far', 'Match by match', 'Objectives'])
    expect(within(full).getByText('Now, against the report of Fri 30 Oct')).toBeInTheDocument()
    expect(within(full).getByRole('img', { name: 'Work Rate: Good, up' })).toBeInTheDocument()
    expect(within(full).getByRole('list', { name: 'This season' }).children).toHaveLength(2)
    const matches = within(full).getAllByRole('listitem').filter(li => /Lakeside|Marina|Palm/.test(li.textContent ?? ''))
    expect(matches.map(li => li.textContent)).toEqual([
      expect.stringContaining('You did your job'),
      expect.stringContaining('You did part of your job'),
      expect.stringContaining("You didn't play"),
    ])
    expect(matches[0]).toHaveTextContent('Job: Stay wide and take on your full-back.')
    expect(within(full).getByRole('img', { name: /^Scan before you receive: On track/ })).toBeInTheDocument()
    await waitFor(() => expect(wasOpened(me.id, me.id, 'report', 'ev-nov', '2026-11-30T09:00:00Z')).toBe(true))
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/player/development/reports')
  }, 20_000)

  it("the story's last step opens it", async () => {
    renderApp('/player/development/reports/ev-nov')
    await screen.findByRole('list', { name: 'Step 1 of 4' }, { timeout: 8000 })
    for (let i = 0; i < 3; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.click(await screen.findByRole('button', { name: 'Full report' }))
    expect(await page()).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  }, 20_000)

  it('the old address opens the Full report', async () => {
    renderApp('/player/report/ev-nov')
    expect(await page()).toBeInTheDocument()
  }, 20_000)

  it('look off: the old address opens the report over Reports, and /full goes there too', async () => {
    look = false
    renderApp('/player/development/reports/ev-nov/full')
    expect(await screen.findByRole('dialog', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'November report' })).toBeNull()
    expect(screen.queryByRole('list', { name: /^Step / })).toBeNull()
  }, 20_000)
})
