/**
 * TRAK-1083 (Player reports 10/12, index TRAK-1073): in Up next the player may select one of the next objectives to
 * work on first, and a second selection replaces it. See my card opens this report's card over the story: its period,
 * Latest report or Earlier report, the surname and number (TRAK-1106), the level this report gave and that focus; from it the full report or
 * the regular My card. Close goes back to the same chapter. The choice is this session's: one for each account, report
 * and sending, and nothing is written. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import type { PlayerReport } from '@/lib/player-report'
import { forgetFocuses, useReportFocus } from '@/lib/report-focus'

const ratings = (n: number) => ({ work_rate: n, technical: n, physical: n, coachability: n, attitude: n, tactical: n })
const report = (over: Partial<PlayerReport> = {}): PlayerReport => ({
  squad_player_id: 'sq-1083', player_name: 'Lamine Yamal', squad: 'U16 Blue', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29', '2027-01-10'], before_season: null,
  assessments: [{ id: 'a-nov', day: '2026-11-20', ...ratings(8) }], matches: [], trainings: { attended: 9, total: 12 }, scale: 'bands',
  objectives: [{ id: 'o1', title: 'Play through the middle', at_last_report: 'not_yet', now: 'on_track', source: 'coach', player_word: null }],
  next_period: { from: '2026-11-30', to: '2027-01-10' },
  next_objectives: [{ id: 'o1', title: 'Play through the middle', source: 'coach' }, { id: 'o9', title: 'Win the first header', source: 'player' }],
  homework: [], last_homework: [],
  ...over,
})
const NOV = { evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: '', report: report() }
const OCT = { evaluation_id: 'ev-oct', sent_at: '2026-10-26T09:00:00Z', note: '', report: report({
  period_from: '2026-09-28', report_day: '2026-10-25', last_report_day: null, assessments: [{ id: 'a-oct', day: '2026-10-20', ...ratings(5) }],
  objectives: [], next_period: { from: '2026-10-26', to: '2026-11-29' },
  next_objectives: [{ id: 'o1', title: 'Play through the middle', source: 'coach' }, { id: 'o5', title: 'Scan before you receive', source: 'coach' }],
}) }

let writes: string[] = []
const log = ({ request }: { request: Request }) => {
  // A write is anything but a read: rpc reads are POSTs too, so they don't count.
  if (request.method !== 'GET' && !request.url.includes('/rpc/')) writes.push(`${request.method} ${new URL(request.url).pathname}`)
}
beforeEach(() => {
  writes = []
  const me = { id: `player-1083-${Math.random()}` }
  signInAs(me)
  server.events.on('request:start', log)
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, () => HttpResponse.json({ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' })),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1083', coach_user_id: 'coach-1083', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, () => new HttpResponse(null, { status: 201 })),
  )
})
afterEach(() => { server.events.removeListener('request:start', log); cleanup(); vi.restoreAllMocks(); localStorage.clear(); forgetFocuses() })

const story = () => screen.findByRole('dialog', { name: /report$/ }, { timeout: 8000 })
const body = async () => within(await story()).getByTestId('story-body')
/** Opens a report and turns to Up next with the arrow key. */
async function upNext(id: string, rows = [NOV, OCT]) {
  server.use(table('report_for_player', rows))
  renderApp(`/player/development/reports/${id}`)
  await within(await story()).findByRole('button', { name: /Start my story/ }, { timeout: 8000 })
  for (let i = 0; i < 8 && (await body()).getAttribute('data-chapter') !== 'next'; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
  await waitFor(async () => expect((await body()).getAttribute('data-chapter')).toBe('next'))
  return within(await story())
}
const objective = (pop: ReturnType<typeof within>, name: string) =>
  within(pop.getByRole('list', { name: 'Next period’s objectives' })).getByRole('button', { name: new RegExp(`^${name}`) })
const card = () => screen.findByRole('dialog', { name: 'My card' })

describe('TRAK-1083: a first focus, on this report’s card', () => {
  it('selects one, a second replaces it; the card shows period, surname and number, level and focus; Close is back on Up next; nothing written', async () => {
    const user = userEvent.setup()
    const pop = await upNext('ev-nov')
    await waitFor(() => expect(writes).toContain('POST /rest/v1/telemetry_events'))
    const before = [...writes]

    expect(pop.getByText('Select one to work on first. It goes on your card.')).toHaveAttribute('aria-live', 'polite')
    for (const name of ['Play through the middle', 'Win the first header']) expect(objective(pop, name)).toHaveAttribute('aria-pressed', 'false')
    await user.click(objective(pop, 'Win the first header'))
    expect(objective(pop, 'Win the first header')).toHaveAttribute('aria-pressed', 'true')
    expect(pop.getByText('Added to your card: Win the first header')).toHaveAttribute('aria-live', 'polite')
    await user.click(objective(pop, 'Play through the middle'))
    expect(objective(pop, 'Play through the middle')).toHaveAttribute('aria-pressed', 'true')
    expect(objective(pop, 'Win the first header')).toHaveAttribute('aria-pressed', 'false')
    expect(pop.getByText('Added to your card: Play through the middle')).toBeInTheDocument()

    const opener = pop.getByRole('button', { name: 'See my card' })
    await user.click(opener)
    const mine = within(await card())
    expect(mine.getByText('Report period 26 Oct to 29 Nov')).toBeInTheDocument()
    expect(mine.getByText('Latest report')).toBeInTheDocument()
    expect(mine.getByText('YAMAL')).toHaveClass('font-kit')
    expect(mine.getByText('19')).toHaveAttribute('data-shirt', '19')
    expect(mine.getByRole('img', { name: 'Level: Good' })).toBeInTheDocument()
    expect(mine.getByText('My next focus').nextElementSibling).toHaveTextContent('Play through the middle')
    // This season's counts are today's, not the period's.
    expect(mine.queryByText('Goals')).toBeNull()
    expect(mine.getByRole('button', { name: 'Full report' })).toBeInTheDocument()
    expect(mine.getByRole('button', { name: 'My current card' })).toBeInTheDocument()

    await user.click(mine.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'My card' })).toBeNull())
    expect((await body()).getAttribute('data-chapter')).toBe('next')
    await waitFor(() => expect(document.activeElement).toBe(opener))
    expect(writes).toEqual(before)
  }, 20_000)

  it('My current card opens the regular My card; Full report opens this report in full', async () => {
    const user = userEvent.setup()
    let pop = await upNext('ev-nov')
    await user.click(pop.getByRole('button', { name: 'See my card' }))
    await user.click(within(await card()).getByRole('button', { name: 'My current card' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/card'))
    cleanup()
    pop = await upNext('ev-nov')
    await user.click(pop.getByRole('button', { name: 'See my card' }))
    await user.click(within(await card()).getByRole('button', { name: 'Full report' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports/ev-nov/full'))
  }, 20_000)

  it('two reports keep their own focus; the earlier one’s card says so, with its own period and level', async () => {
    const user = userEvent.setup()
    const pop = await upNext('ev-nov')
    await user.click(objective(pop, 'Win the first header'))
    await user.click(pop.getByRole('button', { name: 'November report' }))
    await user.click(await screen.findByRole('menuitem', { name: /October report/ }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports/ev-oct'))
    for (let i = 0; i < 8 && (await body()).getAttribute('data-chapter') !== 'next'; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
    const oct = within(await story())
    // Nothing carried over from November's.
    expect(oct.getByText('Select one to work on first. It goes on your card.')).toBeInTheDocument()
    expect(objective(oct, 'Play through the middle')).toHaveAttribute('aria-pressed', 'false')
    await user.click(objective(oct, 'Scan before you receive'))
    await user.click(oct.getByRole('button', { name: 'See my card' }))
    let mine = within(await card())
    expect(mine.getByText('Earlier report')).toBeInTheDocument()
    expect(mine.getByText('Report period 28 Sep to 25 Oct')).toBeInTheDocument()
    expect(mine.getByRole('img', { name: 'Level: Steady' })).toBeInTheDocument()
    expect(mine.getByText('My next focus').nextElementSibling).toHaveTextContent('Scan before you receive')
    await user.click(mine.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'My card' })).toBeNull())

    // Back to November: only its own choice.
    await user.click(oct.getByRole('button', { name: 'October report' }))
    await user.click(await screen.findByRole('menuitem', { name: /November report/ }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports/ev-nov'))
    for (let i = 0; i < 8 && (await body()).getAttribute('data-chapter') !== 'next'; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
    const nov = within(await story())
    expect(objective(nov, 'Win the first header')).toHaveAttribute('aria-pressed', 'true')
    await user.click(nov.getByRole('button', { name: 'See my card' }))
    mine = within(await card())
    expect(mine.getByText('Latest report')).toBeInTheDocument()
    expect(mine.getByText('My next focus').nextElementSibling).toHaveTextContent('Win the first header')
  }, 30_000)

  it('with no next objectives: nothing to select, and the card still opens without a focus', async () => {
    const user = userEvent.setup()
    const pop = await upNext('ev-nov', [{ ...NOV, report: report({ next_objectives: [] }) }])
    expect(pop.queryByText('Select one to work on first. It goes on your card.')).toBeNull()
    await user.click(pop.getByRole('button', { name: 'See my card' }))
    const mine = within(await card())
    expect(mine.getByText('YAMAL')).toHaveClass('font-kit')
    expect(mine.getByText('19')).toHaveAttribute('data-shirt', '19')
    expect(mine.queryByText('My next focus')).toBeNull()
    expect(mine.getByRole('button', { name: 'My current card' })).toBeInTheDocument()
  }, 20_000)
})

describe('TRAK-1083: the choice is this session’s', () => {
  const nov = { evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', report: report() }
  const hook = (userId: string, one: typeof nov) => renderHook(() => useReportFocus(userId, one)).result

  it('one for each account, report and sending; one no longer among the next objectives is none; sign-out forgets all', () => {
    const mine = hook('a', nov)
    act(() => mine.current.select('o9'))
    expect(mine.current.focus?.title).toBe('Win the first header')
    expect(hook('b', nov).current.focus).toBeUndefined()
    expect(hook('a', { ...nov, sent_at: '2026-12-01T09:00:00Z' }).current.focus).toBeUndefined()
    expect(hook('a', { ...nov, evaluation_id: 'ev-oct' }).current.focus).toBeUndefined()
    expect(hook('a', { ...nov, report: report({ next_objectives: [{ id: 'o1', title: 'Play through the middle', source: 'coach' }] }) }).current.focus).toBeUndefined()
    expect(hook('a', nov).current.focus?.id).toBe('o9')
    act(() => forgetFocuses())
    expect(mine.current.focus).toBeUndefined()
  })
})
