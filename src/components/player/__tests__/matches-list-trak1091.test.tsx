/**
 * TRAK-1091: at first glance Matches looked like Events, and a player couldn't see which matches they played in. The next
 * match is Home's photo card, with the score the last time they met; then a card to each month, a full score box for a
 * match played and an empty one for a match not played, and what the player did in marks and, for a screen reader, words.
 * Two months show first. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'
import { lastAgainst, matchMonths, matchWords, type PlayerMatch } from '@/lib/player-matches'

const match = (event_id: string, event_date: string, opponent: string | null, over: Partial<PlayerMatch> = {}): PlayerMatch => ({
  event_id, event_date, starts_at: `${event_date}T15:00:00Z`, title: 'Match', opponent, home_away: 'home', our_score: 2, their_score: 0,
  published_at: `${event_date}T18:00:00Z`, played: false, started: false, goals: 0, assists: 0, job: null, did_job: null,
  against_expectation: null, note: null, coach_name: null, ...over,
})
// Newest first, as matches_for_player gives them.
const STARTED = match('ev-1', '2026-12-19', 'Benfica U16', { home_away: 'away', our_score: 3, their_score: 2, played: true, started: true, goals: 2, assists: 1 })
const CAME_ON = match('ev-2', '2026-12-12', 'Porto U16', { played: true, goals: 1 })
const BENCH = match('ev-3', '2026-12-05', 'Arsenal U16', { home_away: 'away', our_score: 2, their_score: 2 })
const LEFT_OUT = match('ev-4', '2026-11-28', 'Celtic U16', { our_score: 1, their_score: 2 })
const CUP = match('ev-5', '2026-10-24', null, { title: 'Winter Cup', played: true, started: true })
const FIRST = match('ev-6', '2026-09-12', 'Juventus U16', { our_score: 3, their_score: 1, played: true, started: true })
const ALL = [STARTED, CAME_ON, BENCH, LEFT_OUT, CUP, FIRST]

const inDays = (d: number) => { const day = new Date(`${localTodayISO()}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const NEXT = { id: 'ev-next', event_type: 'match', title: null, event_date: inDays(4), start_time: '10:00:00', opponent: 'Juventus U16',
  home_away: 'home', venue: null, status: 'scheduled', sequence: 1 }

let n = 0
/** What the coach was told, and what every read gives back from then on. */
let absent: string | undefined
const tell = (reason?: string) => { absent = reason; server.use(table('event_absences', reason === undefined ? [] : [{ event_id: 'ev-next', reason }])); return null }
const open = (matches: PlayerMatch[], events: Record<string, unknown>[] = [NEXT], path = '/player/matches') => {
  server.use(rpcRows('matches_for_player', matches), rpcRows('child_events', events))
  return renderApp(path)
}
beforeEach(() => {
  const me = { id: `player-1091-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Erling Haaland' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', shirt_number: 9 }]),
    table('squad_players', [{ id: 'sq-1091', coach_user_id: 'coach-1091', age_group: 'U16', status: 'active', shirt_number: 9 }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', []), table('game_for_player', []),
    table('game_lineup_for_players', []), table('game_review_for_family', []), table('game_review_for_player', []),
    table('game_for_family', [{ event_id: 'ev-4', role: 'not_selected', squad_player_id: 'sq-1091' }]),
    rpc('report_cant_make_it', ({ p_reason }) => tell(p_reason as string)), rpc('undo_cant_make_it', () => tell()),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null, age: 16, consent_age: 14 })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'games'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak FC', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
  tell()
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const month = (name: string) => screen.findByRole('region', { name }, { timeout: 8000 })
const box = (row: HTMLElement, score: string) => within(row).getByText(score)

describe('TRAK-1091: what a row says', () => {
  it('a starter, one off the bench, one on the bench, one out of the squad', () => {
    expect(matchWords(STARTED, 'starter')).toBe('Started, 2 goals, 1 assist')
    expect(matchWords(CAME_ON, 'bench')).toBe('Came on, 1 goal')
    expect(matchWords(BENCH, 'bench')).toBe("Didn't play")
    expect(matchWords(LEFT_OUT, 'not_selected')).toBe('Not in the squad')
  })

  it('a card to each month, and the same month of another year is another card', () => {
    expect(matchMonths(ALL).map(m => [m.key, m.matches.length])).toEqual([['2026-12', 3], ['2026-11', 1], ['2026-10', 1], ['2026-09', 1]])
    expect(matchMonths([STARTED, match('old', '2025-12-20', 'Ajax U16')]).map(m => m.key)).toEqual(['2026-12', '2025-12'])
  })

  it('the last time against them: the latest, however the name was typed; none without an opponent', () => {
    const earlier = match('ev-0', '2026-08-29', 'Juventus U16')
    expect(lastAgainst([...ALL, earlier], { id: 'ev-next', opponent: ' juventus u16' })).toBe(FIRST)
    expect(lastAgainst(ALL, { id: 'ev-next', opponent: 'Ajax U16' })).toBeUndefined()
    expect(lastAgainst(ALL, { id: 'ev-next', opponent: null })).toBeUndefined()
    expect(lastAgainst(ALL, { id: 'ev-6', opponent: 'Juventus U16' })).toBeUndefined()
  })
})

describe('TRAK-1091: Matches', () => {
  it('the photo card with the last time, then December with who played and who didn\'t', async () => {
    open(ALL)
    const next = await screen.findByRole('region', { name: 'Next match' }, { timeout: 8000 })
    expect(within(next).getByText('vs Juventus U16')).toBeInTheDocument()
    expect((await within(next).findByText('Last time', {}, { timeout: 8000 })).parentElement).toHaveTextContent('3–1')
    expect(within(next).getByRole('img', { name: 'Won' })).toBeInTheDocument()

    const december = await month('December')
    expect(december).toHaveTextContent('You played 4 of 6')
    const rows = within(december).getAllByRole('link')
    expect(rows.map(row => row.getAttribute('aria-label'))).toEqual([
      'at Benfica U16, 3–2. Started, 2 goals, 1 assist. New', 'vs Porto U16, 2–0. Came on, 1 goal. New', "at Arsenal U16, 2–2. Didn't play"])
    expect(box(rows[0], '3–2')).toHaveClass('bg-brand')
    expect(box(rows[2], '2–2')).toHaveClass('border-dashed')
    expect(rows[1]).toHaveTextContent('Came on')
    expect(rows[0]).not.toHaveTextContent('Started')
    expect(rows[2]).not.toHaveTextContent('New')

    const november = await month('November')
    expect(await within(november).findByText('Not in the squad')).toBeInTheDocument()
    expect(november).not.toHaveTextContent('You played')
    expect(screen.queryByText('This season')).toBeNull()
  }, 20_000)

  it('two months first; Show more adds two, takes focus there, and goes when there are no more', async () => {
    open(ALL)
    await month('November')
    expect(screen.queryByRole('region', { name: 'October' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }))
    const october = await month('October')
    expect(october).toHaveFocus()
    // A match without an opponent goes by its title.
    expect(within(october).getByRole('link', { name: /^Winter Cup, 2–0/ })).toBeInTheDocument()
    expect(await month('September')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull()
  }, 20_000)

  it('New goes once the match is opened', async () => {
    open(ALL)
    fireEvent.click(await screen.findByRole('link', { name: /^at Benfica U16.*New$/ }, { timeout: 8000 }))
    const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
    fireEvent.click(within(pop).getByRole('button', { name: /close/i }))
    expect(await screen.findByRole('link', { name: 'at Benfica U16, 3–2. Started, 2 goals, 1 assist' }, { timeout: 8000 })).toBeInTheDocument()
  }, 20_000)

  it('no next match: no card, and the page starts with the results', async () => {
    open([STARTED, CAME_ON], [])
    await month('December')
    expect(screen.queryByRole('heading', { name: 'Next match' })).toBeNull()
  }, 20_000)

  it('no matches yet: the next match, then "No matches yet"', async () => {
    open([])
    const next = await screen.findByRole('region', { name: 'Next match' }, { timeout: 8000 })
    expect(screen.getByText('No matches yet')).toBeInTheDocument()
    expect(within(next).queryByText('Last time')).toBeNull()
  }, 20_000)

  it('one match, not played: its month, without a count', async () => {
    open([BENCH])
    const december = await month('December')
    expect(within(december).getAllByRole('link')).toHaveLength(1)
    expect(december).not.toHaveTextContent('You played')
  }, 20_000)

  it("Can't make it on the photo card: the card says so with Undo, and Home says the same", async () => {
    const { unmount } = open(ALL)
    const next = await screen.findByRole('region', { name: 'Next match' }, { timeout: 8000 })
    fireEvent.click(await within(next).findByRole('button', { name: "Can't make it" }, { timeout: 8000 }))
    const sheet = await screen.findByRole('dialog', {}, { timeout: 8000 })
    fireEvent.click(await within(sheet).findByRole('radio', { name: 'School' }, { timeout: 8000 }))
    fireEvent.click(within(sheet).getByRole('button', { name: /tell/i }))
    expect(await within(next).findByText("You can't make it, school", {}, { timeout: 8000 })).toBeInTheDocument()
    await waitFor(() => expect(absent).toBe('school'))
    unmount()

    open(ALL, [NEXT], '/player/home')
    const home = await screen.findByRole('region', { name: 'Next match' }, { timeout: 8000 })
    expect(await within(home).findByText("You can't make it, school", {}, { timeout: 8000 })).toBeInTheDocument()
    fireEvent.click(within(home).getByRole('button', { name: 'Undo' }))
    expect(await within(home).findByRole('button', { name: "Can't make it" }, { timeout: 8000 })).toBeInTheDocument()
    await waitFor(() => expect(absent).toBeUndefined())
  }, 30_000)
})
