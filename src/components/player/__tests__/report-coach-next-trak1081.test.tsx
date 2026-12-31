/**
 * TRAK-1081 (Player reports 8/12, index TRAK-1073): the coach's note on a page of its own, the whole note as sent with
 * its line breaks, under the tactics board, signed with the real coach's name and squad or not at all. Up next answers
 * "What can I try at the next session?" with the next period's real dates, the home practice given (how often, until
 * when, the coach's own steps) and the objectives carried and new; the season's last report, a period with nothing set
 * and a report without idp each finish honestly. Full report, See my card, Replay story and close stay on the shortest
 * report, and Replay story only turns back to Overview. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL, reportCoachName } from '../../../../tests/msw/supabase'
import type { PlayerReport } from '@/lib/player-report'

const NOTE = `${'You read the game early and talk to the players around you. '.repeat(5).trim()}\n\n${'Keep your body open when you receive the ball. '.repeat(7).trim()}`
const STEPS = 'Find a slope.\nSprint up six times.\nWalk back down.'
const report = (over: Partial<PlayerReport> = {}): PlayerReport => ({
  squad_player_id: 'sq-1081', player_name: 'Lamine Yamal', squad: 'U16 Blue', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29', '2027-01-10'], before_season: null,
  assessments: [], matches: [], trainings: { attended: 9, total: 12 }, scale: 'bands',
  objectives: [{ id: 'o1', title: 'Play through the middle', at_last_report: 'not_yet', now: 'on_track', source: 'coach', player_word: null }],
  next_period: { from: '2026-11-30', to: '2027-01-10' },
  next_objectives: [{ id: 'o1', title: 'Play through the middle', source: 'coach' }, { id: 'o9', title: 'Win the first header', source: 'player' }],
  homework: [{ id: 'h1', area: 'technical', drill: 'wall-passes', per_week: 3, ends_on: '2027-01-10' },
    { id: 'h2', area: 'physical', title: 'Hill sprints', steps: STEPS, per_week: 2, ends_on: '2027-01-10' }],
  last_homework: [],
  ...over,
})

let idp = true, named = true, writes: string[] = []
const log = ({ request }: { request: Request }) => {
  // A write is anything but a read: rpc reads are POSTs too, so they don't count.
  if (request.method !== 'GET' && !request.url.includes('/rpc/')) writes.push(`${request.method} ${new URL(request.url).pathname}`)
}
beforeEach(() => {
  idp = true; named = true; writes = []
  const me = { id: `player-1081-${Math.random()}` }
  signInAs(me)
  server.events.on('request:start', log)
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => HttpResponse.json(request.url.includes('coach-1081')
      ? named ? [{ user_id: 'coach-1081', full_name: 'Xabi Alonso' }] : []
      : { id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' })),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1081', coach_user_id: 'coach-1081', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), reportCoachName(() => named ? 'Xabi Alonso' : null), table('coach_assessments', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(idp ? ['idp'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, () => new HttpResponse(null, { status: 201 })),
  )
})
afterEach(() => { server.events.removeListener('request:start', log); cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
const body = async () => within(await dialog()).getByTestId('story-body')
/** Opens the report and turns to the chapter with the arrow key. */
async function open(key: string, over: Partial<PlayerReport> = {}, note = NOTE) {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note, report: report(over) }]))
  renderApp('/player/development/reports/ev-nov')
  const pop = await dialog()
  await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 })
  for (let i = 0; i < 8 && (await body()).getAttribute('data-chapter') !== key; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
  await waitFor(async () => expect((await body()).getAttribute('data-chapter')).toBe(key))
  return { pop, show: within(pop.querySelector<HTMLElement>(`[data-story="${key === 'next' ? 'next-up' : key}"]`)!) }
}

describe('TRAK-1081: the coach’s note', () => {
  it('all 600 characters as sent, line breaks kept, under the tactics board, signed with the real coach and squad', async () => {
    expect(NOTE.length).toBeGreaterThanOrEqual(600)
    const { show } = await open('coach')
    expect(show.getByRole('heading', { level: 2, name: 'From your coach' })).toBeInTheDocument()
    const said = show.getByText((_, el) => el?.tagName === 'P' && el.textContent === NOTE)
    expect(said).toHaveClass('whitespace-pre-line', 'text-body')
    expect(said.closest('blockquote')).not.toBeNull()
    expect(show.getByText('Coach Xabi Alonso')).toBeInTheDocument()
    expect(show.getByText('U16 Blue')).toBeInTheDocument()
    const art = document.querySelector<HTMLImageElement>('[data-story="coach"] img')!
    expect(art.getAttribute('src')).toMatch(/clipboard/)
    expect(art).toHaveAttribute('alt', '')
  }, 20_000)

  it('with no coach name read, the note stands unsigned: never a placeholder coach', async () => {
    named = false
    const { show } = await open('coach', {}, 'Brave on the ball all month.')
    expect(show.getByText('Brave on the ball all month.')).toHaveClass('text-card')
    expect(show.queryByText(/^Coach/)).toBeNull()
    expect(show.queryByText('U16 Blue')).toBeNull()
  }, 20_000)
})

