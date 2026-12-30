/**
 * TRAK-1094: an opened match was a stack of white cards full of words, led by a score the player had just seen. It now
 * says the day and the score in one quiet line, what the player did in the orange card (on a pitch when they started and
 * the line-up was shared), then the Coach's Evaluation: the note, and what was asked with how it went. A match not played
 * is a dashed box and the next match. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'
import type { PlayerMatch } from '@/lib/player-matches'

const match = (event_id: string, event_date: string, opponent: string, over: Partial<PlayerMatch> = {}): PlayerMatch => ({
  event_id, event_date, starts_at: `${event_date}T15:00:00Z`, title: 'Match', opponent, home_away: 'home', our_score: 2, their_score: 0,
  published_at: `${event_date}T18:00:00Z`, played: false, started: false, goals: 0, assists: 0, job: null, did_job: null,
  against_expectation: null, note: null, coach_name: null, ...over,
})
const STARTED = match('ev-1', '2026-12-19', 'Benfica U16', { home_away: 'away', our_score: 3, their_score: 2, played: true, started: true, goals: 2, assists: 1,
  job: 'Press their centre backs.\nThen attack the near post.', did_job: 'yes', against_expectation: 'above', note: 'Near post, twice.', coach_name: 'Alex Ferguson' })
const CAME_ON = match('ev-2', '2026-12-12', 'Porto U16', { played: true, goals: 1 })
const BENCH = match('ev-3', '2026-12-05', 'Arsenal U16', { home_away: 'away', our_score: 2, their_score: 2 })
const LEFT_OUT = match('ev-4', '2026-11-28', 'Celtic U16', { our_score: 1, their_score: 2 })

const inDays = (d: number) => { const day = new Date(`${localTodayISO()}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const NEXT = { id: 'ev-next', event_type: 'match', title: null, event_date: inDays(4), start_time: '10:00:00', opponent: 'Juventus U16',
  home_away: 'home', venue: null, status: 'scheduled', sequence: 1 }
const review = (event_id: string) => ({ squad_player_id: 'sq-1094', event_id, session_id: null, our_score: 3, their_score: 2,
  expectation: 'usual', context: [], against_expectation: 'above', coach_name: 'Alex Ferguson' })

let n = 0
const roster = (shirt_number: number | null) => [
  table('squad_players', [{ id: 'sq-1094', coach_user_id: 'coach-1094', age_group: 'U16', status: 'active', shirt_number }]),
  table('player_details', [{ current_club: null, age_group: 'U16', shirt_number }]),
]
beforeEach(() => {
  const me = { id: `player-1094-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Erling Haaland' }]), ...roster(9),
    table('matches', []), table('coach_assessments', []), table('report_for_player', []), table('game_for_player', []), table('event_absences', []),
    table('game_lineup_for_players', [{ event_id: 'ev-1', slot: 10, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-1094', name: 'Erling Haaland' }]),
    table('game_review_for_family', [review('ev-1')]), table('game_review_for_player', []),
    table('game_for_family', [{ event_id: 'ev-4', role: 'not_selected', squad_player_id: 'sq-1094' }]),
    rpcRows('child_events', [NEXT]),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null, age: 16, consent_age: 14 })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'games'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak FC', logo_url: null }]), rpc('my_tasks', () => []), rpc('my_locked_reports', () => []),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-1094', squad: 'U16', coach_name: 'Alex Ferguson', time_zone: 'Europe/London', starts_on: '2026-08-01', ends_on: '2027-05-31',
      eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-01', position: 'Attacker', also_plays: [], roles: [], season_objectives: [], is_new: false,
      shared_at: '2026-08-01T10:00:00Z', objectives: [{ id: 'ob', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: null,
        history: [{ due_on: '2026-11-01', status: 'on_track' }] }],
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

/** The opened match, once it has drawn its own part. */
async function open(shown: PlayerMatch, matches = [shown]) {
  server.use(rpcRows('matches_for_player', matches))
  renderApp(`/player/matches/${shown.event_id}`)
  const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
  await within(pop).findByText(`${shown.our_score}–${shown.their_score}`, {}, { timeout: 8000 })
  return within(pop)
}
type Pop = Awaited<ReturnType<typeof open>>
/** What the player did, as a screen reader says it. */
const you = (pop: Pop, words: string) => pop.getByRole('img', { name: words })
const pitch = (card: HTMLElement) => card.querySelector('[data-pitch]')
const evaluation = (pop: Pop) => within(pop.getByRole('region', { name: /^Coach's Evaluation/ }))

describe('TRAK-1094: a match the player played', () => {
  it('started: the day and a small score, then the pitch with their shirt, goals and assists', async () => {
    const pop = await open(STARTED)
    expect(pop.getByText('Sat 19 Dec, away')).toBeInTheDocument()
    expect(pop.getByText('3–2')).toHaveClass('kit-row')
    expect(pop.getByRole('img', { name: 'Won' })).toBeInTheDocument()

    const card = you(pop, 'You started. 2 goals, 1 assist')
    await waitFor(() => expect(pitch(card)).not.toBeNull())
    // Ten team-mates as dots, and the player's own shirt.
    expect(pitch(card)!.querySelectorAll('[data-mate]')).toHaveLength(10)
    await waitFor(() => expect(pitch(card)!.querySelector('text')).toHaveTextContent('9'))
    expect(card).toHaveTextContent(/Started2goals1assist$/i)
    expect(card.querySelectorAll('svg:not([data-pitch])')).toHaveLength(3)
  }, 20_000)

  it('no big score card and no season objectives in it', async () => {
    const pop = await open(STARTED)
    await evaluation(pop).findByText('Your normal game', {}, { timeout: 8000 })
    expect(pop.queryByRole('region', { name: 'Score' })).toBeNull()
    expect(pop.queryByText('Trak FC')).toBeNull()
    expect(pop.queryByText('Your objectives')).toBeNull()
    expect(pop.queryByText('Scan before you receive')).toBeNull()
  }, 20_000)

  it('came on: no pitch, and a count of zero is not shown', async () => {
    const card = you(await open(CAME_ON), 'You came on. 1 goal')
    expect(card).toHaveTextContent(/^Came on1goal$/i)
    expect(pitch(card)).toBeNull()
  }, 20_000)

  it('started with no line-up shared, no goal and no assist: only the word', async () => {
    server.use(table('game_lineup_for_players', []))
    const card = you(await open({ ...STARTED, goals: 0, assists: 0 }), 'You started')
    expect(card).toHaveTextContent(/^Started$/i)
    expect(pitch(card)).toBeNull()
  }, 20_000)

  it('no shirt number: the shirt without one', async () => {
    server.use(...roster(null))
    const card = you(await open(STARTED), 'You started. 2 goals, 1 assist')
    await waitFor(() => expect(pitch(card)).not.toBeNull())
    expect(pitch(card)!.querySelector('text')).toBeNull()
  }, 20_000)
})

describe('TRAK-1094: the Coach\'s Evaluation', () => {
  it('the note first, then the job and what was asked, each with how it went', async () => {
    const pop = await open(STARTED), said = evaluation(pop)
    expect(said.getByRole('img', { name: 'Only you can see this' })).toBeInTheDocument()
    await said.findByText('Your normal game', {}, { timeout: 8000 })
    const region = pop.getByRole('region', { name: /^Coach's Evaluation/ })
    expect(region).toHaveTextContent(/Near post, twice\.\s*Coach Alex Ferguson\s*Your job\s*Press their centre backs\.\s*Then attack the near post\.\s*Done\s*What we asked\s*Your normal game\s*Done, and more$/)
    // As the coach typed it, on two lines.
    expect(said.getByText(/^Press their centre backs/)).toHaveClass('whitespace-pre-line')
    expect(said.getByText('Near post, twice.')).toHaveClass('whitespace-pre-line')
  }, 20_000)

  it.each([['yes', 'met', 'Done', 'Done'], ['partly', 'below', 'Partly done', 'Not quite'], ['not_yet', 'above', 'Not yet', 'Done, and more']])(
    'the job %s and what was asked %s', async (did_job, against_expectation, job, asked) => {
      const said = evaluation(await open({ ...STARTED, did_job, against_expectation }))
      expect(said.getByText('Your job').parentElement).toHaveTextContent(new RegExp(`near post\\.${job}$`))
      expect(said.getByText('What we asked').parentElement).toHaveTextContent(new RegExp(`${asked}$`))
    }, 20_000)

  it('a job the coach hasn\'t marked: the job, with no result', async () => {
    const said = evaluation(await open({ ...STARTED, did_job: null, against_expectation: null }))
    expect(said.getByText('Your job').parentElement).toHaveTextContent(/near post\.$/)
    expect(said.queryByText('What we asked')).toBeNull()
  }, 20_000)

  it('no job given: no Your job', async () => {
    const said = evaluation(await open({ ...STARTED, job: null }))
    expect(said.getByText('What we asked')).toBeInTheDocument()
    expect(said.queryByText('Your job')).toBeNull()
  }, 20_000)

  it('what was asked failed to load: the label and the result, without the sentence', async () => {
    server.use(http.get('*/rest/v1/game_review_for_family', () => HttpResponse.json({ message: 'down' }, { status: 500 })))
    const said = evaluation(await open(STARTED))
    expect(said.getByText('What we asked').parentElement).toHaveTextContent(/^What we askedDone, and more$/)
  }, 20_000)

  it('nothing from the coach: no Coach\'s Evaluation', async () => {
    const pop = await open(CAME_ON)
    expect(pop.queryByRole('region', { name: /Coach's Evaluation/ })).toBeNull()
  }, 20_000)
})

describe('TRAK-1094: a match the player didn\'t play', () => {
  it('on the bench: the same line, a dashed box, then the next match on its photo', async () => {
    const pop = await open(BENCH, [BENCH, match('ev-0', '2026-09-12', 'Juventus U16', { our_score: 3, their_score: 1 })])
    expect(pop.getByText('Sat 5 Dec, away')).toBeInTheDocument()
    expect(pop.getByText("Didn't play")).toHaveClass('border-dashed')
    const next = within(await pop.findByRole('region', { name: 'Next match' }, { timeout: 8000 }))
    expect(next.getByText('vs Juventus U16')).toBeInTheDocument()
    expect(next.getByText('3–1')).toBeInTheDocument()
    expect(pop.queryByRole('region', { name: /Coach's Evaluation/ })).toBeNull()
  }, 20_000)

  it('out of the squad, with no next match: the page ends at the box', async () => {
    server.use(rpcRows('child_events', []))
    const pop = await open(LEFT_OUT)
    expect(await pop.findByText('Not in the squad', {}, { timeout: 8000 })).toHaveClass('border-dashed')
    expect(pop.queryByText('Next match')).toBeNull()
  }, 20_000)
})
