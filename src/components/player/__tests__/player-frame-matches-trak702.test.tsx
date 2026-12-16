/**
 * TRAK-702 (Player frame 9/14, index TRAK-690): with the player_frame switch on, Matches shows This season (matches
 * played of the squad's, jobs done and how many partly, matches above what the coach expected) and the player's own
 * matches newest first: day, vs or at, result and score, New until opened; their job and both verdicts, or "Didn't
 * play". A match's pop-up has its own link: "Coach's Evaluation" (the coach's message), the job with both verdicts,
 * then the result, started or came on, goals and assists. With the switch off, /player/matches is today's tab.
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
import { matchCounts, type PlayerMatch } from '@/lib/player-matches'

const match = (over: Partial<PlayerMatch>): PlayerMatch => ({
  event_id: 'm', event_date: '2026-11-29', starts_at: '2026-11-29T15:00:00Z', title: 'Match', opponent: 'Germany', home_away: 'home',
  our_score: 2, their_score: 0, published_at: '2026-11-29T18:00:00Z', played: false, started: false, goals: 0, assists: 0,
  job: null, did_job: null, against_expectation: null, note: null, coach_name: null, ...over,
})
const GERMANY = match({ event_id: 'ev-ger', played: true, started: true, goals: 1, assists: 1, job: 'Win the ball back high', did_job: 'yes',
  against_expectation: 'above', note: 'Your pressing won us the ball.', coach_name: 'Luiz Felipe Scolari' })
const TURKEY = match({ event_id: 'ev-tur', event_date: '2026-11-22', starts_at: '2026-11-22T15:00:00Z', opponent: 'Turkey', home_away: 'away',
  our_score: 1, their_score: 1 })
const BELGIUM = match({ event_id: 'ev-bel', event_date: '2026-11-15', starts_at: '2026-11-15T15:00:00Z', opponent: 'Belgium', our_score: 0,
  their_score: 1, played: true, job: 'Hold the left', did_job: 'partly', against_expectation: 'met', note: '', coach_name: 'Luiz Felipe Scolari' })

let frameOn = true
let me = { id: '' }
let n = 0

beforeEach(() => {
  frameOn = true
  me = { id: `player-702-${++n}` }
  signInAs(me)
  markOpened(me.id, me.id, 'review', 'ev-bel', Date.parse('2026-11-16T08:00:00Z'))
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Ronaldinho' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-702', coach_user_id: 'coach-702', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('matches_for_player', [GERMANY, TURKEY, BELGIUM]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

describe('TRAK-702: Matches in the player frame', () => {
  it('the three counts: played of the squad\'s, jobs done and partly, above what was expected', () => {
    // A match played with no job has no "did the job" (TRAK-447), so it counts in neither.
    const noJob = match({ event_id: 'ev-nojob', played: true, job: '', did_job: 'yes', against_expectation: 'above' })
    expect(matchCounts([GERMANY, TURKEY, BELGIUM, noJob])).toEqual({ played: 3, of: 4, jobsDone: 1, partly: 1, above: 2 })
    expect(matchCounts([])).toEqual({ played: 0, of: 0, jobsDone: 0, partly: 0, above: 0 })
  })

  it("switch off: /player/matches is today's Matches tab, without the new read", async () => {
    frameOn = false
    renderApp('/player/matches')
    expect(await screen.findByRole('heading', { name: 'Next match' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Your matches' })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  }, 20_000)
})
