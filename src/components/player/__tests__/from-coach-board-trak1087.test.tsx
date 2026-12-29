/**
 * TRAK-1087: Home's From Coach is a notice board: the coach's message whole on top, then To do (a row per task and per
 * homework), then the Coach's Evaluation, a new assessment and a new report on their photo. A part with nothing in it
 * isn't drawn. An answered one keeps its place for the visit. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { addDays, format } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, rpc, rpcRows, table } from '../../../../tests/msw/supabase'
import { showLanguage } from '@/lib/i18n'

const COACH = 'Alex Ferguson'
/** The academy's midnight after the last day, as a coach's task closes. */
const closes = (days: number) => `${format(addDays(new Date(), days + 1), 'yyyy-MM-dd')}T00:00:00Z`
const last = (days: number) => format(addDays(new Date(), days), 'EEE d MMM')
type Task = Record<string, unknown> & { task_id: string; answered: boolean }
const task = (id: string, title: string, over: Record<string, unknown> = {}): Task => ({ task_id: id, title, source_type: 'manual', source_id: null, answer_kind: 'done',
  coach_name: COACH, sent_at: '2026-12-27T09:00:00Z', due_at: closes(4), time_zone: 'UTC', answered: false, outdated: false, updated: false, ...over })

// The database cuts an announcement's task title to 80 characters; the message itself is up to 500.
const LONG = `${'Great week, everyone. '.repeat(20)}See you on Saturday at ten.`
const notice = (id: string, body: string, sent_at: string, over: Record<string, unknown> = {}) =>
  task(`t-${id}`, body.slice(0, 80), { source_type: 'announcement', source_id: id, answer_kind: 'got_it', sent_at, due_at: null, ...over })
const TOPIC = task('t-topic', 'Play It Right: Clear headers', { source_type: 'play_it_right', source_id: 'h-1', due_at: closes(3) })
const WHY = 'Watch how the header goes high and wide.'
const PLAYED = { event_id: 'ev-played', event_date: '2026-12-13', starts_at: '2026-12-13T12:00:00Z', title: 'Match', opponent: 'Juventus U16', home_away: 'home',
  published_at: '2026-12-13T18:00:00Z', our_score: 3, their_score: 2, played: true, started: true, goals: 1, assists: 0, job: 'Win the first header.', did_job: 'yes',
  against_expectation: 'met', note: null, coach_name: COACH }
const REPORT = { evaluation_id: 'ev-dec', sent_at: '2026-12-15T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-1087', player_name: 'Bryan Robson', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-12-15', last_report_day: null, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments: [] } }
const ASSESSMENT = { id: 'as-1087', work_rate: null, coachability: null, technical: 7, tactical: 7, physical: 5, attitude: 7, scale: 'bands',
  published_at: '2026-12-20T14:46:00Z', coach_name_snapshot: COACH }

let tasks: Task[], messages: Record<string, unknown>[], refuse: boolean, calls: string[]
let n = 0
beforeEach(() => {
  tasks = []; messages = []; refuse = false; calls = []
  const me = { id: `player-1087-${++n}` }
  signInAs(me)
  const answer = (name: string, answered: boolean) => http.post(`${SUPABASE_URL}/rest/v1/rpc/${name}`, async ({ request }) => {
    const { p_task_id: id } = await request.json() as { p_task_id: string }
    calls.push(`${name} ${id}`)
    if (refuse) return HttpResponse.json({ message: 'down' }, { status: 500 })
    tasks = tasks.map(t => t.task_id === id ? { ...t, answered } : t)
    return HttpResponse.json(null)
  })
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bryan Robson' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: '2011-01-11' }]),
    table('squad_players', [{ id: 'sq-1087', coach_user_id: 'coach-1087', age_group: 'U16', status: 'active', position: 'Midfielder' }]),
    ...['matches', 'coach_assessments', 'game_for_family', 'game_review_for_family', 'game_for_player', 'game_lineup_for_players', 'event_absences',
      'report_for_player', 'coach_shared_feedback', 'play_it_right_played', 'play_it_right_best', 'player_homework'].map(name => table(name, [])),
    ...['child_events', 'child_training_plan', 'matches_for_player'].map(name => rpcRows(name, [])),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    ...['family_training_history', 'get_player_invites_for_current_user', 'season_plan_for_player', 'my_locked_reports'].map(name => rpc(name, () => [])),
    rpc('my_help_contacts', () => []), rpc('my_announcements', () => messages), rpc('my_tasks', () => tasks),
    rpc('my_play_it_right_homework', () => [{ part: 'tec05', moment_ids: [], why_line: WHY }]),
    answer('respond_to_task', true), answer('undo_task_response', false),
  )
})
afterEach(() => { cleanup(); localStorage.clear() })

