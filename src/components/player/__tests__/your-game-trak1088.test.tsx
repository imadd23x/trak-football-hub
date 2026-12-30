/**
 * TRAK-1088 (Imad, 29 Dec, "Your game, One card"): My card's Your game and Latest assessment are one card. A line of
 * days (the report, the coach's update since, the next report) says whose bars are showing; it opens on the newest, and
 * each day shows what moved since the report before it. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, rpc, rpcRows, table } from '../../../../tests/msw/supabase'
import { wasOpened } from '@/lib/games/news'

type Scores = [technical: number, tactical: number, physical: number, attitude: number]
const four = ([technical, tactical, physical, attitude]: Scores, scale = 'bands') => ({ technical, tactical, physical, attitude, work_rate: null, coachability: null, scale })
const six = (score: number) => ({ technical: score, tactical: score, physical: score, attitude: score, work_rate: score, coachability: score })
const report = (day: string, last: string | null, rated: Record<string, object>) => ({ evaluation_id: `ev-${day}`, sent_at: `${day}T18:00:00Z`, note: '', report: {
  squad_player_id: 'sq-1088', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-08-01', period_from: last ?? '2026-08-01', report_day: day,
  last_report_day: last, before_season: null, assessments: Object.entries(rated).map(([on, row]) => ({ id: on, day: on, ...row })), matches: [], objectives: [], trainings: { attended: 0, total: 0 } } })
// Technical went from Steady to Good at the report, Tactical from Developing to Steady at the update after it.
const REPORT = report('2026-12-02', '2026-11-04', { '2026-11-04': four([5, 4, 7, 7]), '2026-12-02': four([7, 4, 7, 7]) })
const UPDATE = { id: 'as-1088', ...four([7, 5, 7, 7]), published_at: '2026-12-15T14:46:00Z', coach_name_snapshot: 'Xavi Hernández' }
const PLAN = { squad_player_id: 'sq-1088', squad: 'U16', coach_name: 'Xavi Hernández', time_zone: 'UTC', starts_on: '2026-08-01', ends_on: '2027-05-19', eval_every: '4w',
  eval_day: null, last_evaluation_on: '2026-12-02', position: 'Midfielder', also_plays: [], roles: [], season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z' }

let me = { id: '' }
let n = 0
interface World { reports?: object[]; update?: object | null; message?: string; plan?: object | null; updateFails?: boolean; reportsFail?: boolean }
function backend({ reports = [REPORT], update = UPDATE, message, plan = PLAN, updateFails = false, reportsFail = false }: World = {}) {
  const down = () => HttpResponse.json({ message: 'down' }, { status: 500 })
  const world = { updateFails, reportsFail }
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]), table('player_details', [{ shirt_number: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1088', coach_user_id: 'coach-1088', age_group: 'U16', status: 'active', shirt_number: 8 }]),
    table('recognition_awards', []), table('matches', []), table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    rpcRows('matches_for_player', []), rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpc('my_tasks', () => []), rpc('my_locked_reports', () => []), rpc('family_training_history', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(String(p_feature))),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]), rpc('season_plan_for_player', () => plan ? [plan] : []),
    table('coach_shared_feedback', message ? [{ body: message }] : []),
    http.get(`${SUPABASE_URL}/rest/v1/report_for_player`, () => world.reportsFail ? down() : HttpResponse.json(reports)),
    http.get(`${SUPABASE_URL}/rest/v1/coach_assessments`, ({ request }) => new URL(request.url).searchParams.get('evaluation_id') !== 'is.null' ? HttpResponse.json([])
      : world.updateFails ? down() : HttpResponse.json(update ? [update] : [])),
  )
  return world
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-21T09:00:00Z') })
  me = { id: `player-1088-${++n}` }; signInAs(me)
})
afterEach(() => { cleanup(); vi.useRealTimers(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const yourGame = () => screen.findByRole('region', { name: 'Your game' }, { timeout: 8000 })
const days = (game: HTMLElement) => within(within(game).getByRole('list')).getAllByRole('listitem').map(day => day.textContent)
const bars = (game: HTMLElement) => within(game).getAllByRole('img').map(bar => bar.getAttribute('aria-label'))
const shown = (game: HTMLElement) => within(game).getByRole('button', { pressed: true }).textContent

describe('TRAK-1088: Your game is one card', () => {
  it("opens on the coach's update: the three days, what moved since the report, the message; no Latest assessment", async () => {
    backend({ message: 'Great first touch today.\nKeep scanning.' })
    renderApp('/player/card')
    const game = await yourGame()
    expect(days(game)).toEqual(['Report2 Dec', "Coach's update15 Dec", 'Next report30 Dec'])
    expect(shown(game)).toBe("Coach's update15 Dec")
    // The next report isn't there to open yet.
    expect(within(game).getAllByRole('button')).toHaveLength(2)
    expect(bars(game)).toEqual(['Technical: Good', 'Tactical: Steady, up from Developing', 'Physical: Good', 'Attitude: Good'])
    expect(game).toHaveTextContent('Great first touch today. Keep scanning.')
    expect(within(game).queryByRole('link')).toBeNull()
    expect(game).not.toHaveTextContent(/\d\/10|\b[0-9]\b(?! Dec)/)
    expect(screen.queryByRole('region', { name: 'Latest assessment' })).toBeNull()
  }, 20_000)

  it("Report: the report day's bars, what moved since the report before it, and Open the report", async () => {
    backend({ message: 'Great first touch today.' })
    renderApp('/player/card')
    const game = await yourGame()
    await userEvent.click(within(game).getByRole('button', { name: /^Report/ }))
    expect(shown(game)).toBe('Report2 Dec')
    expect(bars(game)).toEqual(['Technical: Good, up from Steady', 'Tactical: Developing', 'Physical: Good', 'Attitude: Good'])
    expect(within(game).getByRole('link', { name: 'Open the report' })).toHaveAttribute('href', '/player/development/reports/ev-2026-12-02')
    expect(game).not.toHaveTextContent('Great first touch today.')
    await userEvent.click(within(game).getByRole('button', { name: /^Coach's update/ }))
    expect(bars(game)[1]).toBe('Tactical: Steady, up from Developing')
  }, 20_000)

  it('no update since the report: Report and Next report, open on the report', async () => {
    // Older than the report, so the report has replaced it.
    backend({ update: { ...UPDATE, published_at: '2026-12-01T10:00:00Z' } })
    renderApp('/player/card')
    const game = await yourGame()
    expect(days(game)).toEqual(['Report2 Dec', 'Next report30 Dec'])
    expect(shown(game)).toBe('Report2 Dec')
    expect(within(game).getByRole('link', { name: 'Open the report' })).toBeInTheDocument()
  }, 20_000)

  it('no day for the next report: the line ends at the newest', async () => {
    backend({ plan: null })
    renderApp('/player/card')
    expect(days(await yourGame())).toEqual(['Report2 Dec', "Coach's update15 Dec"])
  }, 20_000)

  it('an update before the first report: nothing to compare it with', async () => {
    backend({ reports: [] })
    renderApp('/player/card')
    const game = await yourGame()
    expect(days(game)).toEqual(["Coach's update15 Dec", 'Next report30 Dec'])
    expect(bars(game)).toEqual(['Technical: Good', 'Tactical: Steady', 'Physical: Good', 'Attitude: Good'])
  }, 20_000)

  it('neither yet: no card', async () => {
    backend({ reports: [], update: null })
    renderApp('/player/card')
    await screen.findByRole('region', { name: 'My card' }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: 'Your game' })).toBeNull()
  }, 20_000)

  it('six areas, then four: only the areas both have are compared', async () => {
    backend({ reports: [report('2026-12-02', null, { '2026-12-02': six(5) })] })
    renderApp('/player/card')
    const game = await yourGame()
    expect(bars(game)).toEqual(['Technical: Good, up from Steady', 'Tactical: Steady', 'Physical: Good, up from Steady', 'Attitude: Good, up from Steady'])
    await userEvent.click(within(game).getByRole('button', { name: /^Report/ }))
    expect(bars(game)).toHaveLength(6)
  }, 20_000)

  it('U12 and under: three stages, compared with stages and never with bands', async () => {
    backend({ reports: [report('2026-12-02', '2026-11-04', { '2026-11-04': four([5, 5, 5, 5]), '2026-12-02': four([0, 1, 2, 1], 'stages') })],
      update: { ...UPDATE, ...four([1, 1, 2, 0], 'stages') } })
    renderApp('/player/card')
    const game = await yourGame()
    expect(bars(game)).toEqual(['Technical: Emerging, up from Exploring', 'Tactical: Emerging', 'Physical: Consistent', 'Attitude: Exploring, down from Emerging'])
    expect(within(game).getAllByRole('img')[0].querySelectorAll('[data-step]')).toHaveLength(3)
    await userEvent.click(within(game).getByRole('button', { name: /^Report/ }))
    expect(bars(game)).toEqual(['Technical: Exploring', 'Tactical: Emerging', 'Physical: Consistent', 'Attitude: Emerging'])
  }, 20_000)

  it("Home's Your new assessment lands on the card, and seeing it there marks it opened", async () => {
    backend()
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = function (this: Element) { scrolled(this.id) }
    renderApp('/player/card#assessment')
    expect(await yourGame()).toHaveAttribute('id', 'assessment')
    await waitFor(() => expect(scrolled).toHaveBeenCalledWith('assessment'))
    expect(wasOpened(me.id, me.id, 'evaluation', 'as-1088', UPDATE.published_at)).toBe(true)
  }, 20_000)

  it('the update fails to load: the report stays, and Retry reads the update', async () => {
    const world = backend({ updateFails: true })
    renderApp('/player/card')
    const game = await yourGame()
    const retry = await within(game).findByRole('button', { name: /Retry/ }, { timeout: 8000 })
    expect(game).toHaveTextContent(/your latest assessment/)
    expect(days(game)).toEqual(['Report2 Dec', 'Next report30 Dec'])
    world.updateFails = false
    await userEvent.click(retry)
    await waitFor(() => expect(days(game)).toHaveLength(3))
    expect(within(game).queryByRole('button', { name: /Retry/ })).toBeNull()
  }, 20_000)

  it('the reports fail to load: Retry reads them, then the card', async () => {
    const world = backend({ reportsFail: true })
    renderApp('/player/card')
    const retry = await screen.findByRole('button', { name: /Retry/ }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: 'Your game' })).toBeNull()
    world.reportsFail = false
    await userEvent.click(retry)
    expect(days(await yourGame())).toHaveLength(3)
  }, 20_000)
})