describe('TRAK-1081: Up next', () => {
  it('the next period’s dates, home practice with how often, until when and the coach’s steps, objectives carried and new', async () => {
    const { show } = await open('next')
    expect(show.getByRole('heading', { level: 2, name: 'Up next' })).toBeInTheDocument()
    expect(show.getByText('Next period: 30 Nov to 10 Jan')).toBeInTheDocument()
    expect(show.getByText('What can I try at the next session?')).toBeInTheDocument()

    const practice = within(show.getByRole('list', { name: 'Homework' }))
    const [drill, own] = practice.getAllByRole('listitem')
    expect(drill).toHaveTextContent('TechnicalWall passes, weaker foot3× a week until Sun 10 Jan')
    expect(within(own!).getByText((_, el) => el?.textContent === STEPS && el.tagName === 'SPAN')).toHaveClass('whitespace-pre-line')
    expect(own).toHaveTextContent('Hill sprints')
    expect(own).toHaveTextContent('2× a week until Sun 10 Jan')

    // Play through the middle goes on from this period; Win the first header is new, and his own choice.
    const next = within(show.getByRole('list', { name: 'Next period’s objectives' }))
    expect(next.getAllByRole('listitem').map(li => li.textContent)).toEqual(['Play through the middle', 'Win the first headerNewYour choice'])
  }, 20_000)

  it.each([
    ['the season’s last report', { next_period: null, next_objectives: [], homework: [] }, true, 'That was your last report of the season.', null],
    ['a period with nothing set', { next_objectives: [], homework: [] }, true, 'No objectives or home practice were set for the next period.', 'Next period: 30 Nov to 10 Jan'],
    ['a report without idp', {}, false, 'That’s your report. Read it in full or see your card.', 'Next period: 30 Nov to 10 Jan'],
  ] as const)('%s finishes honestly', async (_, over, on, words, dates) => {
    idp = on
    const { show } = await open('next', over as Partial<PlayerReport>)
    expect(show.getByText(words)).toBeInTheDocument()
    expect(show.queryByText('What can I try at the next session?')).toBeNull()
    expect(show.queryByRole('list', { name: 'Homework' })).toBeNull()
    expect(show.queryByRole('list', { name: 'Next period’s objectives' })).toBeNull()
    if (dates) expect(show.getByText(dates)).toBeInTheDocument()
    else expect(show.queryByText(/^Next period:/)).toBeNull()
  }, 20_000)
})

describe('TRAK-1081: the finish', () => {
  it('the shortest report is Overview and Up next; Full report, See my card, Replay story and close; replay turns back and writes nothing', async () => {
    const user = userEvent.setup()
    const { pop } = await open('next', { trainings: { attended: 0, total: 0 }, objectives: [], next_objectives: [], homework: [], last_homework: undefined }, '')
    expect(within(pop).getByRole('list', { name: 'Step 2 of 2' })).toBeInTheDocument()
    expect(within(pop).queryByRole('heading', { name: 'From your coach' })).toBeNull()
    for (const name of ['Full report', 'See my card', 'Close']) expect(within(pop).getByRole('button', { name })).toBeInTheDocument()
    expect(within(pop).queryByRole('button', { name: /share/i })).toBeNull()

    await waitFor(() => expect(writes).toContain('POST /rest/v1/telemetry_events'))
    const before = [...writes]
    await user.click(within(pop).getByRole('button', { name: 'Replay story' }))
    expect((await body()).getAttribute('data-chapter')).toBe('overview')
    expect(within(pop).getByRole('list', { name: 'Step 1 of 2' })).toBeInTheDocument()
    await waitFor(() => expect(document.activeElement).toBe(within(pop).getByTestId('story-body')))
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(writes).toEqual(before)
  }, 20_000)
})

describe('TRAK-1081: on a laptop', () => {
  const matchMediaOff = window.matchMedia
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      matches: /min-width: (1024|768)px/.test(query) && !/max-width/.test(query), media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => true,
    })) as unknown as typeof window.matchMedia
  })
  afterEach(() => { window.matchMedia = matchMediaOff })

  it('Replay story sits with Full report and See my card on Up next, and turns back to Overview', async () => {
    const user = userEvent.setup()
    server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: NOTE, report: report() }]))
    renderApp('/player/development/reports/ev-nov')
    const pop = await dialog()
    const chapters = await within(pop).findByRole('navigation', { name: 'Chapters' }, { timeout: 8000 })
    await user.click(within(chapters).getByRole('button', { name: /Up next/ }))
    expect((await body()).getAttribute('data-chapter')).toBe('next')
    expect(within(pop).getByText('What can I try at the next session?')).toBeInTheDocument()
    expect(within(pop).getByRole('button', { name: 'Full report' })).toBeInTheDocument()
    await user.click(within(pop).getByRole('button', { name: 'Replay story' }))
    await waitFor(async () => expect((await body()).getAttribute('data-chapter')).toBe('overview'))
    await act(() => new Promise(resolve => requestAnimationFrame(() => resolve(undefined))))
    expect(document.activeElement).toBe(await body())
  }, 20_000)
})
