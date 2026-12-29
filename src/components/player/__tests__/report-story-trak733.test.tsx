/**
 * TRAK-733 (Player look 10/15, index TRAK-723): with player_frame on, a report on a phone is a story
 * of steps in its pop-up: Your level (the band in kit lettering on the "you" colour, the change, five steps, who and
 * when), Your game (the six parts, Moved up and Moved down), What you did (the counts, the objectives as paths), From
 * your coach (name and message; TRAK-764: Full report and See my card, × closes, over the whole screen). A tap on the right half goes on, on the left back; the arrow
 * keys and the Back and Next buttons too; ticks across the top; it always opens on step 1 and marks the report read.
 * No message: three steps. Footballers' names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { wasOpened } from '@/lib/games/news'
import { stepAfter, storySteps, type PlayerReport, type ReportAssessment } from '@/lib/player-report'

const rated = (day: string, scores: Partial<ReportAssessment> & { all: number }): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: scores.all, tactical: scores.all, attitude: scores.all, technical: scores.all, physical: scores.all, coachability: scores.all, ...scores })
const OCT = rated('2026-10-25', { all: 5 })
// Work rate up to Good, Physical down to Developing; overall Good-ish.
const NOV = rated('2026-11-29', { all: 8, physical: 3 })
const report = (): PlayerReport => ({
  squad_player_id: 'sq-733', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-25',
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
  me = { id: `player-733-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-733', coach_user_id: 'coach-733', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-733', squad_player_id: 'sq-733' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-733', full_name: 'Xabi Alonso' }]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
  )
  setUp('You have made the right wing yours this month.')
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
const ticks = async () => within(await dialog()).findByRole('list', { name: /^Step \d of \d$/ }, { timeout: 8000 })
const heading = async (name: string) => within(await dialog()).findByRole('heading', { name, level: 2 }, { timeout: 8000 })

describe('TRAK-733: the story\'s steps', () => {
  it('four with a message, three without; on and back stay within them', () => {
    expect(storySteps('Well done')).toEqual(['level', 'game', 'did', 'coach'])
    expect(storySteps('  ')).toEqual(['level', 'game', 'did'])
    expect([stepAfter(0, 1, 4), stepAfter(3, 1, 4), stepAfter(0, -1, 4), stepAfter(2, -1, 3)]).toEqual([1, 3, 0, 1])
  })
})

describe('TRAK-733: a report as a story on a phone', () => {
  // TRAK-1076: the story is chapters now: Overview, then Progress (Your level and Your game), Matchdays, Training (What
  // you did), Coach's note and Up next, which has Full report and See my card.
  it('opens on Overview and marks it read; Start my story, a right tap and the arrow key go on; a left tap and Back go back', async () => {
    renderApp('/player/development/reports/ev-nov')
    expect(await ticks()).toHaveAccessibleName('Step 1 of 6')
    expect(await heading('Your game, Lamine.')).toBeInTheDocument()
    await waitFor(() => expect(wasOpened(me.id, me.id, 'report', 'ev-nov', '2026-11-30T09:00:00Z')).toBe(true))

    const pop = await dialog()
    fireEvent.click(within(pop).getByRole('button', { name: 'Start my story' }))
    const level = (await heading('Your level')).closest('section')!
    expect(level).toHaveClass('bg-you')
    expect(within(level).getByText('Good')).toHaveClass('font-kit')
    expect(within(level).getByText('Up from Steady in October')).toBeInTheDocument()
    const game = (await heading('Your game')).closest('section')!
    expect(within(game).getByRole('img', { name: 'Work Rate: Good, up' })).toBeInTheDocument()
    expect(within(game).getByText('Moved up').parentElement).toHaveTextContent('Moved upWork RateTacticalAttitudeTechnicalCoachability')
    expect(within(game).getByText('Moved down').parentElement).toHaveTextContent('Moved downPhysical')

    // A tap on the right half goes on.
    const body = within(pop).getByTestId('story-body')
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 400, top: 0, height: 600, right: 400, bottom: 600, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.click(body, { clientX: 300 })
    expect(await heading('Matchdays')).toBeInTheDocument()
    fireEvent.click(body, { clientX: 300 })
    const did = (await heading('What you did')).closest('section')!
    expect(within(did).getByText('Match jobs done').parentElement).toHaveTextContent('1of 2')
    expect(within(did).getByText('Trainings attended').parentElement).toHaveTextContent('11of 12')
    expect(within(did).getByRole('img', { name: /^Scan before you receive: On track/ })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await heading('From your coach')).toBeInTheDocument()
    expect(within(pop).getByText('You have made the right wing yours this month.')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await within(pop).findByRole('button', { name: 'See my card' })).toBeInTheDocument()
    expect(within(pop).getByRole('button', { name: 'Full report' })).toBeInTheDocument()
    expect(within(pop).queryByRole('button', { name: 'Done' })).toBeNull()
    expect(await ticks()).toHaveAccessibleName('Step 6 of 6')

    // A tap on the left half goes back; so does Back, and the arrow key.
    fireEvent.click(body, { clientX: 100 })
    expect(await heading('From your coach')).toBeInTheDocument()
    fireEvent.click(within(pop).getByRole('button', { name: 'Back' }))
    expect(await heading('What you did')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(await heading('Matchdays')).toBeInTheDocument()
  }, 20_000)

  it('TRAK-764: fills the screen, no sheet; × closes the story', async () => {
    renderApp('/player/development/reports/ev-nov')
    await ticks()
    const pop = await dialog()
    expect(pop).toHaveAttribute('data-story-screen')
    expect(pop).toHaveClass('fixed', 'inset-0')
    fireEvent.click(within(pop).getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }, 20_000)

  it('no coach\'s message: five chapters, no Coach\'s note, Up next last with Full report and See my card', async () => {
    setUp('')
    renderApp('/player/development/reports/ev-nov')
    expect(await ticks()).toHaveAccessibleName('Step 1 of 5')
    for (let i = 0; i < 3; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await heading('What you did')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await ticks()).toHaveAccessibleName('Step 5 of 5')
    const pop = await dialog()
    expect(within(pop).getByRole('button', { name: 'Full report' })).toBeInTheDocument()
    expect(within(pop).getByRole('button', { name: 'See my card' })).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await ticks()).toHaveAccessibleName('Step 5 of 5')
    expect(within(pop).queryByRole('heading', { name: 'From your coach' })).toBeNull()
  }, 20_000)
})
