/**
 * TRAK-670 (coach–player; Tarek's mockup, 1 Dec; Kostas, 2 Dec): the coach sees who answered, by name, newest first,
 * with the day each one did, and never a count or who hasn't answered (Kostas, 25 Nov): on an announcement that asked
 * for Got it, on a training plan's Got it, and on Sent tasks, a new page. Announcements and Sent tasks each have a row in
 * the coach's menu; from the menu, Announcements opens at what was posted, and from "+" at its form. The lists read only
 * when the coach opens them. Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp, renderAppWithState } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const TZ = 'Asia/Dubai'
const day = (ms: number, timeZone: string | undefined = TZ) =>
  new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(timeZone ? { timeZone } : {}) })

let n = 0
let COACH = { id: 'coach-670' }
let switches: string[]
let asked: string[]
let answers: Record<string, Record<string, unknown>[]>
let announcements: Record<string, unknown>[]
let tasks: Record<string, unknown>[]
let squads: Record<string, unknown>[]

const answer = (name: string, id: string, kind: string, at: number) =>
  ({ squad_player_id: id, player_name: name, answer_kind: kind, answered_at: new Date(at).toISOString(), time_zone: TZ })
const sentTask = (id: string, title: string, kind: string, player: string | null, due: number, sent: number, squad = 'U18') =>
  ({ task_id: id, squad, squad_player_id: player ? `sp-${id}` : null, player_name: player, answer_kind: kind, title,
    due_at: new Date(due).toISOString(), sent_at: new Date(sent).toISOString(), time_zone: TZ })

beforeEach(() => {
  COACH = { id: `coach-670-${++n}` }
  signInAs(COACH)
  switches = ['events', 'tasks', 'announcements']
  asked = []
  answers = {}
  announcements = []
  tasks = []
  squads = [{ id: 'sp-1', coach_user_id: COACH.id, player_name: 'Paolo Maldini', age_group: 'U18', status: 'active', linked_player_id: 'u-1' }]
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Carlo Ancelotti', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U18', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', squads),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('training_notes', []), table('squad_player_profiles', []),
    rpc('feature_on', ({ p_feature }) => switches.includes(p_feature as string)),
    rpc('coach_announcements', () => announcements),
    rpc('coach_tasks', () => tasks),
    rpc('task_answers', ({ p_about }) => { asked.push(String(p_about)); return answers[String(p_about)] ?? [] }),
  )
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
})

/** The names listed in a card, in order, each with the line under it. */
async function opened(card: HTMLElement, fold: RegExp) {
  await userEvent.click(within(card).getByRole('button', { name: fold }))
  const rows = await within(card).findAllByRole('listitem')
  // Each row: the player's face, then their name and the line under it.
  return rows.map(row => [...row.lastElementChild!.children].map(line => line.textContent).join(' | '))
}

describe('TRAK-670: who answered an announcement', { timeout: 20_000 }, () => {
  const posted = (id: string, body: string, gotItBy: string | null, ago: number) =>
    ({ id, squad: 'U18', body, link: null, got_it_by: gotItBy, published_at: new Date(Date.now() - ago).toISOString(), withdrawn_at: null })

  it('lists who said Got it, newest first, with the day, only once opened, and never a count', async () => {
    const now = Date.now()
    announcements.push(posted('a-1', "Thursday's training moves to the main pitch. Bring both kits.", '2099-12-03', DAY),
      posted('a-2', 'Well played on Saturday. Monday’s recovery session is optional.', null, 3 * DAY))
    // Whatever else a response holds, the screen shows names and days only: no count, nobody who hasn't answered.
    answers['a-1'] = [{ ...answer('Paolo Maldini', 'sp-1', 'got_it', now - HOUR), count: 77, missing: ['Ashley Cole'] },
      answer('Alessandro Del Piero', 'sp-2', 'got_it', now - 2 * HOUR), answer('Gianluigi Buffon', 'sp-3', 'got_it', now - DAY - 2 * HOUR)]
    renderApp('/coach/announcements')
    const fold = await screen.findByRole('button', { name: /^Who answered: Thursday's training moves/ })
    expect(fold).toHaveAttribute('aria-expanded', 'false')
    expect(fold).toHaveTextContent(/^Who answered$/)
    // The announcement that asked for nothing has no list.
    expect(screen.getAllByRole('button', { name: /^Who answered/ })).toHaveLength(1)
    expect(asked).toEqual([])

    const card = fold.closest('article')!
    expect(await opened(card, /^Who answered/)).toEqual([
      `Paolo Maldini | Got it, ${day(now - HOUR)}`,
      `Alessandro Del Piero | Got it, ${day(now - 2 * HOUR)}`,
      `Gianluigi Buffon | Got it, ${day(now - DAY - 2 * HOUR)}`,
    ])
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    expect(asked).toEqual(['a-1'])
    expect(document.body).not.toHaveTextContent('77')
    expect(document.body).not.toHaveTextContent('Ashley Cole')
    // Withdraw stays on the card, under the list.
    expect(within(card).getByRole('button', { name: /^Withdraw/ })).toBeInTheDocument()
  })

  it('says "No answers yet" when nobody has answered', async () => {
    announcements.push(posted('a-1', 'Bring your passport for the tournament.', '2099-12-03', HOUR))
    renderApp('/coach/announcements')
    const fold = await screen.findByRole('button', { name: /^Who answered/ })
    await userEvent.click(fold)
    const card = fold.closest('article')!
    expect(await within(card).findByText('No answers yet')).toBeInTheDocument()
    expect(within(card).queryByRole('listitem')).toBeNull()
  })

  // TRAK-805 (Kostas, 13 Dec): from the menu it opens at the top, like every other menu page; it no longer jumps to what was posted.
  it('opens at the top from the menu and from "+": no jump to what was posted', async () => {
    const seen: string[] = []
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value(this: Element) { seen.push(this.id) } })
    announcements.push(posted('a-1', 'Bring your passport for the tournament.', '2099-12-03', HOUR))
    renderAppWithState('/coach/announcements', { write: true })
    await screen.findByRole('button', { name: /^Who answered/ })
    expect(seen).not.toContain('posted-announcements')
    cleanup()
    renderApp('/coach/announcements')
    await screen.findByRole('button', { name: /^Who answered/ })
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(seen).toEqual([])
  })
})

