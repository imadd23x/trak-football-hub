/**
 * TRAK-1076 (Player reports 3/12, index TRAK-1073): on a phone a report is the story of its chapters, opening on
 * Overview: the real period, "Your game, Lamine.", his jersey with the roster's number and one takeaway the report
 * supports. Start my story, the next chapter's name, Back, the chapter menu, taps, swipes and the arrow keys turn it;
 * a swipe from a control or mostly up or down doesn't. The last chapter has Full report and See my card. Footballers'
 * names, synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { wasOpened } from '@/lib/games/news'
import type { PlayerReport, ReportAssessment } from '@/lib/player-report'

const rated = (day: string, scores: Partial<ReportAssessment> & { all: number }): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: scores.all, tactical: scores.all, attitude: scores.all, technical: scores.all, physical: scores.all, coachability: scores.all, ...scores })
const OCT = rated('2026-10-25', { all: 5 })
// Work rate up to Good, Physical down to Developing; overall Good-ish.
const NOV = rated('2026-11-29', { all: 8, physical: 3 })
const report = (): PlayerReport => ({
  squad_player_id: 'sq-1076', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-25',
  report_day: '2026-11-29', last_report_day: '2026-10-25', before_season: null, assessments: [OCT, NOV],
  matches: [
    { event_id: 'm1', day: '2026-11-08', opponent: 'Palm City', home_away: 'away', our_score: 0, their_score: 1, job: 'Hold the left', played: true, did_job: 'yes', against_expectation: 'met' },
    { event_id: 'm2', day: '2026-11-22', opponent: 'Marina United', home_away: 'away', our_score: 2, their_score: 2, job: 'Press', played: true, did_job: 'partly', against_expectation: 'met' },
  ],
  objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' }],
  trainings: { attended: 11, total: 12 },
})

let me = { id: '' }
let n = 0
const setUp = (note: string) => server.use(table('report_for_player', [
  { evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note, report: report() },
]))
beforeEach(() => {
  me = { id: `player-1076-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1076', coach_user_id: 'coach-1076', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1076', squad_player_id: 'sq-1076' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1076', full_name: 'Xabi Alonso' }]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
  setUp('You have made the right wing yours this month.')
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
const ticks = async () => within(await dialog()).findByRole('list', { name: /^Step \d of \d$/ }, { timeout: 8000 })
const at = async () => within(await dialog()).getByTestId('story-body').getAttribute('data-chapter')
const swipe = (el: Element, from: [number, number], to: [number, number]) => {
  fireEvent.touchStart(el, { touches: [{ clientX: from[0], clientY: from[1] }] })
  fireEvent.touchEnd(el, { changedTouches: [{ clientX: to[0], clientY: to[1] }] })
}

describe('TRAK-1076: the phone story opens on Overview', () => {
  it('shows the period, his name, his jersey and a takeaway the report supports, and marks it read', async () => {
    renderApp('/player/development/reports/ev-nov')
    expect(await ticks()).toHaveAccessibleName('Step 1 of 6')
    const pop = await dialog()
    const cover = (await within(pop).findByRole('heading', { name: 'Your game, Lamine.', level: 2 })).closest('section')!
    expect(cover).toHaveTextContent('Report period 25 Oct to 29 Nov')
    expect(cover).toHaveTextContent('Up from Steady in October')
    await waitFor(() => expect(cover.querySelector('[data-shirt]')?.textContent).toBe('19'))
    expect(cover.querySelector('[data-surname]')?.textContent).toBe('YAMAL')
    expect(within(pop).getByRole('button', { name: /Start my story/ })).toBeInTheDocument()
    expect(within(pop).queryByRole('button', { name: 'Back' })).toBeNull()
    await waitFor(() => expect(wasOpened(me.id, me.id, 'report', 'ev-nov', '2026-11-30T09:00:00Z')).toBe(true))
  }, 20_000)
})

describe('TRAK-1076: turning the chapters', () => {
  it('Start my story, the next chapter by name, Back, the arrow keys and the chapter menu', async () => {
    const user = userEvent.setup()
    renderApp('/player/development/reports/ev-nov')
    await ticks()
    const pop = await dialog()
    await user.click(within(pop).getByRole('button', { name: /Start my story/ }))
    expect(await at()).toBe('progress')
    expect(within(pop).getByRole('heading', { name: 'Work rate' })).toBeInTheDocument()
    await user.click(within(pop).getByRole('button', { name: /^Matchdays/ }))
    expect(await at()).toBe('matchdays')
    expect(within(pop).getByRole('heading', { level: 3, name: 'Palm City' })).toBeInTheDocument()
    await user.click(within(pop).getByRole('button', { name: 'Back' }))
    expect(await at()).toBe('progress')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await at()).toBe('training')

    await user.click(within(pop).getByRole('button', { name: /Training · 4 of 6/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Coach’s note' }))
    expect(await at()).toBe('coach')
    expect(within(await dialog()).getByText('You have made the right wing yours this month.')).toBeInTheDocument()
  }, 20_000)

  it('a sideways swipe turns it; one from a control, a short one or one mostly up or down does not', async () => {
    server.use(rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)))
    renderApp('/player/development/reports/ev-nov')
    await ticks()
    const body = within(await dialog()).getByTestId('story-body')
    swipe(body, [300, 200], [100, 210])
    expect(await at()).toBe('progress')
    swipe(body, [100, 200], [300, 190])
    expect(await at()).toBe('overview')
    swipe(body, [300, 100], [240, 400])
    swipe(body, [300, 200], [280, 200])
    expect(await at()).toBe('overview')
    // From a control inside the chapter (idp's progress chart has a tab per area): it stays.
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await at()).toBe('progress')
    const tab = await within(body).findByRole('tab', { name: /Technical/ })
    swipe(tab, [300, 200], [100, 200])
    expect(await at()).toBe('progress')
  }, 20_000)

  it('ends on Up next with Full report and See my card; no message, no Coach’s note', async () => {
    setUp('  ')
    renderApp('/player/development/reports/ev-nov')
    expect(await ticks()).toHaveAccessibleName('Step 1 of 5')
    for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await at()).toBe('next')
    const pop = await dialog()
    expect(within(pop).getByText('That’s your report. Read it in full or see your card.')).toBeInTheDocument()
    expect(within(pop).getByRole('button', { name: 'Full report' })).toBeInTheDocument()
    expect(within(pop).getByRole('button', { name: 'See my card' })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await at()).toBe('next')
    expect(within(pop).queryByText('You have made the right wing yours this month.')).toBeNull()
  }, 20_000)
})
