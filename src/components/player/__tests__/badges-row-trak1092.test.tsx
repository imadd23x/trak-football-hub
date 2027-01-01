/** TRAK-1092: My card's Badges are one row, newest first, and every one of them is on /player/card/badges. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, tableError } from '../../../../tests/msw/supabase'

// Everyone has Kick-off from the start; without it, a player has nothing yet.
const none = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/badges', async original => {
  const real = await original<typeof import('@/lib/badges')>()
  return { ...real, useBadgeCounts: (...args: Parameters<typeof real.useBadgeCounts>) => {
    const read = real.useBadgeCounts(...args)
    return none.on && read.data ? { ...read, data: { ...read.data, kickoff: 0 } } : read
  } }
})

const ZERO = Object.fromEntries(['about', 'task1', 'apps', 'starts', 'goals', 'assists', 'hat', 'above', 'homeaway', 'tr', 'fullmonth', 'ever', 'met', 'hw',
  'hwweek', 'hwall', 'looks', 'early', 'picks', 'always', 'bday', 'opener', 'moved', 'pos', 'moct', 'mnov', 'mdec'].map(key => [key, 0]))
const SOME = { ...ZERO, apps: 1, goals: 1, tr: 9, starts: 3, days: { apps: ['2026-09-05'], goals: ['2026-10-10'] } }
const award = (id: string, award_type: string, created_at: string | null) => ({ id, award_type, awarded_for: 'Never stopped pressing', created_at, event_id: null })
const AWARDS = [award('aw-month', 'player_of_month', '2026-11-30T18:00:00Z'), award('aw-week', 'player_of_week', '2026-09-20T18:00:00Z'), award('aw-old', 'most_improved', null)]

let n = 0
function backend({ badges = true, awards = true, counts = SOME as Record<string, unknown>, given = AWARDS as Record<string, unknown>[] } = {}) {
  const me = { id: `player-1092-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bukayo Saka' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-1092', coach_user_id: 'coach-1092', age_group: 'U18', status: 'active', shirt_number: 7 }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    rpcRows('matches_for_player', []), rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', badges && 'badges', awards && 'awards'].includes(p_feature as string)),
    rpc('my_badge_counts', () => ({ ...counts, met_objectives: [] })), rpc('my_month_challenges', () => ({})), rpc('my_locked_reports', () => []),
    table('play_it_right_played', []), table('play_it_right_best', []),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]), rpc('season_plan_for_player', () => []),
    table('recognition_awards', given),
  )
}
beforeEach(() => { none.on = false })
afterEach(() => { cleanup(); localStorage.clear() })

const late = { timeout: 8000 }
const row = () => screen.findByRole('region', { name: 'Badges' }, late)
const names = (region: HTMLElement) => within(region).getAllByRole('listitem').map(item => item.textContent)
const page = () => screen.findByRole('heading', { name: 'Badges', level: 1 }, late)

describe('TRAK-1092: the row on My card', () => {
  it('has the badges and awards the player has, newest first; one with no day is last', async () => {
    backend()
    renderApp('/player/card')
    const region = await row()
    await waitFor(() => expect(names(region)).toEqual(['Player of the Month', 'First goal', 'Player of the Week', 'First match', 'Kick-off', 'Most Improved']), late)
    expect(within(region).getByRole('heading')).toHaveTextContent(/^Badges3 of \d+$/)
    expect(within(region).queryByText('Next up')).toBeNull()
  }, 20_000)

  it('stops at twelve', async () => {
    backend({ given: Array.from({ length: 14 }, (_, i) => award(`aw-${i}`, 'player_of_week', `2026-11-${10 + i}T18:00:00Z`)) })
    renderApp('/player/card')
    const region = await row()
    await waitFor(() => expect(names(region)).toHaveLength(12), late)
  }, 20_000)

  it('a badge opens its pop-up, and closing it goes back to the badge', async () => {
    backend()
    renderApp('/player/card')
    const badge = await within(await row()).findByRole('button', { name: 'First goal' }, late)
    await userEvent.click(badge)
    expect(await screen.findByRole('dialog', { name: 'Matches' })).toHaveTextContent('Score your first goal.')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(badge).toHaveFocus())
  }, 20_000)

  it('an award opens the badge page with that award open', async () => {
    backend()
    renderApp('/player/card')
    await userEvent.click(await within(await row()).findByRole('link', { name: 'Player of the Week' }, late))
    expect(await screen.findByRole('dialog', { name: 'Awards' }, late)).toHaveTextContent('Awarded 20 September 2026')
    expect(window.location.pathname + window.location.hash).toBe('/player/card/badges#awards')
  }, 20_000)

  it('nothing yet: the badges that are next, with how far along they are', async () => {
    none.on = true
    backend({ counts: { ...ZERO, tr: 9, starts: 3 }, given: [] })
    renderApp('/player/card')
    const region = await row()
    await waitFor(() => expect(names(region)).toEqual(['10 trainings9 of 10', '5 starts3 of 5', '25 trainings9 of 25']), late)
  }, 20_000)

  it('badges off: the awards alone, with no count', async () => {
    backend({ badges: false })
    renderApp('/player/card')
    const region = await row()
    await waitFor(() => expect(names(region)).toEqual(['Player of the Month', 'Player of the Week', 'Most Improved']), late)
    expect(region).not.toHaveTextContent(/ of \d/)
    await userEvent.click(within(region).getByRole('link', { name: 'See all' }))
    expect(await screen.findByRole('region', { name: 'Awards' }, late)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Next up' })).toBeNull()
  }, 20_000)

  it('each read that fails has its own Retry, and the other still shows', async () => {
    backend()
    server.use(tableError('recognition_awards', 500, { message: 'down' }))
    renderApp('/player/card')
    const region = await row()
    expect(await within(region).findByRole('button', { name: 'Retry' }, late)).toBeInTheDocument()
    expect(region).toHaveTextContent(/your awards/)
    expect(names(region)).toEqual(['First goal', 'First match', 'Kick-off'])
    server.use(table('recognition_awards', AWARDS))
    await userEvent.click(within(region).getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(names(region)[0]).toBe('Player of the Month'), late)
  }, 20_000)
})

describe('TRAK-1092: the badge page', () => {
  it('Next up, then Awards, then each set in its own card with its count', async () => {
    backend()
    renderApp('/player/card/badges')
    await page()
    await screen.findByRole('region', { name: 'Matches' }, late)
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent).slice(0, 4)).toEqual(['Next up', 'Awards', 'Getting started', 'Matches'])
    expect(screen.getByRole('region', { name: 'Matches' })).toHaveTextContent('2 of 10')
  }, 20_000)

  it('awards off: no Awards', async () => {
    backend({ awards: false })
    renderApp('/player/card/badges')
    expect(await screen.findByRole('region', { name: 'Matches' }, late)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Awards' })).toBeNull()
  }, 20_000)

  it('both off: no row, and the page opens My card', async () => {
    backend({ badges: false, awards: false })
    renderApp('/player/card/badges')
    expect(await screen.findByRole('region', { name: 'My card' }, late)).toBeInTheDocument()
    expect(window.location.pathname).toBe('/player/card')
    expect(screen.queryByRole('region', { name: 'Badges' })).toBeNull()
  }, 20_000)

  it("the address from before, My card's Awards, still finds them", async () => {
    backend()
    renderApp('/player/card#awards')
    expect(await screen.findByRole('region', { name: 'Awards' }, late)).toBeInTheDocument()
    expect(window.location.pathname + window.location.hash).toBe('/player/card/badges#awards')
  }, 20_000)
})