describe('TRAK-670, TRAK-793: Tasks (was Sent tasks)', { timeout: 20_000 }, () => {
  const lines = () => screen.getAllByRole('article').map(card => card.querySelector('p')!.textContent)

  it('lists every task sent from "+", newest first, past ones too, each with who answered', async () => {
    const now = Date.now()
    tasks.push(
      sentTask('t-1', 'Bring your boots for the team photo', 'got_it', null, now + 3 * DAY, now - HOUR),
      sentTask('t-2', "Watch the clip of Saturday's press", 'ready_for_review', 'Paolo Maldini', now + 5 * DAY, now - DAY),
      sentTask('t-3', "Ten minutes of stretching after Saturday's match", 'done', null, now - 2 * DAY, now - 4 * DAY))
    answers['t-1'] = [answer('Alexander Isak', 'sp-4', 'got_it', now - HOUR), answer('Paolo Maldini', 'sp-1', 'got_it', now - DAY)]
    renderApp('/coach/tasks')
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    await waitFor(() => expect(lines()).toEqual([
      `Whole squad, Got it, due ${day(now + 3 * DAY - 1)}`,
      `Paolo Maldini, Ready for review, due ${day(now + 5 * DAY - 1)}`,
      `Whole squad, Done, ended ${day(now - 2 * DAY - 1)}`,
    ]))
    expect(asked).toEqual([])
    const first = screen.getAllByRole('article')[0]
    expect(await opened(first, /^Who answered: Bring your boots/)).toEqual([
      `Alexander Isak | Got it, ${day(now - HOUR)}`, `Paolo Maldini | Got it, ${day(now - DAY)}`])
    expect(asked).toEqual(['t-1'])
    // A past task still opens its list.
    const last = screen.getAllByRole('article')[2]
    await userEvent.click(within(last).getByRole('button', { name: /^Who answered: Ten minutes/ }))
    expect(await within(last).findByText('No answers yet')).toBeInTheDocument()
  })

  it('with All picked in the menu, every squad’s tasks, each saying its squad', async () => {
    const now = Date.now()
    squads.push({ id: 'sp-9', coach_user_id: COACH.id, player_name: 'Kaká', age_group: 'U16', status: 'active', linked_player_id: 'u-9' })
    tasks.push(sentTask('t-1', 'U18 kit check', 'got_it', null, now + DAY, now - HOUR, 'U18'),
      sentTask('t-2', 'U16 kit check', 'done', null, now + DAY, now - 2 * HOUR, 'U16'))
    renderApp('/coach/tasks')
    await waitFor(() => expect(lines()).toEqual([
      `U18, Whole squad, Got it, due ${day(now + DAY - 1)}`, `U16, Whole squad, Done, due ${day(now + DAY - 1)}`]))
  })

  it('with one squad picked in the menu, only that squad’s tasks', async () => {
    const now = Date.now()
    squads.push({ id: 'sp-9', coach_user_id: COACH.id, player_name: 'Kaká', age_group: 'U16', status: 'active', linked_player_id: 'u-9' })
    localStorage.setItem(`trak:coach-squad:${COACH.id}`, 'U16')
    localStorage.setItem(`trak:coach-squad-all:${COACH.id}`, '0')
    tasks.push(sentTask('t-1', 'U18 kit check', 'got_it', null, now + DAY, now - HOUR, 'U18'),
      sentTask('t-2', 'U16 kit check', 'done', null, now + DAY, now - 2 * HOUR, 'U16'))
    renderApp('/coach/tasks')
    await waitFor(() => expect(lines()).toEqual([`Whole squad, Done, due ${day(now + DAY - 1)}`]))
  })

  it('says so when nothing has been sent', async () => {
    renderApp('/coach/tasks')
    expect(await screen.findByText('Nothing sent yet.')).toBeInTheDocument()
  })
})

