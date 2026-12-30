/**
 * TRAK-1080 (Player reports 7/12, index TRAK-1073): the story's Training shows what the player worked on between
 * reports: trainings attended of those scheduled and the last report day's homework done of what was set, as counts
 * with marks and words, each drill by its name (a built-in drill translated, the coach's own as written). The homework
 * given with this report is never counted as missed. Unavailable, not set and none done each say so. Every objective
 * expands, by tap or keyboard, to its change and the coach's and the player's words, each labelled; without idp the
 * coach's alone and no home practice. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import type { PlayerReport, ReportObjective } from '@/lib/player-report'

const LONG = 'Call for the ball early and keep calling every time we win it back in our own half'
const OBJECTIVES: ReportObjective[] = [
  { id: 'o1', title: 'Play through the middle', at_last_report: 'not_yet', now: 'on_track', source: 'coach', player_word: 'some_progress' },
  { id: 'o2', title: LONG, at_last_report: null, now: 'some_progress', source: 'player', player_word: null },
]
const report = (over: Partial<PlayerReport>): PlayerReport => ({
  squad_player_id: 'sq-1080', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29'], before_season: null,
  assessments: [{ id: 'a', day: '2026-11-27', scale: 'bands', work_rate: null, coachability: null, technical: 7, tactical: 6, physical: 5, attitude: 8 }],
  matches: [], objectives: OBJECTIVES, trainings: { attended: 9, total: 12 }, scale: 'bands',
  last_homework: [{ area: 'technical', drill: 'wall-passes', per_week: 2, done: 3, total: 4 }, { area: 'physical', title: 'Hill sprints with my brother', per_week: 1, done: 1, total: 2 }],
  // Given with this report, for the next period: never a missed practice.
  homework: [{ id: 'h-new', area: 'tactical', drill: 'wall-passes', per_week: 3, ends_on: '2027-01-10' }],
  ...over,
})

let idp = true
beforeEach(() => {
  idp = true
  const me = { id: `player-1080-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1080', coach_user_id: 'coach-1080', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1080', squad_player_id: 'sq-1080' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1080', full_name: 'Xabi Alonso' }]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(idp ? ['idp'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
const at = async () => within(await dialog()).getByTestId('story-body').getAttribute('data-chapter')
async function openTraining(over: Partial<PlayerReport> = {}) {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: '', report: report(over) }]))
  const user = userEvent.setup()
  renderApp('/player/development/reports/ev-nov')
  const pop = await dialog()
  await user.click(await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
  await user.click(within(pop).getByRole('button', { name: /^Training/ }))
  expect(await at()).toBe('training')
  return { user, show: within(pop.querySelector<HTMLElement>('[data-story="training"]')!) }
}
const figure = (show: ReturnType<typeof within>, label: string) => within(show.getByText(label).closest('div')!)

describe('TRAK-1080: training, home practice and the objectives', () => {
  it('counts trainings and the last homework, drill by drill; every objective opens to its labelled words', async () => {
    const { user, show } = await openTraining()
    expect(figure(show, 'Trainings attended').getByText('9 of 12')).toBeInTheDocument()
    // 3 of 4 and 1 of 2: the last report day's homework. This report's new homework isn't in it.
    expect(figure(show, 'Home practice done').getByText('4 of 6')).toBeInTheDocument()
    expect(within(show.getByText('Wall passes, weaker foot').closest('li')!).getByText('3 of 4')).toBeInTheDocument()
    expect(within(show.getByText('Hill sprints with my brother').closest('li')!).getByText('1 of 2')).toBeInTheDocument()

    const first = show.getByRole('button', { name: /Play through the middle/ })
    const second = show.getByRole('button', { name: new RegExp(LONG) })
    expect(first).toHaveAttribute('aria-expanded', 'true')
    expect(second).toHaveAttribute('aria-expanded', 'false')
    const open = within(document.getElementById(first.getAttribute('aria-controls')!)!)
    // The coach's word with its change since the last report, and the player's own, each named ("Coach" while his name is unread).
    expect(open.getByText('Coach')).toBeInTheDocument()
    expect(open.getByRole('img', { name: 'Coach: Play through the middle: On track, step 3 of 4' })).toBeInTheDocument()
    expect(open.getByText('from Not yet')).toBeInTheDocument()
    expect(open.getByRole('img', { name: 'You: Play through the middle: Some progress, step 2 of 4' })).toBeInTheDocument()

    // A tap opens another without closing the first; the chapter stays.
    await user.click(second)
    expect(second).toHaveAttribute('aria-expanded', 'true')
    expect(first).toHaveAttribute('aria-expanded', 'true')
    expect(within(second).getByText('Your choice')).toBeInTheDocument()
    const other = within(document.getElementById(second.getAttribute('aria-controls')!)!)
    expect(other.getByRole('img', { name: `Coach: ${LONG}: Some progress, step 2 of 4` })).toBeInTheDocument()
    expect(other.queryByText('You')).toBeNull()
    expect(await at()).toBe('training')

    // The keyboard closes it again.
    first.focus()
    await user.keyboard('{Enter}')
    expect(first).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById(first.getAttribute('aria-controls')!)).not.toBeVisible()
    expect(await at()).toBe('training')
  })

  it('none done is 0 of what was set; no trainings scheduled says so, not 0 of 0', async () => {
    const { show } = await openTraining({ trainings: { attended: 0, total: 0 }, last_homework: [{ area: 'technical', drill: 'wall-passes', per_week: 3, done: 0, total: 6 }] })
    expect(figure(show, 'Home practice done').getByText('0 of 6')).toBeInTheDocument()
    expect(figure(show, 'Trainings attended').getByText('No trainings in this period.')).toBeInTheDocument()
    expect(show.queryByText('0 of 0')).toBeNull()
  })

  it.each([
    ['not set', [], 'No home practice was set for this period.'],
    ['unavailable', undefined, 'Home practice isn’t in this report.'],
  ] as const)('home practice %s says so', async (_, last, words) => {
    const { show } = await openTraining({ last_homework: last as PlayerReport['last_homework'] })
    expect(figure(show, 'Home practice done').getByText(words)).toBeInTheDocument()
    expect(figure(show, 'Home practice done').queryByText(/ of /)).toBeNull()
    expect(show.queryByRole('list', { name: 'Home practice done' })).toBeNull()
  })

  it('without idp: no home practice, the coach’s word alone; one objective opens by itself', async () => {
    idp = false
    const { show } = await openTraining({ objectives: [OBJECTIVES[0]!] })
    expect(show.queryByText('Home practice done')).toBeNull()
    expect(figure(show, 'Trainings attended').getByText('9 of 12')).toBeInTheDocument()
    const only = show.getByRole('button', { name: /Play through the middle/ })
    expect(only).toHaveAttribute('aria-expanded', 'true')
    const open = within(document.getElementById(only.getAttribute('aria-controls')!)!)
    expect(open.getByRole('img', { name: 'Coach: Play through the middle: On track, step 3 of 4' })).toBeInTheDocument()
    expect(open.getByText('from Not yet')).toBeInTheDocument()
    expect(open.queryByText('You')).toBeNull()
  })
})
