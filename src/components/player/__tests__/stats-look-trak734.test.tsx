/**
 * TRAK-734 (Player look 11/15, index TRAK-723): with player_frame on, Stats is the player's own season:
 * four tiles in kit lettering (Matches played of the squad's, Starts, Goals, Assists), then Your jobs (Match jobs done
 * of the matches played, one square per match played oldest first, each opening its match, the key, Went beyond what
 * we asked), then Trainings attended and Objectives on track. Nothing played: zeros, and Your jobs' empty line. No
 * match-by-match table and no level ladder. Switch off: Stats as TRAK-705 built it. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { jobStrip, type PlayerMatch } from '@/lib/player-matches'

const base = { title: 'Match', published_at: '2026-11-29T18:00:00Z', goals: 0, assists: 0, job: null, did_job: null,
  against_expectation: null, note: null, coach_name: null, started: false, played: true, our_score: 1, their_score: 0 }
const at = (event_id: string, day: string, opponent: string, home_away: string) =>
  ({ ...base, event_id, event_date: day, starts_at: `${day}T15:00:00Z`, opponent, home_away })
// Newest first, as matches_for_player returns them.
const MATCHES = [
  { ...at('ev-ger', '2026-11-29', 'Germany', 'home'), started: true, goals: 1, assists: 1, job: 'Win the ball back high', did_job: 'yes', against_expectation: 'above' },
  { ...at('ev-tur', '2026-11-22', 'Turkey', 'away'), played: false },
  { ...at('ev-bel', '2026-11-15', 'Belgium', 'home'), assists: 2, job: 'Hold the left', did_job: 'partly', against_expectation: 'met' },
  { ...at('ev-ned', '2026-11-08', 'Netherlands', 'home'), started: true, job: 'Track their 10', did_job: 'not_yet', against_expectation: 'above' },
  { ...at('ev-esp', '2026-11-01', 'Spain', 'away') },
]
const objective = (id: string, status: 'open' | 'met', current: string | null) =>
  ({ id, slot: 1, title: id, status, current, supports: null, history: [] })
const plan = (objectives: unknown[]) => [{
  squad_player_id: 'sq-734', squad: 'U16', coach_name: 'Mikel Arteta', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Winger', also_plays: [], roles: [],
  season_objectives: [], objectives, is_new: false, shared_at: '2026-08-01T10:00:00Z',
}]

let me = { id: '' }
let n = 0
function backend({ matches = MATCHES, training = [{ attended: 5, total: 6 }], objectives = [
  objective('Press first', 'open', 'on_track'), objective('Shoot early', 'open', 'some_progress'), objective('Left foot', 'met', 'met'),
] }: { matches?: Record<string, unknown>[]; training?: Record<string, unknown>[]; objectives?: Record<string, unknown>[] } = {}) {
  const on = ['family_look', 'player_frame']
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bukayo Saka' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-734', coach_user_id: 'coach-734', age_group: 'U16', status: 'active', shirt_number: 7 }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    rpcRows('matches_for_player', matches), rpcRows('child_events', []), rpcRows('child_training_attendance', training),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => on.includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('season_plan_for_player', () => plan(objectives)),
  )
}

beforeEach(() => { me = { id: `player-734-${++n}` }; signInAs(me) })
afterEach(() => { cleanup(); localStorage.clear() })

const jobs = () => screen.findByRole('region', { name: 'Your jobs' }, { timeout: 8000 })
const tile = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement!

describe('TRAK-734: the strip', () => {
  it('one square per match played, oldest first, with how the job went; a match not played has none', () => {
    expect(jobStrip(MATCHES as PlayerMatch[]).map(s => [s.match.event_id, s.did])).toEqual([
      ['ev-esp', null], ['ev-ned', 'not_yet'], ['ev-bel', 'partly'], ['ev-ger', 'yes'],
    ])
  })
})

describe('TRAK-734: Stats with the look on', () => {
  it('the tiles, Your jobs with the strip and its key, then trainings; no table and no ladder', async () => {
    backend()
    renderApp('/player/stats')
    const yours = await jobs()
    const squares = await within(yours).findAllByRole('link')

    expect(screen.getByRole('region', { name: 'Season so far' })).toContainElement(tile('Matches played'))
    expect(tile('Matches played')).toHaveTextContent('4of 5')
    expect(tile('Starts')).toHaveTextContent('2')
    expect(tile('Goals')).toHaveTextContent('1')
    expect(tile('Assists')).toHaveTextContent('3')
    expect(within(tile('Goals')).getByText('1')).toHaveClass('font-kit')

    expect(within(yours).getByText('Match jobs done').parentElement).toHaveTextContent('Match jobs done1of 4')
    expect(squares.map(s => s.getAttribute('aria-label'))).toEqual([
      'at Spain, 1 Nov: No job given', 'vs Netherlands, 8 Nov: Not this time',
      'vs Belgium, 15 Nov: You did part of your job', 'vs Germany, 29 Nov: You did your job',
    ])
    expect(squares.map(s => s.className.match(/bg-(success|warning|line)\b/)?.[1])).toEqual(['line', 'line', 'warning', 'success'])
    expect(squares[3]).toHaveAttribute('href', '/player/matches/ev-ger')
    expect(yours).toHaveTextContent('Did itPart of itNot this time')
    expect(within(yours).getByText('Went beyond what we asked').parentElement).toHaveTextContent('Went beyond what we asked2')

    expect(tile('Trainings attended')).toHaveTextContent('5of 6')
    // TRAK-774: Objectives on track left Stats for Development.
    expect(screen.queryByText('Objectives on track')).toBeNull()

    expect(screen.queryByRole('region', { name: 'Match by match' })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Your level this season' })).toBeNull()
  }, 20_000)

  it('nothing played yet: the tiles show 0 and Your jobs has its empty line; no rows without trainings or objectives', async () => {
    backend({ matches: [MATCHES[1]], training: [], objectives: [] })
    renderApp('/player/stats')
    const yours = await jobs()
    expect(await within(yours).findByText('No matches played yet')).toBeInTheDocument()
    expect(within(yours).queryAllByRole('link')).toHaveLength(0)
    expect(tile('Matches played')).toHaveTextContent('0of 1')
    expect(tile('Goals')).toHaveTextContent('0')
    expect(screen.queryByText('Trainings attended')).toBeNull()
    expect(screen.queryByText('Objectives on track')).toBeNull()
  }, 20_000)
})
