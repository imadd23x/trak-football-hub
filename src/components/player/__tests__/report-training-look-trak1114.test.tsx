/**
 * TRAK-1114 (Report look 7/11, index TRAK-1107): the story's Training in the report mockup's look. On the peach slide
 * the kicker, "PUTTING IN THE WORK." and two counts (trainings attended, home practice done; the second only when some
 * was set), then each drill line, the drill in bold and then its title. "Your goals": each objective numbered, one open
 * at a time, the coach's word and "You" (none without a player word or without idp). No tips. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import type { PlayerReport } from '@/lib/player-report'

const report = (over: Partial<PlayerReport>): PlayerReport => ({
  squad_player_id: 'sq-1114', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29'], before_season: null,
  assessments: [{ id: 'a', day: '2026-11-27', scale: 'bands', work_rate: null, coachability: null, technical: 7, tactical: 6, physical: 5, attitude: 8 }],
  matches: [], trainings: { attended: 9, total: 12 }, scale: 'bands',
  objectives: [
    { id: 'o1', title: 'Play through the middle', at_last_report: 'not_yet', now: 'on_track', source: 'coach', player_word: 'some_progress' },
    { id: 'o2', title: 'Call for the ball early', at_last_report: null, now: 'some_progress', source: 'coach', player_word: null },
  ],
  // A set drill with the coach's title, and the coach's own homework (a title, no drill).
  last_homework: [{ area: 'technical', drill: 'wall-passes', title: 'Against the garage wall', per_week: 2, done: 3, total: 4 },
    { area: 'physical', title: 'Hill sprints', per_week: 1, done: 1, total: 2 }],
  ...over,
})

let idp = true
beforeEach(() => {
  idp = true
  const me = { id: `player-1114-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1114', coach_user_id: 'coach-1114', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1114', squad_player_id: 'sq-1114' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1114', full_name: 'Xabi Alonso' }]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(idp ? ['idp'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

async function openTraining(over: Partial<PlayerReport> = {}) {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: '', report: report(over) }]))
  const user = userEvent.setup()
  renderApp('/player/development/reports/ev-nov')
  const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
  await user.click(await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
  await user.click(within(pop).getByRole('button', { name: /^Training/ }))
  const story = await within(pop).findByRole('region', { name: 'Training & practice' })
  return { user, story, show: within(story) }
}
/** A count by its name: "9 of 12" for a screen reader. */
const tally = (show: ReturnType<typeof within>, label: string) => within(show.getByText(label).closest('div')!)
/** An open objective's words, each name with its word. */
const voices = (panel: HTMLElement) => [...panel.querySelectorAll('dl > div')].map(d => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent])

describe('TRAK-1114: Training in the mockup\'s look', () => {
  it('the headline, both counts, each drill line, and the goals numbered with one open at a time', async () => {
    const { user, story, show } = await openTraining()
    expect(show.getByRole('heading', { level: 2, name: 'Putting in the work.' })).toBeInTheDocument()
    expect(tally(show, 'Trainings attended').getByText('9 of 12')).toBeInTheDocument()
    expect(tally(show, 'Home practice done').getByText('4 of 6')).toBeInTheDocument()
    // The drill in bold, then the homework's title; the coach's own homework is its title alone.
    expect([...story.querySelectorAll('p > strong')].map(b => b.parentElement!.textContent)).toEqual(['Wall passes, weaker foot. Against the garage wall', 'Hill sprints.'])

    const goals = within(show.getByRole('list', { name: 'Your goals' }))
    const [first, second] = goals.getAllByRole('button')
    expect([first, second].map(b => b!.closest('li')!.textContent!.slice(0, 2))).toEqual(['01', '02'])
    expect(first).toHaveAttribute('aria-expanded', 'true')
    expect(second).toHaveAttribute('aria-expanded', 'false')
    const panel = (b: HTMLElement) => document.getElementById(b.getAttribute('aria-controls')!)!
    expect(voices(panel(first!))).toEqual([['Coach', 'On trackfrom Not yet'], ['You', 'Some progress']])

    // One opens at a time: the second closes the first. No player word, the coach's alone.
    await user.click(second!)
    expect(first).toHaveAttribute('aria-expanded', 'false')
    expect(panel(first!)).not.toBeVisible()
    expect(voices(panel(second!))).toEqual([['Coach', 'Some progress']])
    await user.click(second!)
    expect(second).toHaveAttribute('aria-expanded', 'false')
  })

  it('no home practice set: only the trainings count and no drill line', async () => {
    const { show, story } = await openTraining({ last_homework: [] })
    expect(tally(show, 'Trainings attended').getByText('9 of 12')).toBeInTheDocument()
    expect(show.queryByText('Home practice done')).toBeNull()
    expect(show.queryByText(/No home practice/)).toBeNull()
    expect(story.querySelector('p > strong')).toBeNull()
  })

  it('none done of a set is 0 of 6', async () => {
    const { show } = await openTraining({ last_homework: [{ area: 'technical', drill: 'wall-passes', per_week: 3, done: 0, total: 6 }] })
    expect(tally(show, 'Home practice done').getByText('0 of 6')).toBeInTheDocument()
  })

  it('without idp: no home practice and no "You", the coach\'s word alone', async () => {
    idp = false
    const { show } = await openTraining()
    expect(show.queryByText('Home practice done')).toBeNull()
    const first = within(show.getByRole('list', { name: 'Your goals' })).getAllByRole('button')[0]!
    expect(voices(document.getElementById(first.getAttribute('aria-controls')!)!)).toEqual([['Coach', 'On trackfrom Not yet']])
  })
})
