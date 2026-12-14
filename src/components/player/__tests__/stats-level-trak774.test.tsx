/**
 * TRAK-774 (Stats and Development 1/6, index TRAK-773): with player_frame and player_look on, Stats is "how am I doing
 * right now?": Your level first (the latest report's band in kit lettering, the change from the report before), then
 * Season so far, Your jobs and Trainings attended, then This season (a column per report, the next one dashed).
 * Objectives on track is gone. No report yet: no Your level and no This season. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { format, parseISO } from 'date-fns'
import type { FamilyReport, PlayerReport, ReportAssessment } from '@/lib/player-report'
import { nextEvaluation, type MySeason } from '@/lib/my-season'

/** The six areas all at one score: 5 is Steady, 7 Good. */
const rated = (day: string, score: number): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: ReportAssessment[]): PlayerReport => ({
  squad_player_id: 'sq-774', player_name: 'Florian Wirtz', squad: 'U16', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments,
})
const sent = (id: string, day: string, last: string | null, assessments: ReportAssessment[]): FamilyReport =>
  ({ evaluation_id: id, sent_at: `${day}T18:00:00Z`, note: '', report: report(day, last, assessments) }) as FamilyReport
const OCT = rated('2026-10-25', 5)
/** Newest first, as useFamilyReports gives them. */
const REPORTS = [
  sent('ev-nov', '2026-11-29', '2026-10-25', [OCT, rated('2026-11-29', 7)]),
  sent('ev-oct', '2026-10-25', null, [OCT]),
]
const PLAN = {
  squad_player_id: 'sq-774', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Midfielder', also_plays: [], roles: [],
  season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
  objectives: [{ id: 'Press first', slot: 1, title: 'Press first', status: 'open', current: 'on_track', supports: null, history: [] }],
}
const MATCH = { event_id: 'ev-ger', event_date: '2026-11-29', starts_at: '2026-11-29T15:00:00Z', opponent: 'Germany', home_away: 'home',
  title: 'Match', published_at: '2026-11-29T18:00:00Z', goals: 1, assists: 0, job: null, did_job: null, against_expectation: null,
  note: null, coach_name: null, started: true, played: true, our_score: 2, their_score: 1 }

let n = 0
function backend(reports: FamilyReport[]) {
  const me = { id: `player-774-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Florian Wirtz' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-774', coach_user_id: 'coach-774', age_group: 'U16', status: 'active', shirt_number: 10 }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('report_for_player', reports as unknown as Record<string, unknown>[]),
    rpcRows('matches_for_player', [MATCH]), rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 5, total: 6 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'player_look'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('season_plan_for_player', () => [PLAN]),
  )
}

afterEach(() => { cleanup(); localStorage.clear() })

const before = (a: Element, b: Element) => expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

describe('TRAK-774: Stats with the look on', () => {
  it('Your level first, This season last, and no Objectives on track', async () => {
    backend(REPORTS)
    renderApp('/player/stats')
    const level = await screen.findByRole('region', { name: 'Your level' }, { timeout: 8000 })
    expect(within(level).getByText('Good')).toHaveClass('font-kit')
    expect(level).toHaveTextContent('Up from Steady in October')

    const season = await screen.findByRole('region', { name: 'Season so far' })
    const jobs = screen.getByRole('region', { name: 'Your jobs' })
    const thisSeason = await screen.findByRole('region', { name: 'This season' })
    const columns = within(thisSeason).getByRole('list', { name: 'This season' })
    // The next report as the page works it out from today: none while one is due.
    const next = nextEvaluation(PLAN as unknown as MySeason)
    expect(within(columns).getAllByRole('listitem').map(c => c.getAttribute('aria-label')))
      .toEqual(['Oct: Steady', 'Nov: Good', ...(next ? [`Next: ${format(parseISO(next), 'LLL')}`] : [])])

    before(level, season)
    before(season, jobs)
    before(screen.getByText('Trainings attended'), thisSeason)
    expect(screen.getByText('Trainings attended').parentElement).toHaveTextContent('5of 6')
    expect(screen.queryByText('Objectives on track')).toBeNull()
  }, 20_000)

  it('no report yet: no Your level and no This season', async () => {
    backend([])
    renderApp('/player/stats')
    await screen.findByRole('region', { name: 'Your jobs' }, { timeout: 8000 })
    await screen.findByText('Trainings attended')
    expect(screen.queryByRole('region', { name: 'Your level' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'This season' })).toBeNull()
  }, 20_000)
})
