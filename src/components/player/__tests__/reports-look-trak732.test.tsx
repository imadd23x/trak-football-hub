/**
 * TRAK-732 (Player look 9/15, index TRAK-723): with player_frame on, Reports opens on the player's level
 * now: the latest report's band in kit lettering, the change from the report before (up, the same, down), the band in
 * five steps. This season: a column per report, oldest on the left, its height the band's step and its colour the
 * band's, its word and month; the next report as a dashed outline; the band key as one line. Reports newest first with
 * name, date, New and Updated. No report yet: Reports' empty line only. Footballers.
 * TRAK-775: the level and the columns moved to Stats (TRAK-774); their helpers are still tested here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { markOpened } from '@/lib/games/news'
import { levelOf, seasonColumns, type FamilyReport, type PlayerReport, type ReportAssessment } from '@/lib/player-report'

/** The six areas all at one score: 5 is Steady, 7 Good, 3 Developing. */
const rated = (day: string, score: number): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: ReportAssessment[]): PlayerReport => ({
  squad_player_id: 'sq-732', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments,
})
const sent = (id: string, day: string, last: string | null, assessments: ReportAssessment[]): FamilyReport =>
  ({ evaluation_id: id, sent_at: `${day}T18:00:00Z`, note: '', report: report(day, last, assessments) }) as FamilyReport
const SEP = rated('2026-09-27', 5), OCT = rated('2026-10-25', 5)
/** Newest first, as useFamilyReports gives them. */
const withNovember = (score: number) => [
  sent('ev-nov', '2026-11-29', '2026-10-25', [SEP, OCT, rated('2026-11-29', score)]),
  sent('ev-oct', '2026-10-25', '2026-09-27', [SEP, OCT]),
  sent('ev-sep', '2026-09-27', null, [SEP]),
]
const PLAN = {
  squad_player_id: 'sq-732', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Attacker', also_plays: [], roles: [],
  season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
}

let n = 0
beforeEach(() => {
  const reports = withNovember(7)
  const me = { id: `player-732-${++n}` }
  signInAs(me)
  // October was opened; November never: New. September was sent after it was opened: Updated.
  markOpened(me.id, me.id, 'report', 'ev-oct', Date.parse('2026-10-26T08:00:00Z'))
  markOpened(me.id, me.id, 'report', 'ev-sep', Date.parse('2026-09-26T08:00:00Z'))
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-732', coach_user_id: 'coach-732', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []),
    table('report_for_player', reports as unknown as Record<string, unknown>[]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => [PLAN]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

describe('TRAK-732: the level line and the columns', () => {
  it('up, the same and down from the report before; none at the first report', () => {
    expect(levelOf(withNovember(7))).toMatchObject({ band: { word: 'Good' }, way: 'up', line: 'Up from Steady in October' })
    expect(levelOf(withNovember(5))).toMatchObject({ band: { word: 'Steady' }, way: 'same', line: 'Same as in October' })
    expect(levelOf(withNovember(3))).toMatchObject({ band: { word: 'Developing' }, way: 'down', line: 'Down from Steady in October' })
    expect(levelOf(withNovember(7).slice(2))).toMatchObject({ band: { word: 'Steady' }, way: null, line: null })
    expect(levelOf([])).toBeNull()
  })

  it('one column for one report, four for four, oldest first, each at its band\'s step', () => {
    expect(seasonColumns(withNovember(7).slice(2)).map(c => [c.band.word, c.step, c.month])).toEqual([['Steady', 3, 'Sep']])
    const four = [sent('ev-dec', '2026-12-27', '2026-11-29', [SEP, OCT, rated('2026-11-29', 7), rated('2026-12-27', 10)]), ...withNovember(7)]
    expect(seasonColumns(four).map(c => [c.band.word, c.step, c.month]))
      .toEqual([['Steady', 3, 'Sep'], ['Steady', 3, 'Oct'], ['Good', 4, 'Nov'], ['Exceptional', 5, 'Dec']])
  })
})

describe('TRAK-732: Reports in the player look', () => {
  // TRAK-775: Your level and This season moved to Stats (TRAK-774); Reports is the list alone.
  it('Reports with New and Updated, and no level or columns', async () => {
    renderApp('/player/development/reports')
    const list = await screen.findByRole('list', { name: 'Reports' }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: 'Your level' })).toBeNull()
    expect(screen.queryByRole('list', { name: 'This season' })).toBeNull()
    const rows = within(list).getAllByRole('link')
    expect(rows.map(r => r.getAttribute('aria-label'))).toEqual(['November report', 'October report', 'September report'])
    expect(rows[0]).toHaveTextContent('Sun 29 Nov')
    expect(rows[0]).toHaveTextContent('New')
    expect(rows[1]).not.toHaveTextContent(/New|Updated/)
    expect(rows[2]).toHaveTextContent('Updated')
    expect(rows[0]).toHaveAttribute('href', '/player/development/reports/ev-nov')
  }, 20_000)

  it('no report yet: Reports\' empty line, no level, no columns', async () => {
    server.use(table('report_for_player', []))
    renderApp('/player/development/reports')
    expect(await screen.findByText('No report yet.', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your level' })).toBeNull()
    expect(screen.queryByRole('list', { name: 'This season' })).toBeNull()
  }, 20_000)
})
