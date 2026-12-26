/**
 * TRAK-776 (Stats and Development 3/6, index TRAK-773): with player_frame on, Development's tabs are
 * Objectives, Play It Right, Reports. Play It Right shows this week's part of the code (the player's week 1 is the week
 * their account started; 18 weeks, each on one part, then round again), a bar per moment of the week with the count,
 * all six parts with "This week" on this week's, and who to talk to. The look is always on since TRAK-856.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { CALLS, partOfWeek, planWeek, weekCalls } from '@/lib/play-it-right-player'

describe('TRAK-776: the plan week', () => {
  // The device's own clock (no Z): planWeek counts weeks on it, so a UTC instant lands in another week east of Greenwich.
  const monday = new Date('2026-11-30T09:00:00')
  it('week 1 in the week the account started, then one a week, round again after 18', () => {
    expect(planWeek(monday, new Date('2026-12-06T20:00:00'))).toBe(1)
    expect(planWeek(monday, new Date('2026-12-07T08:00:00'))).toBe(2)
    expect(planWeek(monday, new Date('2026-12-14T08:00:00'))).toBe(3)
    expect(planWeek(monday, new Date('2027-04-05T08:00:00'))).toBe(1)
    expect(planWeek(null, new Date('2026-12-14T08:00:00'))).toBe(1)
  })
  it('each week is on one part: Commitment, Behaviour and attitude, Sportsmanship…, then Commitment again', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(w => partOfWeek(w).name)).toEqual(['Commitment', 'Behaviour and attitude', 'Sportsmanship',
      'Training conduct', 'Match day', 'Off the field', 'Commitment'])
    expect(weekCalls(3).every(m => m.sec === 'sport' && m.type === 'mcq')).toBe(true)
    expect(CALLS.some(m => m.type === 'rank')).toBe(false)
  })
})

let n = 0
function backend() {
  const me = { id: `player-776-${++n}` }
  signInAs(me)
  const on = ['family_look', 'player_frame']
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-776', coach_user_id: 'coach-776', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => on.includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
}

afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-776: Development › Play It Right', () => {
  it('this week\'s part, the week\'s bars and count, all six parts, who to talk to; the tab between Objectives and Reports', async () => {
    backend()
    renderApp('/player/development/play-it-right')
    // The account started now: week 1, Commitment.
    const week = await screen.findByRole('region', { name: 'Commitment' }, { timeout: 8000 })
    const total = weekCalls(1).length
    expect(week).toHaveTextContent('This week: Part 1 of 6')
    expect(within(week).getByRole('heading', { name: 'Commitment' })).toHaveClass('font-kit')
    expect(week).toHaveTextContent(`0 of ${total} moments this week`)
    expect(week.querySelectorAll('.h-1\\.5')).toHaveLength(total)
    expect(week).toHaveTextContent('No scores and no rankings.')

    const parts = within(screen.getByRole('region', { name: 'All six parts, any time' })).getAllByRole('listitem')
    expect(parts.map(p => p.textContent?.replace(/^\d/, ''))).toEqual([
      'CommitmentThis week',
      ...['Behaviour and attitude', 'Sportsmanship', 'Training conduct', 'Match day', 'Off the field']
        .map(name => expect.stringMatching(new RegExp(`^${name}\\d+ moments$`))),
    ])
    expect(screen.getByText(/^Need to talk to someone\?/)).toBeInTheDocument()

    expect(within(await screen.findByRole('tablist', { name: 'Development' })).getAllByRole('tab').map(r => [r.textContent, r.getAttribute('aria-selected')]))
      .toEqual([['Objectives', 'false'], ['Play It Right', 'true'], ['Reports', 'false']])
  }, 20_000)
})
