/**
 * TRAK-1079 (Player reports 6/12, index TRAK-1073): the story's Matchdays answers "What was my job and how did it go?",
 * one match at a time. The period's matches, in the order sent, are tabs; the one selected shows its ticket (the team's
 * result) and, apart from it, the player's own part. A played win, a scoreless draw, a score not recorded and a match he
 * didn't play, against the records sent; a repeated opponent and a long name; the tabs' arrow keys, a tap and a swipe
 * stay in the chapter; one match needs no tabs; a copy without jobs shows none. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import type { PlayerReport, ReportMatch } from '@/lib/player-report'

const LONG = 'Atlético Ciudad del Puerto Deportivo Juvenil U16'
const MATCHES: ReportMatch[] = [
  { event_id: 'm1', day: '2026-11-01', opponent: 'Palm City', home_away: 'home', our_score: 2, their_score: 1, job: 'Hold the left', played: true, did_job: 'yes', against_expectation: 'above' },
  { event_id: 'm2', day: '2026-11-08', opponent: 'Marina United', home_away: 'away', our_score: 0, their_score: 0, job: 'Press their back three', played: true, did_job: 'partly', against_expectation: 'met' },
  { event_id: 'm3', day: '2026-11-15', opponent: 'Palm City', home_away: null, our_score: 1, their_score: null, job: '', played: true, did_job: null, against_expectation: 'below' },
  { event_id: 'm4', day: '2026-11-22', opponent: LONG, home_away: 'away', our_score: 3, their_score: 3, job: 'Hold the left', played: false, did_job: null, against_expectation: null },
]
const report = (matches: unknown[]): PlayerReport => ({
  squad_player_id: 'sq-1079', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29'], before_season: null,
  assessments: [{ id: 'a', day: '2026-11-27', scale: 'bands', work_rate: null, coachability: null, technical: 7, tactical: 6, physical: 5, attitude: 8 }],
  matches: matches as ReportMatch[], objectives: [], trainings: { attended: 0, total: 0 }, scale: 'bands',
})

beforeEach(() => {
  const me = { id: `player-1079-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1079', coach_user_id: 'coach-1079', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1079', squad_player_id: 'sq-1079' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1079', full_name: 'Xabi Alonso' }]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
const at = async () => within(await dialog()).getByTestId('story-body').getAttribute('data-chapter')
async function openMatchdays(matches: unknown[] = MATCHES) {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: '', report: report(matches) }]))
  const user = userEvent.setup()
  renderApp('/player/development/reports/ev-nov')
  const pop = await dialog()
  await user.click(await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
  await user.click(within(pop).getByRole('button', { name: /^Matchdays/ }))
  expect(await at()).toBe('matchdays')
  return { user, show: within(pop.querySelector<HTMLElement>('[data-story="matchdays"]')!) }
}

describe('TRAK-1079: one match at a time, as a ticket', () => {
  it('each match selected shows its own ticket and part together, as recorded', async () => {
    const { user, show } = await openMatchdays()
    const tabs = show.getAllByRole('tab')
    // In the order sent; a repeated opponent told apart by its date.
    expect(tabs.map(tab => tab.getAttribute('aria-label')))
      .toEqual(['1 Nov, v Palm City', '8 Nov, at Marina United', '15 Nov, v Palm City', `22 Nov, at ${LONG}`])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    const ticket = () => within(show.getByRole('tabpanel'))

    // A played win.
    expect(ticket().getByRole('heading', { level: 3, name: 'Palm City' })).toBeInTheDocument()
    expect(ticket().getByText('Home')).toBeInTheDocument()
    expect(ticket().getByText('2–1')).toBeInTheDocument()
    expect(ticket().getByText('Won')).toBeInTheDocument()
    expect(ticket().getByText('Hold the left')).toBeInTheDocument()
    expect(ticket().getByText('You did your job')).toBeInTheDocument()
    expect(ticket().getByText('Above')).toBeInTheDocument()

    // A scoreless draw is a score, 0–0, not an unknown one.
    await user.click(tabs[1]!)
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(ticket().getByRole('heading', { level: 3, name: 'Marina United' })).toBeInTheDocument()
    expect(ticket().getByText('Away')).toBeInTheDocument()
    expect(ticket().getByText('0–0')).toBeInTheDocument()
    expect(ticket().getByText('Drew')).toBeInTheDocument()
    expect(ticket().getByText('Press their back three')).toBeInTheDocument()
    expect(ticket().getByText('You did part of your job')).toBeInTheDocument()
    expect(ticket().getByText('Met')).toBeInTheDocument()
    expect(ticket().queryByText('Hold the left')).toBeNull()

    // The same opponent again; one score missing stays unknown: no 0, no result. No venue sent, none shown.
    await user.click(tabs[2]!)
    expect(ticket().getByText('Score not recorded')).toBeInTheDocument()
    expect(ticket().queryByText(/–/)).toBeNull()
    expect(ticket().queryByText(/^(Won|Drew|Lost)$/)).toBeNull()
    expect(ticket().queryByText(/^(Home|Away)$/)).toBeNull()
    expect(ticket().getByText('No job given')).toBeInTheDocument()
    expect(ticket().getByText('Below')).toBeInTheDocument()

    // Didn't play: the team's result stands apart, and he has no job verdict or evaluation for it.
    await user.click(tabs[3]!)
    expect(ticket().getByRole('heading', { level: 3, name: LONG })).toBeInTheDocument()
    expect(ticket().getByText('3–3')).toBeInTheDocument()
    expect(ticket().getByText("You didn't play")).toBeInTheDocument()
    expect(ticket().getByText('No evaluation for you in this match.')).toBeInTheDocument()
    expect(ticket().queryByText('Your job')).toBeNull()
    expect(ticket().queryByText('Against what we expected')).toBeNull()
  })

  it("the tabs' arrow keys, a tap and a swipe across them stay in Matchdays", async () => {
    const { show } = await openMatchdays()
    const tabs = show.getAllByRole('tab')
    tabs[0]!.focus()
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' })
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveFocus()
    fireEvent.keyDown(tabs[1]!, { key: 'End' })
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tabs[3]!, { key: 'Home' })
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowLeft' })
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true')
    expect(await at()).toBe('matchdays')

    const list = show.getByRole('tablist')
    fireEvent.touchStart(list, { touches: [{ clientX: 300, clientY: 100 }] })
    fireEvent.touchEnd(list, { changedTouches: [{ clientX: 60, clientY: 104 }] })
    fireEvent.click(list, { clientX: 300 })
    fireEvent.click(tabs[2]!, { clientX: 300 })
    expect(await at()).toBe('matchdays')
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
  })

  it('one match needs no tabs; a copy without jobs shows no job or job verdict', async () => {
    const { job: _job, did_job: _did, ...noJobs } = MATCHES[0]!
    const { show } = await openMatchdays([noJobs])
    expect(show.queryByRole('tablist')).toBeNull()
    expect(show.getByRole('heading', { level: 3, name: 'Palm City' })).toBeInTheDocument()
    expect(show.getByText('2–1')).toBeInTheDocument()
    expect(show.queryByText('Your job')).toBeNull()
    expect(show.queryByText('You did your job')).toBeNull()
    expect(show.getByText('Above')).toBeInTheDocument()
  })
})
