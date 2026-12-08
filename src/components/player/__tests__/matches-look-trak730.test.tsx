/**
 * TRAK-730 (Player look 7/15, index TRAK-723): with player_frame and player_look on, Matches leads with the score. The
 * squad's season (Won, Drew, Lost in kit lettering, the last five as W/D/L, the newest on the right); the next match as
 * Events' row with the player's place; Played newest first, each with the score in kit lettering and one line about the
 * player: a starter, a substitute, a player left out and one who didn't play. A played match's pop-up: the score, the
 * "you" card (started or came on, goals and assists), Coach's Evaluation with a lock (the job and how it went, what was
 * asked and how it went, the note), Your objectives as their paths. Not played: the score and "Didn't play", no card.
 * Switch off: TRAK-702's tests. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'
import { didJobWords } from '@/lib/games/reviews'
import { matchLine, objectivesAt, seasonRecord, type PlayerMatch } from '@/lib/player-matches'

const match = (over: Partial<PlayerMatch>): PlayerMatch => ({
  event_id: 'm', event_date: '2026-11-28', starts_at: '2026-11-28T15:00:00Z', title: 'Match', opponent: 'Lakeside Athletic', home_away: 'home',
  our_score: 3, their_score: 1, published_at: '2026-11-28T18:00:00Z', played: false, started: false, goals: 0, assists: 0,
  job: null, did_job: null, against_expectation: null, note: null, coach_name: null, ...over,
})
// Newest first, as matches_for_player gives them.
const LAKESIDE = match({ event_id: 'ev-lake', played: true, started: true, goals: 1, assists: 1, job: 'Stay wide and take on your full-back.',
  did_job: 'yes', against_expectation: 'above', note: 'Best you have pressed all season.', coach_name: 'Xabi Alonso' })
const MARINA = match({ event_id: 'ev-mar', event_date: '2026-11-22', starts_at: '2026-11-22T15:00:00Z', opponent: 'Marina United', home_away: 'away',
  our_score: 2, their_score: 2, played: true, started: false, assists: 1, job: 'Hold the left.', did_job: 'partly', against_expectation: 'met' })
const HARBOUR = match({ event_id: 'ev-har', event_date: '2026-11-14', starts_at: '2026-11-14T15:00:00Z', opponent: 'Harbour Town', our_score: 2, their_score: 0 })
const PALM = match({ event_id: 'ev-palm', event_date: '2026-11-08', starts_at: '2026-11-08T15:00:00Z', opponent: 'Palm City', home_away: 'away',
  our_score: 0, their_score: 1 })
const RIVER = match({ event_id: 'ev-riv', event_date: '2026-11-01', starts_at: '2026-11-01T15:00:00Z', opponent: 'River Rovers', our_score: 4, their_score: 0 })
const OLD = match({ event_id: 'ev-old', event_date: '2026-10-25', starts_at: '2026-10-25T15:00:00Z', opponent: 'Old Boys', our_score: 0, their_score: 2 })
const MATCHES = [LAKESIDE, MARINA, HARBOUR, PALM, RIVER, OLD]

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const NEXT = { id: 'ev-next', event_type: 'match', title: null, event_date: inDays(2), start_time: '16:00:00', meet_time: '15:00:00',
  opponent: 'Palm City', home_away: 'away', venue: 'Palm City Sports Ground', status: 'scheduled', sequence: 1 }

let n = 0
beforeEach(() => {
  const me = { id: `player-730-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', shirt_number: 19 }]),
    table('squad_players', [{ id: 'sq-730', coach_user_id: 'coach-730', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', []), table('game_for_player', []),
    table('event_absences', []),
    // Left out of Palm City's squad; starting the next match up front.
    table('game_for_family', [{ event_id: 'ev-palm', role: 'not_selected', squad_player_id: 'sq-730' }, { event_id: 'ev-next', role: 'starter', squad_player_id: 'sq-730' }]),
    table('game_lineup_for_players', [{ event_id: 'ev-next', slot: 10, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-730', name: 'Lamine Yamal' }]),
    table('game_review_for_family', [{ squad_player_id: 'sq-730', event_id: 'ev-lake', session_id: null, our_score: 3, their_score: 1,
      expectation: 'stretch', context: [], against_expectation: 'above', coach_name: 'Xabi Alonso' }]),
    table('game_review_for_player', [{ note: 'Best you have pressed all season.', job: 'Stay wide and take on your full-back.', did_job: 'yes' }]),
    rpcRows('matches_for_player', MATCHES), rpcRows('child_events', [NEXT]),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null, age: 16, consent_age: 14 })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'player_look', 'games'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-730', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-01', position: 'Attacker', also_plays: [], roles: [],
      season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
      objectives: [
        { id: 'ob-scan', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: null,
          history: [{ due_on: '2026-10-01', status: 'some_progress' }, { due_on: '2026-11-01', status: 'on_track' }] },
        // Set after the match: no status by then, so left out of its pop-up.
        { id: 'ob-late', slot: 2, title: 'Weak-foot passing', status: 'open', current: 'some_progress', supports: null,
          history: [{ due_on: '2026-12-01', status: 'some_progress' }] },
      ],
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const region = (name: string) => screen.findByRole('region', { name }, { timeout: 8000 })

describe('TRAK-730: the season and a row\'s line', () => {
  it('Won, Drew, Lost, and the last five oldest first', () => {
    const record = seasonRecord(MATCHES)
    expect([record.won, record.drew, record.lost]).toEqual([3, 1, 2])
    expect(record.lastFive.map(r => r.letter)).toEqual(['W', 'L', 'W', 'D', 'W'])
    expect(seasonRecord([])).toEqual({ won: 0, drew: 0, lost: 0, lastFive: [] })
  })

  it('a starter, a substitute, a player left out, a player who didn\'t play', () => {
    expect(matchLine(LAKESIDE, 'starter', didJobWords())).toBe('Started. You did your job. 1 goal, 1 assist.')
    expect(matchLine(MARINA, 'bench', didJobWords())).toBe('Came on. You did part of your job. 1 assist.')
    expect(matchLine(PALM, 'not_selected', didJobWords())).toBe('Not in the squad.')
    expect(matchLine(HARBOUR, 'bench', didJobWords())).toBe("Didn't play.")
    expect(matchLine(HARBOUR, undefined, didJobWords())).toBe("Didn't play.")
  })

  it('objectives as the evaluation on or before the match left them', () => {
    const objectives = [{ id: 'a', title: 'Scan', history: [{ due_on: '2026-10-01', status: 'some_progress' as const }, { due_on: '2026-11-01', status: 'on_track' as const }] },
      { id: 'b', title: 'Weak foot', history: [{ due_on: '2026-12-01', status: 'not_yet' as const }] }]
    expect(objectivesAt(objectives, '2026-11-28')).toEqual([{ id: 'a', title: 'Scan', now: 'on_track', before: 'some_progress' }])
    expect(objectivesAt(objectives, '2026-10-15')).toEqual([{ id: 'a', title: 'Scan', now: 'some_progress', before: null }])
  })
})

describe('TRAK-730: Matches in the player look', () => {
  it('the season on top, Next with your place, then Played with each line', async () => {
    renderApp('/player/matches')
    const season = await region('This season')
    expect(await within(season).findByText('3', {}, { timeout: 8000 })).toHaveClass('font-kit')
    expect(within(within(season).getByRole('list', { name: 'Last five' })).getAllByRole('listitem').map(li => li.getAttribute('aria-label')))
      .toEqual(['Won', 'Lost', 'Won', 'Drew', 'Won'])

    const next = await screen.findByRole('article', { name: 'at Palm City' }, { timeout: 8000 })
    expect(await within(next).findByText("You're starting, forward")).toHaveClass('bg-you')
    expect(within(next).getByRole('link').getAttribute('href')).toBe('/player/events/ev-next')

    const played = within(await region('Played')).getByRole('list', { name: 'Played' })
    const rows = within(played).getAllByRole('link')
    expect(rows.map(r => r.getAttribute('aria-label'))).toEqual(['vs Lakeside Athletic', 'at Marina United', 'vs Harbour Town', 'at Palm City', 'vs River Rovers', 'vs Old Boys'])
    expect(within(rows[0]).getByText('3–1')).toHaveClass('font-kit')
    expect(rows[0]).toHaveTextContent('Started. You did your job. 1 goal, 1 assist.')
    expect(rows[0]).toHaveTextContent('New')
    expect(rows[1]).toHaveTextContent('Came on. You did part of your job. 1 assist.')
    expect(await within(rows[3]).findByText('Not in the squad.')).toBeInTheDocument()
    expect(rows[2]).toHaveTextContent("Didn't play.")
    // TRAK-702's three counts move to Stats.
    expect(screen.queryByText('Matches played')).toBeNull()
  }, 20_000)

  it('a played match: the score, the you card, Coach\'s Evaluation with a lock, Your objectives', async () => {
    renderApp('/player/matches/ev-lake')
    const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
    const score = await within(pop).findByRole('region', { name: 'Score' }, { timeout: 8000 })
    expect(within(score).getByText('3–1')).toHaveClass('font-kit')
    expect(await within(score).findByText('Crescent Park')).toBeInTheDocument()
    expect(within(score).getByText('Lakeside Athletic')).toBeInTheDocument()
    expect(within(score).getByText('Won')).toBeInTheDocument()
    expect(within(score).getByText('Sat 28 Nov, home')).toBeInTheDocument()

    const you = within(pop).getByRole('region', { name: 'You started' })
    expect(you).toHaveClass('bg-you')
    expect(you).toHaveTextContent('You startedGoal1Assist1')

    const evaluation = within(pop).getByRole('region', { name: /Coach's Evaluation/ })
    expect(within(evaluation).getByRole('img', { name: 'Only you can see this' })).toBeInTheDocument()
    expect(within(evaluation).getByText('Stay wide and take on your full-back.')).toBeInTheDocument()
    expect(within(evaluation).getByText('You did your job')).toBeInTheDocument()
    expect(await within(evaluation).findByText('A big ask today. A solid job is a good game.', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(within(evaluation).getByText('Went beyond what we asked')).toBeInTheDocument()
    expect(within(evaluation).getByText('Coach Xabi Alonso')).toBeInTheDocument()
    expect(within(evaluation).getByText('Best you have pressed all season.')).toBeInTheDocument()

    const objectives = await within(pop).findByRole('region', { name: 'Your objectives' }, { timeout: 8000 })
    expect(within(objectives).getByRole('img', { name: /^Scan before you receive: On track/ })).toBeInTheDocument()
    expect(within(objectives).queryByText('Weak-foot passing')).toBeNull()
  }, 20_000)

  it('a match the player didn\'t play: the score and Didn\'t play, no you card, no evaluation', async () => {
    renderApp('/player/matches/ev-har')
    const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
    expect(within(await within(pop).findByRole('region', { name: 'Score' }, { timeout: 8000 })).getByText('2–0')).toBeInTheDocument()
    expect(within(pop).getByText("Didn't play")).toBeInTheDocument()
    expect(within(pop).queryByRole('region', { name: /You started|You came on/ })).toBeNull()
    expect(within(pop).queryByRole('region', { name: /Coach's Evaluation/ })).toBeNull()
  }, 20_000)
})
