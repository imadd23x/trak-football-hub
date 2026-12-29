/**
 * TRAK-1078 (Player reports 5/12, index TRAK-1073): the story's Progress answers "What's changing in my game?", one
 * area at a time. Selecting an area's tile changes the area's name, what its recorded word did and the season's chart
 * together; a first result, no change and a setback each read constructively, never as a reading of the score; the
 * tiles' arrow keys, a tap and a swipe on the chart stay in the chapter; on a laptop the area is the headline. A
 * four-area report: Technical up, Tactical the same, Physical down, Attitude not rated last time. Footballers' names,
 * synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import type { PlayerReport, ReportAssessment } from '@/lib/player-report'

const four = (day: string, v: Partial<ReportAssessment>): ReportAssessment => ({ id: `a-${day}`, day, scale: 'bands',
  work_rate: null, coachability: null, technical: 5, tactical: 5, physical: 5, attitude: 5, ...v })
const report = (): PlayerReport => ({
  squad_player_id: 'sq-1078', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29'], before_season: null,
  assessments: [four('2026-10-20', { technical: 5, tactical: 5, physical: 7, attitude: null }), four('2026-11-27', { technical: 7, tactical: 6, physical: 3, attitude: 8 })],
  matches: [], objectives: [], trainings: { attended: 0, total: 0 }, scale: 'bands',
})

beforeEach(() => {
  const me = { id: `player-1078-${Math.random()}` }
  signInAs(me)
  server.use(
    table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: '', report: report() }]),
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1078', coach_user_id: 'coach-1078', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1078', squad_player_id: 'sq-1078' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1078', full_name: 'Xabi Alonso' }]),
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
async function openProgress() {
  renderApp('/player/development/reports/ev-nov')
  const pop = await dialog()
  fireEvent.click(await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
  expect(await at()).toBe('progress')
  return within(pop).getByRole('heading', { level: 2, name: 'Technical' }).closest('section')!
}

describe('TRAK-1078: one area of progress at a time', () => {
  it('selecting an area changes its name, what changed and the chart together, in the words recorded', async () => {
    const user = userEvent.setup()
    const progress = await openProgress()
    const show = within(progress)
    expect(show.getByText('Moved up')).toBeInTheDocument()
    expect(show.getByText('25 Oct: Steady. Now: Good.')).toBeInTheDocument()
    expect(show.getByRole('heading', { name: 'Technical progress' })).toBeInTheDocument()
    expect(show.getByRole('img', { name: /season so far/ })).toHaveAccessibleName('Technical, season so far: 25 Oct Steady, 29 Nov Good')
    // Each tile says its way in words as well as with its arrow.
    expect(show.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
      'TechnicalUp from SteadyGood', 'TacticalSame band as the last reportSteady', 'PhysicalDown from GoodDeveloping', 'AttitudeGood',
    ])

    // A setback: what was recorded, then a next step, never a judgement.
    await user.click(show.getByRole('tab', { name: /^Physical/ }))
    expect(show.getByRole('tab', { name: /^Physical/ })).toHaveAttribute('aria-selected', 'true')
    expect(show.getByRole('heading', { level: 2, name: 'Physical' })).toBeInTheDocument()
    expect(show.getByText('Moved down')).toBeInTheDocument()
    expect(show.getByText('25 Oct: Good. Now: Developing.')).toBeInTheDocument()
    expect(show.getByText('Ask your coach what will help next.')).toBeInTheDocument()
    expect(show.getByRole('heading', { name: 'Physical progress' })).toBeInTheDocument()
    expect(show.getByRole('img', { name: /season so far/ })).toHaveAccessibleName('Physical, season so far: 25 Oct Good, 29 Nov Developing')

    // No change.
    await user.click(show.getByRole('tab', { name: /^Tactical/ }))
    expect(show.getByText('No change')).toBeInTheDocument()
    expect(show.getByText('25 Oct and now: Steady. Keeping your level counts too.')).toBeInTheDocument()

    // Not rated last time: a first result, not a fall.
    await user.click(show.getByRole('tab', { name: /^Attitude/ }))
    expect(show.getByText('First result')).toBeInTheDocument()
    expect(show.getByText('Good. Each report from here adds a point to your chart.')).toBeInTheDocument()
    expect(show.queryByText('Moved down')).toBeNull()
  })

  it("the tiles' arrow keys, a tap and a swipe on the chart stay in Progress", async () => {
    const progress = await openProgress()
    const show = within(progress)
    const technical = show.getByRole('tab', { name: /^Technical/ })
    technical.focus()
    fireEvent.keyDown(technical, { key: 'ArrowRight' })
    expect(show.getByRole('tab', { name: /^Tactical/ })).toHaveAttribute('aria-selected', 'true')
    expect(show.getByRole('heading', { level: 2, name: 'Tactical' })).toBeInTheDocument()
    expect(await at()).toBe('progress')

    const chart = show.getByRole('img', { name: /season so far/ })
    fireEvent.touchStart(chart, { touches: [{ clientX: 300, clientY: 100 }] })
    fireEvent.touchEnd(chart, { changedTouches: [{ clientX: 60, clientY: 104 }] })
    fireEvent.click(chart, { clientX: 300 })
    expect(await at()).toBe('progress')
    expect(show.getByRole('heading', { level: 2, name: 'Tactical' })).toBeInTheDocument()
  })

  it('on a laptop the area is the headline beside the chart, and follows the tile selected', async () => {
    const off = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: /min-width: (1024|768)px/.test(query) && !/max-width/.test(query), media: query, onchange: null, dispatchEvent: () => true,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
    })) as unknown as typeof window.matchMedia
    try {
      const user = userEvent.setup()
      renderApp('/player/development/reports/ev-nov')
      await user.click(await screen.findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
      expect(screen.getByRole('heading', { level: 2, name: 'Technical' })).toHaveAttribute('id', 'story-lead')
      await act(async () => { await user.click(screen.getByRole('tab', { name: /^Physical/ })) })
      expect(screen.getByRole('heading', { level: 2, name: 'Physical' })).toHaveAttribute('id', 'story-lead')
      // The story's next step sits under the headline, beside the chart.
      const lead = screen.getByRole('heading', { level: 2, name: 'Physical' }).closest('section')!
      expect(within(lead).getByRole('button', { name: 'Back' })).toBeInTheDocument()
    } finally { window.matchMedia = off }
  })
})