const part = (name: string | RegExp) => screen.findByRole('region', { name }, { timeout: 8000 })
const home = () => { renderApp('/player/home') }
const settled = async () => { await part('Your season'); await new Promise(done => setTimeout(done, 200)) }
const board = () => document.querySelector('[data-from-coach]')

describe('TRAK-1087: the notice board', () => {
  it('the message, then To do, then the evaluation, the assessment and the report, each opening what it did', async () => {
    messages = [{ id: 'a-1', body: LONG }]
    tasks = [TOPIC, notice('a-1', LONG, '2026-12-26T09:00:00Z'), task('t-own', 'Bring shin pads')]
    server.use(rpcRows('matches_for_player', [PLAYED]), table('report_for_player', [REPORT]), table('coach_assessments', [ASSESSMENT]))
    home()
    expect(await within(await part(`From Coach ${COACH}`)).findByText(LONG.trim())).toBeInTheDocument()
    await waitFor(() => expect([...board()!.children].map(section => section.textContent!.slice(0, 16))).toEqual([
      expect.stringMatching(/^From Coach Alex/), expect.stringMatching(/^To do0 of 2 done/), expect.stringMatching(/^Coach's Evaluat/),
      expect.stringMatching(/^20 DecYour /), expect.stringMatching(/^15 DecYour /)]))
    const links = within(board() as HTMLElement).getAllByRole('link').slice(-3)
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/player/matches/ev-played', '/player/card#assessment', '/player/development/reports/ev-dec'])
    expect(links.map(link => link.textContent)).toEqual(['3–2vs Juventus U16', '20 DecYour new assessment', '15 DecYour new report'])
  }, 20_000)

  it('Got it ticks the message, which stays; a second tap takes it back', async () => {
    messages = [{ id: 'a-1', body: LONG }]
    tasks = [notice('a-1', LONG, '2026-12-26T09:00:00Z')]
    home()
    const from = within(await part(`From Coach ${COACH}`))
    expect(from.getByText('Sat 26 Dec')).toBeInTheDocument()
    const got = from.getByRole('button', { name: /^Got it/, pressed: false })
    await userEvent.click(got)
    await waitFor(() => expect(got).toHaveAttribute('aria-pressed', 'true'))
    await userEvent.click(got)
    await waitFor(() => expect(got).toHaveAttribute('aria-pressed', 'false'))
    expect(calls).toEqual(['respond_to_task t-a-1', 'undo_task_response t-a-1'])
  }, 20_000)

  it('two messages are two cards, the newest first', async () => {
    messages = [{ id: 'a-1', body: 'Training is on pitch 2.' }, { id: 'a-2', body: 'Bring both kits.' }]
    tasks = [notice('a-1', 'Training is on pitch 2.', '2026-12-26T09:00:00Z'), notice('a-2', 'Bring both kits.', '2026-12-27T09:00:00Z')]
    home()
    const cards = within(await part(`From Coach ${COACH}`)).getAllByRole('article')
    expect(cards.map(card => card.querySelector('p')!.textContent)).toEqual(['Bring both kits.', 'Training is on pitch 2.'])
  }, 20_000)

  it('To do: a task by its last day, answered in its place, and Undo', async () => {
    tasks = [task('t-1', 'Bring shin pads', { due_at: closes(2) }), task('t-2', 'Pack your boots', { due_at: closes(5) })]
    home()
    const list = within(await part('To do'))
    const names = () => list.getAllByRole('listitem').map(row => row.textContent)
    expect(names()).toEqual([`Bring shin padsBy ${last(2)}Done`, `Pack your bootsBy ${last(5)}Done`])
    await userEvent.click(list.getByRole('button', { name: 'Done: Bring shin pads' }))
    expect(await list.findByRole('button', { name: 'Undo Done: Bring shin pads' })).toBeInTheDocument()
    expect(names()[0]).toMatch(/^Bring shin pads/)
    expect(list.getByText('Bring shin pads')).toHaveClass('line-through')
    expect(list.getByText('1 of 2 done')).toBeInTheDocument()
    await userEvent.click(list.getByRole('button', { name: 'Undo Done: Bring shin pads' }))
    expect(await list.findByText('0 of 2 done')).toBeInTheDocument()
    expect(calls).toEqual(['respond_to_task t-1', 'undo_task_response t-1'])
  }, 20_000)

  it("an answer that doesn't save says so, and the row asks again", async () => {
    refuse = true
    tasks = [task('t-1', 'Bring shin pads')]
    home()
    const list = within(await part('To do'))
    await userEvent.click(list.getByRole('button', { name: 'Done: Bring shin pads' }))
    expect(await screen.findByText("That didn't save. Try again.")).toBeInTheDocument()
    expect(await list.findByRole('button', { name: 'Done: Bring shin pads' })).toBeInTheDocument()
  }, 20_000)

  it("a topic as homework: the coach's line quoted, its last day and Play; Play It Right under it has no picture", async () => {
    tasks = [TOPIC]
    home()
    const list = within(await part('To do'))
    expect(await list.findByRole('link', { name: 'First touch' })).toHaveAttribute('href', '/player/development/play-it-right/topic/tec05')
    expect(list.getByText(WHY).tagName).toBe('Q')
    expect(list.getByText(`By ${last(3)}`)).toBeInTheDocument()
    const play = await part('Play It Right')
    await within(play).findByRole('button', { name: /^Play: / }, { timeout: 8000 })
    expect(within(play).queryByRole('img')).toBeNull()
    await userEvent.click(list.getByRole('button', { name: 'Play: First touch' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/play-it-right/topic/tec05/play'))
  }, 30_000)

  it('only a task: To do, and no empty message card', async () => {
    tasks = [task('t-1', 'Bring shin pads')]
    home()
    await part('To do')
    await settled()
    expect(board()!.children).toHaveLength(1)
    expect(screen.queryByRole('region', { name: /^From / })).toBeNull()
    // With no homework, Play It Right keeps its picture.
    expect(await within(await part('Play It Right')).findByRole('img', undefined, { timeout: 8000 })).toBeInTheDocument()
  }, 20_000)

  it('nothing waiting: nothing', async () => {
    tasks = [task('t-1', 'Bring shin pads', { answered: true }), notice('a-1', 'Bring both kits.', '2026-12-27T09:00:00Z', { answered: true })]
    home()
    await settled()
    expect(board()).toBeNull()
  }, 20_000)

  it('in Greek', async () => {
    await showLanguage('el')
    onTestFinished(() => showLanguage('en'))
    messages = [{ id: 'a-1', body: 'Τα λέμε το Σάββατο.' }]
    tasks = [notice('a-1', 'Τα λέμε το Σάββατο.', '2026-12-26T09:00:00Z', { coach_name: 'Όττο Ρεχάγκελ' }), task('t-1', 'Φέρε επικαλαμίδες', { answer_kind: 'ready_for_review' })]
    server.use(rpcRows('matches_for_player', [{ ...PLAYED, opponent: 'Άρης' }]), table('report_for_player', [REPORT]))
    home()
    await waitFor(() => expect(board()?.children).toHaveLength(4), { timeout: 8000 })
    expect(board()!.textContent).not.toMatch(/[A-Za-z]/)
  }, 20_000)
})