describe('TRAK-670: the coach’s menu', { timeout: 20_000 }, () => {
  const menuRows = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Open menu' }))
    const sheet = await screen.findByRole('dialog')
    return within(sheet).getAllByRole('button').map(b => b.textContent?.trim()).filter(Boolean)
  }

  it('has a row each for Announcements and Tasks (TRAK-793: was Sent tasks), under Training, and marks the page open', async () => {
    switches.push('training')
    renderApp('/coach/tasks')
    const rows = await menuRows()
    expect(rows.slice(rows.indexOf('Home'), rows.indexOf('Settings') + 1)).toEqual(['Home', 'Events', 'Squad', 'Training', 'Announcements', 'Tasks', 'Settings'])
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tasks' })).toHaveAttribute('aria-current', 'page')
  })

  it('leaves each row out where its switch is off', async () => {
    switches = ['events', 'announcements']
    renderApp('/coach/announcements')
    const rows = await menuRows()
    expect(rows).toContain('Announcements')
    expect(rows).not.toContain('Tasks')
  })
})

describe('TRAK-670: who said Got it to a training plan', { timeout: 30_000 }, () => {
  const SAVED_AT = '2026-11-01T10:00:00Z'
  const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  const hm = (ms: number) => new Date(ms).toISOString().slice(11, 16)
  const training = (id: string, start: number, over: Record<string, unknown> = {}) => ({
    id, coach_user_id: COACH.id, squad: 'U18', title: `Training ${id}`, event_type: 'training', published: true, status: 'scheduled',
    starts_at: new Date(start).toISOString(), ends_at: new Date(start + 90 * MINUTE).toISOString(),
    event_date: ymd(start), start_time: `${hm(start)}:00`, venue: 'Main pitch', family_note: null, ...over,
  })
  const drill = (position: number, id: string, name: string, part: string, part_type: string, minutes = 15) => ({
    position, name, minutes, how: '', tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '',
    source: 'trak', drill_id: null, library_session: null, part, part_type, trak_drill: id, players_kind: null, group_size: null,
  })
  function database(event: Record<string, unknown>) {
    const eq = (url: URL, key: string) => url.searchParams.get(key)?.match(/^eq\.(.*)$/)?.[1]
    const practices = [drill(1, 'w1', 'Rondo 4 v 1', 'Warm-up', 'warmup'), drill(2, 'g1', 'Game 8 v 8', 'Game', 'game', 20)]
    server.use(
      http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
        const id = eq(new URL(request.url), 'id')
        return HttpResponse.json(!id || id === event.id ? [event] : [])
      }),
      http.get(`${SUPABASE_URL}/rest/v1/training_plans`, () => HttpResponse.json([{ event_id: event.id, updated_at: SAVED_AT, note: '' }])),
      http.get(`${SUPABASE_URL}/rest/v1/training_plan_practices`, ({ request }) =>
        HttpResponse.json(eq(new URL(request.url), 'event_id') ? practices : practices.map(p => ({ event_id: event.id, ...p })))),
      http.get(`${SUPABASE_URL}/rest/v1/training_plan_drafts`, () => HttpResponse.json([])),
      http.get(`${SUPABASE_URL}/rest/v1/coach_drills`, () => HttpResponse.json([])),
      http.get(`${SUPABASE_URL}/rest/v1/coach_drill_bookmarks`, () => HttpResponse.json([])),
    )
  }

  it('says who the plan was shared with and when it was saved, and lists who said Got it', async () => {
    const now = Date.now()
    switches.push('training')
    database(training('t-9', now + DAY))
    answers['t-9'] = [answer('Paolo Maldini', 'sp-1', 'got_it', now - HOUR), answer('Andrea Pirlo', 'sp-5', 'got_it', now - DAY)]
    renderApp('/coach/training/t-9?tab=plan')
    expect(await screen.findByText(`Shared with U18. Saved ${day(Date.parse(SAVED_AT), undefined)}.`)).toBeInTheDocument()
    const block = screen.getByRole('region', { name: 'Who said Got it' })
    expect(within(block).queryByText(/starts over/)).toBeNull()
    expect(await opened(block, /^Who said Got it: Training t-9/)).toEqual([
      `Paolo Maldini | Got it, ${day(now - HOUR)}`, `Andrea Pirlo | Got it, ${day(now - DAY)}`])
    expect(asked).toEqual(['t-9'])
    // TRAK-688: a change keeps every Got it, so there is no "starts over" note.
    expect(within(block).queryByText(/starts over/)).toBeNull()
  })

  it('shows nothing of it for a training players can’t see yet, or with tasks switched off', async () => {
    switches.push('training')
    database(training('t-9', Date.now() + DAY, { published: false }))
    renderApp('/coach/training/t-9?tab=plan')
    expect(await screen.findByRole('button', { name: 'Save the plan' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Who said Got it' })).toBeNull()
    cleanup()
    switches = ['events', 'training']
    database(training('t-9', Date.now() + DAY))
    renderApp('/coach/training/t-9?tab=plan')
    expect(await screen.findByRole('button', { name: 'Save the plan' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Who said Got it' })).toBeNull()
  })
})
