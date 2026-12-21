/**
 * TRAK-777 (Stats and Development 4/6, index TRAK-773): Play a moment opens this week's next moment; a part's row its
 * next one. A moment: the strip, the question, the calls in the fixed shuffle. A pick shows Your call and The best call
 * with their feedback, What the coach saw, Why it matters and the Tip; Next moment through the run, Done at its end, and
 * the week's count goes up. Picking the best call says so once. Test people are footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { shownOrder } from '@/lib/library/play-it-right'
import { nextAfter, partCalls, partOfWeek, runOf, toPlay, weekCalls } from '@/lib/play-it-right-player'
import { PARTS } from '@/lib/library/play-it-right'

describe('TRAK-777: the run', () => {
  const week = weekCalls(1)
  it('Play takes the first not played yet; Next the next not played after it; none left: Done', () => {
    expect(toPlay(week, new Set())).toBe(week[0])
    expect(toPlay(week, new Set([week[0].id, week[1].id]))).toBe(week[2])
    expect(toPlay(week, new Set(week.map(m => m.id)))).toBe(week[0])
    expect(nextAfter(week, week[0], new Set([week[0].id, week[1].id]))).toBe(week[2])
    expect(nextAfter(week, week[week.length - 1], new Set())).toBeNull()
  })
  it('a moment of this week runs through the week; any other through its part', () => {
    expect(runOf(week[0], 1)).toEqual(week)
    const sport = partCalls(PARTS.find(p => p.id === 'sport')!)
    expect(runOf(sport[0], 1)).toEqual(sport)
    expect(partOfWeek(1).id).toBe('commit')
  })
})

let n = 0
function backend() {
  const me = { id: `player-777-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Gavi Páez' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-777', coach_user_id: 'coach-777', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
}

afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-777: playing a moment', () => {
  it('Play a moment, a call that isn\'t the best, the rest, Next moment, then back: 1 of the week played', async () => {
    const user = userEvent.setup()
    backend()
    renderApp('/player/development/play-it-right')
    // The account started now: week 1, Commitment.
    const [first, second] = weekCalls(1)
    await user.click(await screen.findByRole('button', { name: 'Play a moment' }, { timeout: 8000 }))
    await waitFor(() => expect(window.location.pathname).toBe(`/player/development/play-it-right/${first.id}`))

    const moment = await screen.findByRole('article', { name: first.title })
    expect(moment).toHaveTextContent('Commitment: match moment')
    expect(within(moment).getByText(first.panels.map(p => 'cap' in p ? p.cap : '').find(Boolean)!)).toBeInTheDocument()
    const calls = within(screen.getByRole('list', { name: first.q })).getAllByRole('button')
    expect(calls.map(c => c.textContent)).toEqual(shownOrder(first.id, first.opts.length).map(i => first.opts[i]))

    // A call that isn't the best.
    await user.click(screen.getByRole('button', { name: first.opts[1] }))
    expect(screen.getByText('Your call')).toBeInTheDocument()
    expect(screen.getByText('The best call')).toBeInTheDocument()
    expect(screen.getByText(first.fb[0])).toBeInTheDocument()
    expect(screen.getByText(first.fb[1])).toBeInTheDocument()
    expect(screen.queryByText(first.fb[2])).toBeNull()
    expect(within(screen.getByRole('list', { name: first.q })).getAllByRole('button').every(b => (b as HTMLButtonElement).disabled)).toBe(true)
    expect(screen.getByText(first.coach)).toBeInTheDocument()
    expect(screen.getByText(first.why.you)).toBeInTheDocument()
    expect(screen.getByText(first.why.club)).toBeInTheDocument()
    expect(screen.getByText(first.why.game)).toBeInTheDocument()
    expect(screen.getByText(first.tip)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next moment' }))
    expect(await screen.findByRole('article', { name: second.title })).toBeInTheDocument()
    // The best call this time: one tag says both.
    await user.click(screen.getByRole('button', { name: second.opts[0] }))
    expect(screen.getByText('Your call was the best call')).toBeInTheDocument()
    expect(screen.queryByText('The best call')).toBeNull()

    await user.click(screen.getByRole('link', { name: 'Play It Right' }))
    const week = await screen.findByRole('region', { name: 'Commitment' })
    expect(week).toHaveTextContent(`2 of ${weekCalls(1).length} moments this week`)
    expect(week.querySelectorAll('[data-done]')).toHaveLength(2)
  }, 30_000)

  it('a part\'s row opens its next moment; its last moment ends with Done', async () => {
    const user = userEvent.setup()
    backend()
    const sport = partCalls(PARTS.find(p => p.id === 'sport')!)
    const last = sport[sport.length - 1]
    renderApp(`/player/development/play-it-right/${last.id}`)
    await user.click(await screen.findByRole('button', { name: last.opts[2] }, { timeout: 8000 }))
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/play-it-right'))

    await user.click(await screen.findByRole('link', { name: /^Sportsmanship/ }))
    await waitFor(() => expect(window.location.pathname).toBe(`/player/development/play-it-right/${sport[0].id}`))
  }, 30_000)

  it('a moment that isn\'t there says so', async () => {
    backend()
    renderApp('/player/development/play-it-right/nope')
    expect(await screen.findByText('This moment isn’t here.', {}, { timeout: 8000 })).toBeInTheDocument()
  }, 20_000)
})
