/**
 * TRAK-1116 (Report look 9/11, index TRAK-1107): the story's Up next in the report mockup's look. On the lime slide the
 * kicker with the next period's dates, "WHAT'S NEXT, LAMINE?" and one line, "Practice at home" with each homework's
 * name, the coach's steps and how often; "My first focus": a round choice per next objective (title only), one
 * selected, then "Added to your player card". See my card and Replay story stay. The season's last report, or no next
 * objectives, says there's no focus to select. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { forgetFocuses } from '@/lib/report-focus'
import type { PlayerReport } from '@/lib/player-report'

const report = (over: Partial<PlayerReport> = {}): PlayerReport => ({
  squad_player_id: 'sq-1116', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29'], before_season: null,
  assessments: [], matches: [], trainings: { attended: 9, total: 12 }, scale: 'bands',
  objectives: [{ id: 'o1', title: 'Play through the middle', at_last_report: 'not_yet', now: 'on_track', source: 'coach', player_word: null }],
  next_period: { from: '2026-11-30', to: '2027-01-10' },
  next_objectives: [{ id: 'o1', title: 'Play through the middle', source: 'coach' }, { id: 'o9', title: 'Win the first header', source: 'player' }],
  homework: [{ id: 'h1', area: 'technical', drill: 'wall-passes', per_week: 3, ends_on: '2027-01-10' },
    { id: 'h2', area: 'physical', title: 'Hill sprints', steps: 'Find a slope.\nSprint up six times.', per_week: 2, ends_on: '2027-01-10' }],
  last_homework: [],
  ...over,
})

let idp = true
beforeEach(() => {
  idp = true
  const me = { id: `player-1116-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1116', coach_user_id: 'coach-1116', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', []), table('profiles_public', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(idp ? ['idp'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); forgetFocuses() })

const body = async () => within(await screen.findByRole('dialog', {}, { timeout: 8000 })).getByTestId('story-body')
async function openUpNext(over: Partial<PlayerReport> = {}) {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: '', report: report(over) }]))
  renderApp('/player/development/reports/ev-nov')
  const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
  await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 })
  for (let i = 0; i < 8 && (await body()).getAttribute('data-chapter') !== 'next'; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
  await waitFor(async () => expect((await body()).getAttribute('data-chapter')).toBe('next'))
  const story = pop.querySelector<HTMLElement>('[data-story="next-up"]')!
  return { pop, story, show: within(story) }
}

describe('TRAK-1116: Up next in the mockup\'s look', () => {
  it('the dates, the headline and its line, practice at home, and My first focus: select, then change it', async () => {
    const user = userEvent.setup()
    const { pop, story, show } = await openUpNext()
    expect(show.getByText('Next period: 30 Nov to 10 Jan')).toHaveClass('sr-only')
    expect(show.getByText('30 Nov 2026 – 10 Jan 2027')).toHaveAttribute('aria-hidden', 'true')
    expect(show.getByRole('heading', { level: 2, name: 'What’s next, Lamine?' })).toBeInTheDocument()
    expect(show.getByText('Select one to work on first. It goes on your card.')).toBeInTheDocument()

    const practice = within(show.getByRole('list', { name: 'Practice at home' })).getAllByRole('listitem')
    expect(practice.map(li => [...li.children].map(c => c.textContent))).toEqual([
      ['Wall passes, weaker foot', '3× a week until Sun 10 Jan'],
      ['Hill sprints', 'Find a slope.\nSprint up six times.', '2× a week until Sun 10 Jan'],
    ])

    // Titles only: no "New" or "Your choice" chips, no tips.
    const choices = within(show.getByRole('list', { name: 'My first focus' })).getAllByRole('button')
    expect(choices.map(b => b.textContent)).toEqual(['Play through the middle', 'Win the first header'])
    expect(choices.map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'false'])
    const status = story.querySelector('[role="status"]')!
    expect(status.textContent).toBe('')

    await user.click(choices[0]!)
    expect(choices.map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    expect(status.textContent).toBe('Added to your player card')
    await user.click(choices[1]!)
    expect(choices.map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
    expect(status.textContent).toBe('Added to your player card')

    // The story's last buttons stay: See my card with its card icon, and Replay story.
    expect(within(pop).getByRole('button', { name: 'See my card' }).querySelector('svg')).not.toBeNull()
    expect(within(pop).getByRole('button', { name: 'Replay story' })).toBeInTheDocument()
  }, 20_000)

  it('no homework: no Practice at home', async () => {
    const { show } = await openUpNext({ homework: [] })
    expect(show.queryByText('Practice at home')).toBeNull()
    expect(show.getByRole('list', { name: 'My first focus' })).toBeInTheDocument()
  }, 20_000)

  it('no next objectives: the line says there is no focus to select, and no choices', async () => {
    const { show } = await openUpNext({ next_objectives: [] })
    expect(show.getByText('No objectives were set for the next period, so there’s no focus to select.')).toBeInTheDocument()
    expect(show.queryByText('My first focus')).toBeNull()
    expect(show.getByText('Practice at home')).toBeInTheDocument()
  }, 20_000)

  it('the season\'s last report: Up next as the kicker, and no focus to select', async () => {
    const { show } = await openUpNext({ next_period: null, next_objectives: [], homework: [] })
    expect(show.getByText('Up next')).toBeInTheDocument()
    expect(show.getByText('That was your last report of the season, so there’s no focus to select.')).toBeInTheDocument()
    expect(show.queryByText('My first focus')).toBeNull()
  }, 20_000)

  it('without idp: no practice or choices; the story closes plainly', async () => {
    idp = false
    const { show } = await openUpNext()
    expect(show.getByText('That’s your report. Read it in full or see your card.')).toBeInTheDocument()
    expect(show.queryByText('Practice at home')).toBeNull()
    expect(show.queryByText('My first focus')).toBeNull()
  }, 20_000)
})
