/**
 * TRAK-700 (Player frame 7/14, index TRAK-690): with the player_frame switch on, Development opens on Reports, with
 * Reports | Objectives sub-tabs. The reports newest first, each with its month, date and overall band, New until it's
 * opened and Updated when the coach sent it again after; the overall band at each report on the five-band ladder, in
 * words; the band key. A report's pop-up has its own link: the overall band and its change from the report before
 * ("Up from Steady in October"), the six bands, the coach's message, the report's objectives with their answers, and a
 * link to Objectives. With the switch off, these routes open Home and /player/report/<id> is today's page.
 * Test people are footballers.
 * TRAK-856: the player look is always on, so the tests of these screens without it went; the look's own tests cover them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { markOpened } from '@/lib/games/news'
import type { PlayerReport, ReportAssessment, ReportObjective } from '@/lib/player-report'

/** The six areas all at one score: 5 is Steady, 7 Good, 3 Developing. */
const rated = (day: string, score: number): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: ReportAssessment[], objectives: ReportObjective[] = []): PlayerReport => ({
  squad_player_id: 'sq-700', player_name: 'Theodoros Zagorakis', squad: 'U18', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, matches: [], objectives, trainings: { attended: 0, total: 0 }, assessments,
})
const SEP = rated('2026-09-27', 5), OCT = rated('2026-10-25', 5)
const NEAR_POST: ReportObjective = { id: 'po-1', title: 'Attacks the near post on every cross', at_last_report: 'not_yet', now: 'some_progress' }

let frameOn = true
let november = rated('2026-11-29', 7)
let me = { id: '' }
let n = 0
const sent = () => [
  // September was sent again on 2 Oct, after the player opened it on 28 Sep: Updated.
  { evaluation_id: 'ev-sep', sent_at: '2026-10-02T09:00:00Z', note: '', report: report('2026-09-27', null, [SEP]) },
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', '2026-09-27', [SEP, OCT]) },
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: 'Your pressing set the tone in every match.',
    report: report('2026-11-29', '2026-10-25', [SEP, OCT, november], [NEAR_POST]) },
]

beforeEach(() => {
  frameOn = true
  november = rated('2026-11-29', 7)
  me = { id: `player-700-${++n}` }
  signInAs(me)
  markOpened(me.id, me.id, 'report', 'ev-sep', Date.parse('2026-09-28T08:00:00Z'))
  markOpened(me.id, me.id, 'report', 'ev-oct', Date.parse('2026-10-26T08:00:00Z'))
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Theodoros Zagorakis' }]),
    table('player_details', [{ current_club: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-700', coach_user_id: 'coach-700', age_group: 'U18', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []),
    table('report_for_player', sent()),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-700', squad: 'U18', coach_name: 'Otto Rehhagel', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Midfielder', also_plays: [], roles: [],
      season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
      objectives: [{ id: 'po-1', slot: 1, title: NEAR_POST.title, status: 'open', current: 'some_progress', supports: null,
        shared_at: '2026-08-02T10:00:00Z', history: [] }],
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const region = (name: string) => screen.findByRole('region', { name }, { timeout: 8000 })

describe('TRAK-700: Development › Reports in the player frame', () => {

  it("switch off: Development's routes open today's Home, and /player/report/<id> is today's page", async () => {
    frameOn = false
    renderApp('/player/development/reports/ev-nov')
    expect(await region('My season')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
    cleanup()

    renderApp('/player/report/ev-nov')
    expect(await screen.findByRole('heading', { name: 'November report' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  }, 20_000)
})
