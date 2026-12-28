/**
 * TRAK-364 (Season plan 16/18, spec TRAK-348): the evaluation. Where the season plan is on and the squad's plan is
 * shared, Home has one Evaluation due card in place of the per-player Assess cards; elsewhere Home is as it was. The
 * evaluation lists every consented player, each from their latest ratings; a player with none has to be rated before
 * Publish; a note goes to the player alone. Publish sends everyone at once, and a failed publish keeps everything
 * entered. The set-up's step 1 and View plan's Edit set the rhythm; a new rhythm after sharing waits under Not shared
 * yet as the evaluation dates. TRAK-531 renamed it report day ("Reports"): the note goes to the player and parents, and
 * the coach can send one player first. TRAK-842: one page, each player To do, Ready or Sent, and Send sends the ready
 * ones (closing the day when they are all that's left). Synthetic people; dates are worked out from today with the app's own rules, in the
 * academy's time zone, so the suite never depends on the day it runs.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { setSlider } from '../../../../tests/support/slider'
import { pickOption } from '@/test/arc-select'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { forgetScreens } from '@/lib/screen-memory'
import { evalDay, evaluationDates, squadEvaluation } from '@/lib/evaluation'
import { reportPeriod } from '@/lib/player-report'

const ZONE = 'Asia/Dubai'
const DAY = 86_400_000
const dayIn = (instant: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
const daysFromNow = (n: number) => dayIn(new Date(Date.now() + n * DAY))

type Plan = Record<string, unknown> & { id: string; shared_at: string | null; unshared_parts: string[]; eval_every: string }
let n = 0
let COACH = { id: 'coach-364' }
let seasonOn = true
let plan: Plan
let evaluations: { id?: string; plan_id: string; due_on: string; closed_at?: string | null }[] = []
let sentRows: { squad_player_id: string }[] = []
let answers: Record<string, unknown>[] = []
let published: unknown[] = []
let failNext = 0
let patches: Record<string, unknown>[] = []
let reads: string[] = []
// TRAK-821: the idp switch, the day's self-reflections, and who Remind was asked for.
let idpOn = false
let reflections: Record<string, unknown>[] = []
let reminded: Record<string, unknown>[] = []
// TRAK-826: the homework the coach's players were given.
let homework: Record<string, unknown>[] = []

const child = (id: string, name: string, position: string) => ({
  id, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active', shirt_number: 4, position,
  created_at: '2026-08-01T08:00:00Z', linked_player_id: `child-${id}`,
})
// Pat was assessed after a session; Quinn never was; Rae waits for a parent.
const lastTime = { squad_player_id: 'pat', coach_rating: 6.2, created_at: '2026-08-20T10:00:00Z', published_at: '2026-08-20T10:00:00Z',
  work_rate: 7, tactical: 6, attitude: 6, technical: 6, physical: 6, coachability: 6 }
/** What the app works out for the plan, as the suite's expectation. */
const expected = () => squadEvaluation({
  plan: { ...plan, shared_at: plan.shared_at!, starts_on: plan.starts_on as string, ends_on: plan.ends_on as string },
  lastDueOn: evaluations.map(e => e.due_on).sort().at(-1) ?? null, zone: ZONE, now: new Date(),
})

beforeEach(() => {
  localStorage.clear()
  COACH = { id: `coach-364-${++n}` }
  seasonOn = true
  // Shared 90 days ago; every 4 weeks; nothing evaluated yet, so it's been due for a while.
  plan = { id: 'plan-1', squad: 'U16', starts_on: daysFromNow(-120), ends_on: daysFromNow(200), shared_at: new Date(Date.now() - 90 * DAY).toISOString(),
    last_shared_at: new Date(Date.now() - 90 * DAY).toISOString(), positions_known: 'yes', watch_rule: 't2', unshared_parts: [], unshared_players: [],
    eval_every: '4w' }
  evaluations = []
  sentRows = []
  answers = []
  published = []
  failNext = 0
  patches = []
  reads = []
  idpOn = false
  reflections = []
  reminded = []
  homework = []
  signInAs(COACH)
  server.events.on('request:start', ({ request }) => { reads.push(new URL(request.url).pathname) })
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Synthetic Coach', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null, time_zone: ZONE }]),
    table('squad_players', [child('pat', 'Pat Synthetic', 'Defender'), child('quinn', 'Quinn Synthetic', 'Midfielder'), child('rae', 'Rae Synthetic', 'Attacker')]),
    rpc('coach_squad_player_consent_required', ({ p_squad_player_id }) => p_squad_player_id === 'rae'),
    rpc('feature_on', ({ p_feature }) => p_feature === 'season_plan' ? seasonOn : p_feature === 'idp' ? idpOn : false),
    http.get(`${SUPABASE_URL}/rest/v1/player_reflections`, () => HttpResponse.json(reflections)),
    rpc('remind_reflections', args => { reminded.push(args); return 1 }),
    http.get(`${SUPABASE_URL}/rest/v1/player_homework`, () => HttpResponse.json(homework)),
    http.get(`${SUPABASE_URL}/rest/v1/season_plans`, () => HttpResponse.json([plan])),
    http.patch(`${SUPABASE_URL}/rest/v1/season_plans`, async ({ request }) => {
      const body = await request.json() as Record<string, unknown>
      patches.push(body)
      // As the database: once shared, a new rhythm waits to be shared.
      const moved = body.eval_every !== undefined && body.eval_every !== plan.eval_every
      plan = { ...plan, ...body, unshared_parts: plan.shared_at && moved && !plan.unshared_parts.includes('evaluation') ? [...plan.unshared_parts, 'evaluation'] : plan.unshared_parts }
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${SUPABASE_URL}/rest/v1/season_evaluations`, () => HttpResponse.json(evaluations)),
    http.get(`${SUPABASE_URL}/rest/v1/report_for_player`, () => HttpResponse.json(sentRows)),
    http.get(`${SUPABASE_URL}/rest/v1/assessment_objectives`, () => HttpResponse.json(answers)),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/publish_evaluation_with_objectives`, async ({ request }) => {
      const args = await request.json() as { p_due_on: string; p_players: { squad_player_id: string }[]; p_close?: boolean }
      published.push(args)
      if (failNext > 0) { failNext -= 1; return HttpResponse.json({ message: 'Network down' }, { status: 503 }) }
      // As the database: one day, open until the squad's Send closes it (TRAK-531).
      evaluations = [...evaluations.filter(e => e.id !== 'ev-1'), { id: 'ev-1', plan_id: 'plan-1', due_on: args.p_due_on, closed_at: args.p_close === false ? null : new Date().toISOString() }]
      sentRows = [...sentRows, ...args.p_players.map(p => ({ squad_player_id: p.squad_player_id }))]
      return HttpResponse.json({ evaluation_id: 'ev-1', due_on: args.p_due_on,
        assessments: args.p_players.map((p, i) => ({ squad_player_id: p.squad_player_id, assessment_id: `as-${i}` })) })
    }),
    table('coach_assessments', [lastTime]),
    table('season_objectives', []),
    table('player_objectives', []), rpc('stuck_player_objectives', () => []),
    table('player_watches', []),
    // The rest of Home, answered empty.
    table('coach_sessions', []), table('session_attendance', []), table('coach_calendar_events', []), table('event_absences', []),
    table('event_confirmations', []), table('notification_settings', []), table('game_plans', []), table('game_evaluations', []),
    rpc('game_plan_changes', () => []), http.get(`${SUPABASE_URL}/rest/v1/game_shares`, () => HttpResponse.json([])),
    table('training_notes', []), table('squad_player_also_plays', []), table('squad_player_roles', []), table('squad_position_history', []),
    table('squad_player_profiles', []), rpc('coach_player_birth_dates', () => []), rpc('coach_squad_season', () => []),
    table('coach_assessment_notes', []), table('coach_shared_feedback', []),
    // The pitch-ready page's pitch (24 Nov).
    table('formations', []),
  )
})
afterEach(() => { cleanup(); forgetScreens(); localStorage.clear(); server.events.removeAllListeners() })

const user = () => userEvent.setup()
// TRAK-905: a player's report is a screen of its own; Done opens the next still to do, and the trail's Reports goes
// back to the list.
const toList = async () => user().click(await screen.findByRole('link', { name: 'Reports' }))
// TRAK-906: Send is in the day's card and asks first, in a pop-up.
const sendFrom = async (label: string) => {
  await user().click(await screen.findByRole('button', { name: label }))
  await user().click(within(await screen.findByRole('dialog')).getByRole('button', { name: /^Send \d+ reports?$/ }))
  // Sent or refused, the pop-up closes and the list is back.
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}
// TRAK-908: Preview and a sent report open in a pop-up; Close takes it away.
const closePopup = async () => {
  await user().click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

describe('TRAK-364 Home', () => {
  // TRAK-608: Reports ready is a to-do now, urgent once its day has passed.
  it('one Reports ready to-do in place of the per-player Assess cards; a missed date stays due', async () => {
    const { due, today } = expected()
    expect(due.dueOn).not.toBeNull()
    expect(due.since! < today).toBe(true)
    renderApp('/coach/home')
    const section = (await screen.findByText('Reports ready', {}, { timeout: 5000 })).closest('section')!
    expect(within(section).getByText(`Due since ${evalDay(due.since!)}.`)).toBeInTheDocument()
    expect(within(section).getByText('Urgent:')).toBeInTheDocument()
    // Quinn was never assessed: elsewhere an Assess card; here the evaluation covers him.
    expect(within(section).queryByText('Quinn Synthetic')).toBeNull()
    expect(within(section).queryByText(/Never assessed/)).toBeNull()
    await user().click(within(section).getByRole('button', { name: 'Open reports' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/evaluation'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument()
  }, 30_000)

  it('no card once the due date is published, and the per-player Assess cards still give way', async () => {
    evaluations = [{ plan_id: 'plan-1', due_on: expected().due.dueOn! }]
    renderApp('/coach/home')
    expect(await screen.findByRole('region', { name: 'To-do' }, { timeout: 5000 })).toBeInTheDocument()
    await waitFor(() => expect(reads).toContain('/rest/v1/season_evaluations'))
    expect(screen.queryByText('Reports ready')).toBeNull()
    expect(screen.queryByText(/Never assessed/)).toBeNull()
  }, 30_000)

  // TRAK-610: the Assess cards are the Assess players suggestion now.
  it('without the season plan: Assess players for Quinn, no evaluation, nothing new read', async () => {
    seasonOn = false
    renderApp('/coach/home')
    const ideas = await screen.findByRole('list', { name: 'If you have time' }, { timeout: 5000 })
    expect(within(ideas).getByText('Assess players')).toBeInTheDocument()
    expect(screen.queryByText('Reports ready')).toBeNull()
    expect(reads).not.toContain('/rest/v1/season_evaluations')
    expect(reads).not.toContain('/rest/v1/season_plans')
  }, 30_000)

  it('before the plan is shared there is nothing to evaluate, so Assess players stays', async () => {
    plan = { ...plan, shared_at: null, last_shared_at: null }
    renderApp('/coach/home')
    const ideas = await screen.findByRole('list', { name: 'If you have time' }, { timeout: 5000 })
    expect(within(ideas).getByText('Assess players')).toBeInTheDocument()
    expect(screen.queryByText('Reports ready')).toBeNull()
  }, 30_000)
})

describe('TRAK-364 the evaluation', () => {
  it('starts from last time, waits for a player with no ratings, and sends the note to the player and parents', async () => {
    const { due } = expected()
    renderApp('/coach/evaluation')
    const list = await screen.findByRole('list', { name: 'Players' })
    // TRAK-842: nobody is ready until the coach has pressed Done this time, last time's ratings or not.
    const pat = () => within(screen.getByRole('list', { name: 'Players' })).getByRole('button', { name: /^Pat Synthetic/ })
    expect(pat()).toHaveTextContent('To do')
    expect(pat()).not.toHaveTextContent('Steady')
    expect(within(list).getByRole('button', { name: /^Quinn Synthetic/ })).toHaveTextContent('To do')
    expect(within(list).queryByText('Rae Synthetic')).toBeNull()
    expect(screen.getByText('Waiting for a parent, so not in it: Rae Synthetic')).toBeInTheDocument()
    // TRAK-817: the page names its period, the first from the season's first day; TRAK-842: once, with the missed date.
    const period = reportPeriod(plan.starts_on as string, due.dueOn!)
    expect(screen.getByText(`U16, ${period}`)).toBeInTheDocument()
    expect(screen.getByText(`Due since ${evalDay(due.since!)}`)).toBeInTheDocument()
    // TRAK-906: one card: ready of those left, the next still to do, and no Send until one is ready.
    const summary = () => screen.getByRole('region', { name: 'Report day' })
    expect(within(summary()).getByText('0 of 2 ready to send')).toBeInTheDocument()
    expect(within(summary()).getByRole('button', { name: /^Start with / })).toBeInTheDocument()
    expect(within(summary()).queryByRole('button', { name: /^Send/ })).toBeNull()

    // Quinn: 5 each to start, Technical up to 8, a note, Done.
    await user().click(await screen.findByRole('button', { name: /^Quinn Synthetic/ }))
    // TRAK-907: no helper line; the sliders sit at 5 and there is no last time.
    expect(await screen.findAllByRole('slider')).not.toHaveLength(0)
    expect(screen.queryByText(/^Last time/)).toBeNull()
    expect(screen.queryByText(period)).toBeNull()
    setSlider(screen.getAllByRole('slider')[3], 8)
    await user().type(screen.getByLabelText('Note to Quinn and parents'), 'Great first month.')
    expect(screen.queryByText(/Only Quinn sees it/)).toBeNull()
    await user().click(screen.getByRole('button', { name: 'Done' }))
    await toList()
    expect(await within(summary()).findByRole('button', { name: 'Send 1 ready report' })).toBeEnabled()
    expect(within(summary()).getByRole('button', { name: 'Continue with Pat Synthetic' })).toBeInTheDocument()
    expect(within(summary()).getByText('1 of 2 ready to send')).toBeInTheDocument()
    // The chips above the players filter them.
    await user().click(screen.getByRole('button', { name: 'Ready 1' }))
    expect(within(screen.getByRole('list', { name: 'Players' })).queryByText('Pat Synthetic')).toBeNull()
    await user().click(screen.getByRole('button', { name: 'All 2' }))
    // Pat: last time's ratings, Work Rate up to 9: 6.2 to 6.5, which rounds to 7, Good (TRAK-556).
    await user().click(await screen.findByRole('button', { name: /^Pat Synthetic/ }))
    expect(screen.getByText('Last time 7 (Good)')).toBeInTheDocument()
    expect(screen.getAllByText('Last time 6 (Steady)')).toHaveLength(5)
    setSlider(screen.getAllByRole('slider')[0], 9)
    await user().click(screen.getByRole('button', { name: 'Done' }))
    // All ready: Send is the one button left.
    expect(await screen.findByRole('button', { name: 'Send 2 reports' })).toBeEnabled()
    expect(within(summary()).queryByRole('button', { name: /^Continue/ })).toBeNull()
    expect(pat()).toHaveTextContent('Good')
    expect(pat()).toHaveTextContent(', up a band')

    // A failed send keeps everything entered; the next one sends exactly the same.
    failNext = 1
    await sendFrom('Send 2 reports')
    expect(await screen.findByText("Couldn't send the reports. Check your connection and try again; everything you entered is still here.")).toBeInTheDocument()
    expect(pat()).toHaveTextContent('Good')
    await sendFrom('Send 2 reports')
    expect(await screen.findByRole('heading', { name: 'All 2 reports sent' })).toBeInTheDocument()
    // The note as report_note: it goes in both copies (an old page's `note` reaches the player alone).
    const sent = {
      p_plan_id: 'plan-1', p_due_on: due.dueOn, p_objectives: [], p_close: true,
      p_players: [
        { squad_player_id: 'pat', work_rate: 9, tactical: 6, attitude: 6, technical: 6, physical: 6, coachability: 6, report_note: '' },
        { squad_player_id: 'quinn', work_rate: 5, tactical: 5, attitude: 5, technical: 8, physical: 5, coachability: 5, report_note: 'Great first month.' },
      ],
    }
    expect(published).toEqual([sent, sent])
    expect(screen.getByText(`Next report day ${evalDay(due.next!, true)}`)).toBeInTheDocument()
  }, 45_000)

  it('keeps what was entered while the coach is away from the screen', async () => {
    renderApp('/coach/evaluation')
    await user().click(await screen.findByRole('button', { name: /^Quinn Synthetic/ }))
    await user().type(screen.getByLabelText('Note to Quinn and parents'), 'Keep going.')
    await user().click(screen.getByRole('button', { name: 'Done' }))
    cleanup()
    renderApp('/coach/evaluation')
    await user().click(await screen.findByRole('button', { name: /^Quinn Synthetic/ }))
    expect(screen.getByLabelText('Note to Quinn and parents')).toHaveValue('Keep going.')
  }, 30_000)

  it('before its date, says when it opens', async () => {
    evaluations = [{ plan_id: 'plan-1', due_on: expected().due.dueOn! }]
    const { due } = expected()
    renderApp('/coach/evaluation')
    expect(await screen.findByText(new RegExp(`^The next reports open ${evalDay(due.next!, true)}\\.`))).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Players' })).toBeNull()
  }, 30_000)
})

describe('TRAK-364 the rhythm', () => {
  it('step 1 asks how often, shows the report days and the first, and saves it', async () => {
    // TRAK-816: a plan saved as every month reads as every 4 weeks, as the migration moved it.
    plan = { ...plan, shared_at: null, last_shared_at: null, eval_every: 'month' }
    renderApp('/coach/season-plan')
    // TRAK-881: a select in place of the chips.
    expect(await screen.findByRole('combobox', { name: 'Report day every' })).toHaveTextContent('4 weeks')
    expect(screen.getByRole('img', { name: /^Report days: .+ \(next\), .+ \(last\)$/ })).toBeInTheDocument()
    expect(screen.getByText(/^First report \w{3} \d+ \w{3} \d{4}: each player’s six ratings/)).toBeInTheDocument()
    await pickOption('Report day every', '12 weeks')
    await user().click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(patches.at(-1)).toMatchObject({ eval_every: '12w' }))
    expect(patches.at(-1)).not.toHaveProperty('eval_day')
  }, 30_000)

  it('after sharing, View plan says it with an Edit; a new rhythm waits under Not shared yet as the evaluation dates', async () => {
    evaluations = [{ plan_id: 'plan-1', due_on: expected().due.dueOn! }]
    renderApp('/coach/season-plan')
    // 24 Nov: the schedule, its next-report pill, and one Edit schedule screen (TRAK-845: the part is "Season").
    const season = await screen.findByRole('region', { name: 'Season' })
    expect(within(season).getByText(/^Report every 4 weeks, on \w+day$/)).toBeInTheDocument()
    // TRAK-924: the season's weeks as a ruler, each report week sent, due or to come (TRAK-816's line went).
    expect(within(season).getByRole('list', { name: 'Report weeks this season' })).toBeInTheDocument()
    await user().click(within(season).getByRole('button', { name: 'Edit schedule' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Season schedule' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    // TRAK-881: the report days listed under the form.
    expect(within(screen.getByRole('region', { name: 'Report days' })).getAllByRole('listitem').length).toBeGreaterThan(1)
    await pickOption('Report day every', '8 weeks')
    await user().click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Not shared yet: evaluation dates.')).toBeInTheDocument()
    expect(patches).toEqual([{ eval_every: '8w' }])
  }, 30_000)
})

/* TRAK-365 (Season plan 17/18): the evaluation also asks how each open objective is going. Every open objective needs a
   status before Publish; Met closes one and makes room for another; the publish sends it all in one call. */
describe('TRAK-365 objectives in the evaluation', () => {
  const objective = (id: string, title: string, slot: number) => ({
    id, squad_player_id: 'pat', slot, title, source: 'own', season_objective_id: null, status: 'open', retired_at: null, created_at: '2026-09-01T08:00:00Z',
  })
  const ratings = { work_rate: 6, tactical: 6, attitude: 6, technical: 6, physical: 6, coachability: 6, created_at: '2026-08-20T10:00:00Z', published_at: '2026-08-20T10:00:00Z' }

  it('asks Progress for each objective, lets Met free a place for another, and sends it all at once', async () => {
    server.use(
      table('coach_assessments', [{ ...ratings, squad_player_id: 'pat' }, { ...ratings, squad_player_id: 'quinn' }]),
      table('player_objectives', [objective('oa', 'Win it back within 5 seconds', 1), objective('ob', 'Scan before receiving', 2)]),
    )
    const { due } = expected()
    renderApp('/coach/evaluation')
    const list = await screen.findByRole('list', { name: 'Players' })
    expect(within(list).getByRole('button', { name: /^Pat Synthetic/ })).toHaveTextContent('To do')

    await user().click(await screen.findByRole('button', { name: /^Pat Synthetic/ }))
    expect(screen.getByRole('button', { name: 'Answer 2 objectives' })).toBeDisabled()
    const first = screen.getByRole('group', { name: 'Progress on Win it back within 5 seconds' })
    const second = screen.getByRole('group', { name: 'Progress on Scan before receiving' })
    // Two are open, so there is no room to add another yet.
    expect(screen.queryByLabelText('Add another objective')).toBeNull()
    await user().click(within(first).getByRole('button', { name: 'Not yet' }))
    await user().click(within(second).getByRole('button', { name: 'Met' }))
    // Met freed a place: one can be added, then the room is gone again.
    await user().type(await screen.findByLabelText('Add another objective'), 'Run in behind')
    await user().click(screen.getByRole('button', { name: 'Add' }))
    expect(screen.getByText('New: Run in behind')).toBeInTheDocument()
    expect(screen.queryByLabelText('Add another objective')).toBeNull()
    await user().click(screen.getByRole('button', { name: 'Done' }))
    await toList()

    await sendFrom('Send 1 ready report')
    await waitFor(() => expect(published).toHaveLength(1))
    expect(published[0]).toMatchObject({
      p_plan_id: 'plan-1', p_due_on: due.dueOn, p_close: false,
      p_objectives: [{ squad_player_id: 'pat', progress: [
        { player_objective_id: 'oa', status: 'not_yet' }, { player_objective_id: 'ob', status: 'met' },
      ], add: ['Run in behind'] }],
    })
  }, 45_000)

  // TRAK-610: a suggestion once the To-do is done, so this report day is already sent.
  it('shows a stuck objective on Home with its three choices, and Make it simpler sends the easier version', async () => {
    evaluations = [{ plan_id: 'plan-1', due_on: expected().due.dueOn! }]
    const resolved: Record<string, unknown>[] = []
    server.use(
      table('player_objectives', [objective('oa', 'Win it back within 5 seconds', 1)]),
      rpc('stuck_player_objectives', () => [{ player_objective_id: 'oa', squad_player_id: 'pat' }]),
      http.post(`${SUPABASE_URL}/rest/v1/rpc/resolve_stuck_objective`, async ({ request }) => {
        resolved.push(await request.json() as Record<string, unknown>)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderApp('/coach/home')
    const card = (await screen.findByText('Pat is stuck on an objective', {}, { timeout: 5000 })).closest('li')!
    expect(within(card).getByText('“Win it back within 5 seconds”: Not yet three times in a row.')).toBeInTheDocument()
    await user().click(within(card).getByRole('button', { name: 'Choose' }))
    expect(await screen.findByRole('button', { name: 'Keep going' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Swap it' })).toBeInTheDocument()
    await user().click(screen.getByRole('button', { name: 'Make it simpler' }))
    // Prefilled with the current wording: the same wording can't be saved as the easier version.
    expect(screen.getByLabelText('The easier version')).toHaveValue('Win it back within 5 seconds')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await user().clear(screen.getByLabelText('The easier version'))
    await user().type(screen.getByLabelText('The easier version'), 'Win it back within 8 seconds')
    await user().click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(resolved).toEqual([{ p_player_objective_id: 'oa', p_choice: 'simpler', p_title: 'Win it back within 8 seconds' }]))
  }, 30_000)
})

/* TRAK-531 (Reports 8/10, Imad 21 Nov): report day. The coach sends one player's report on its own; the list then says
   Sent and the next send counts only the rest, which it sends without him. TRAK-842: Send sends the ready ones, and
   closes the day when they are all that's left. Each player's objectives start from
   his latest answers since the last report day, and Preview shows his report as Send will store it, note included. */
describe('TRAK-531 report day', () => {
  const objective = (id: string, title: string, slot: number) => ({
    id, squad_player_id: 'pat', slot, title, source: 'own', season_objective_id: null, status: 'open', retired_at: null, created_at: '2026-09-01T08:00:00Z',
  })

  it('sends the one ready player on his own and keeps the day open; the last one closes it', async () => {
    const { due } = expected()
    renderApp('/coach/evaluation')
    await user().click(await screen.findByRole('button', { name: /^Pat Synthetic/ }))
    await user().type(screen.getByLabelText('Note to Pat and parents'), 'Well done.')
    await user().click(screen.getByRole('button', { name: 'Done' }))
    await toList()
    await sendFrom('Send 1 ready report')
    expect(await screen.findByText('Sent to 1 player.')).toBeInTheDocument()
    expect(published).toEqual([{
      p_plan_id: 'plan-1', p_due_on: due.dueOn, p_objectives: [], p_close: false,
      p_players: [{ squad_player_id: 'pat', work_rate: 7, tactical: 6, attitude: 6, technical: 6, physical: 6, coachability: 6, report_note: 'Well done.' }],
    }])
    const list = screen.getByRole('list', { name: 'Players' })
    // TRAK-908: a sent player still opens, to their sent report.
    expect(within(list).getByRole('button', { name: /^Pat Synthetic/ })).toHaveTextContent('Sent')
    expect(screen.getByRole('button', { name: 'Sent 1' })).toBeInTheDocument()
    // His sent report opens in the pop-up, with the day it went and his note.
    server.use(http.get(`${SUPABASE_URL}/rest/v1/report_for_player`, () => HttpResponse.json([{
      squad_player_id: 'pat', evaluation_id: 'ev-sent', sent_at: `${due.dueOn}T09:00:00Z`, note: 'Well done.',
      report: { squad_player_id: 'pat', player_name: 'Pat Synthetic', squad: 'U16', season_starts_on: plan.starts_on, period_from: plan.starts_on,
        report_day: due.dueOn, last_report_day: null, assessments: [], before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 } },
    }])))
    await user().click(within(list).getByRole('button', { name: /^Pat Synthetic/ }))
    const popup = await screen.findByRole('dialog')
    expect(within(popup).getByRole('heading', { name: /^Pat’s \w+ report$/ })).toBeInTheDocument()
    expect(await within(popup).findByText(/^Sent \d+ \w{3}$/)).toBeInTheDocument()
    expect(within(popup).getByRole('region', { name: 'Note from the coach' })).toHaveTextContent('Well done.')
    await closePopup()

    await user().click(within(list).getByRole('button', { name: /^Quinn Synthetic/ }))
    await user().click(screen.getByRole('button', { name: 'Done' }))
    await sendFrom('Send 1 report')
    expect(await screen.findByRole('heading', { name: 'All 2 reports sent' })).toBeInTheDocument()
    expect(published).toHaveLength(2)
    expect(published[1]).toMatchObject({ p_due_on: due.dueOn, p_close: true, p_players: [{ squad_player_id: 'quinn' }] })
  }, 45_000)

  it('starts the objectives from his latest answers, and Preview shows his report with the note', async () => {
    const { due } = expected()
    answers = [
      { player_objective_id: 'oa', status: 'not_yet', coach_assessments: { squad_player_id: 'pat', created_at: new Date(Date.now() - 2 * DAY).toISOString() } },
      { player_objective_id: 'oa', status: 'on_track', coach_assessments: { squad_player_id: 'pat', created_at: new Date(Date.now() - DAY).toISOString() } },
      { player_objective_id: 'ob', status: 'some_progress', coach_assessments: { squad_player_id: 'pat', created_at: new Date(Date.now() - DAY).toISOString() } },
    ]
    server.use(
      table('player_objectives', [objective('oa', 'Win it back within 5 seconds', 1), objective('ob', 'Scan before receiving', 2)]),
      rpc('coach_player_report', ({ p_report_day }) => ({
        squad_player_id: 'pat', player_name: 'Pat Synthetic', squad: 'U16', season_starts_on: plan.starts_on, period_from: plan.starts_on,
        report_day: p_report_day, last_report_day: null, assessments: [], before_season: null, matches: [],
        objectives: [{ id: 'oa', title: 'Win it back within 5 seconds', at_last_report: null, now: null }], trainings: { attended: 0, total: 0 },
      })),
    )
    renderApp('/coach/evaluation')
    const list = await screen.findByRole('list', { name: 'Players' })
    expect(within(list).getByRole('button', { name: /^Pat Synthetic/ })).toHaveTextContent('To do')

    await user().click(within(list).getByRole('button', { name: /^Pat Synthetic/ }))
    // His answers since the last report day are already set, so Done is there to press.
    expect(screen.getByRole('button', { name: 'Done' })).toBeEnabled()
    await user().type(screen.getByLabelText('Note to Pat and parents'), 'Keep scanning.')
    await user().click(screen.getByRole('button', { name: 'Preview' }))
    expect(await screen.findByRole('heading', { name: /^Pat’s \w+ report$/ })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Note from the coach' })).toHaveTextContent('Keep scanning.')
    // TRAK-908: a pop-up over his sheet; Close returns to it with nothing lost.
    await closePopup()
    expect(screen.getByLabelText('Note to Pat and parents')).toHaveValue('Keep scanning.')

    await user().click(await screen.findByRole('button', { name: 'Done' }))
    await toList()
    await sendFrom('Send 1 ready report')
    await waitFor(() => expect(published).toHaveLength(1))
    expect(published[0]).toMatchObject({
      p_due_on: due.dueOn, p_close: false,
      p_objectives: [{ squad_player_id: 'pat', progress: [
        { player_objective_id: 'oa', status: 'on_track' }, { player_objective_id: 'ob', status: 'some_progress' },
      ], add: [] }],
    })
  }, 45_000)
})

describe('TRAK-821: the coach reads the self-reflections', () => {
  const objective = (id: string, title: string) => ({ id, squad_player_id: 'pat', title, source: 'library', season_objective_id: null,
    created_at: '2026-09-01T08:00:00Z', status: 'open', retired_at: null })
  const pats = (next: Record<string, unknown> = { next_title: 'Wins their headers', next_band: 'physical', next_position: null }) => ({
    squad_player_id: 'pat', objectives: [{ objective_id: 'o1', word: 'some_progress' }], best: ['Long passing'], hard: ['Going up for headers'],
    hard_why: 'Taller players', sent_at: new Date().toISOString(), ...next })

  it('the day shows how many are in; Remind asks for the rest, once', async () => {
    idpOn = true
    reflections = [pats()]
    renderApp('/coach/evaluation')
    // TRAK-906: in the day's card, with Remind beside it.
    const card = await screen.findByRole('region', { name: 'Report day' }, { timeout: 5000 })
    const count = await within(card).findByText(/^1 of 2 self-reflections in/)
    await user().click(within(count).getByRole('button', { name: 'Remind 1' }))
    expect(await within(count).findByText('Reminded')).toBeInTheDocument()
    expect(within(count).queryByRole('button', { name: /Remind/ })).toBeNull()
    expect(reminded).toEqual([{ p_squad: 'U16', p_report_day: expected().due.dueOn }])
  }, 30_000)

  it("a player's page: theirs in full; Add makes their choice an objective, and it goes with the report", async () => {
    idpOn = true
    reflections = [pats()]
    server.use(table('player_objectives', [objective('o1', 'Scans before receiving')]))
    renderApp('/coach/evaluation')
    await user().click(await screen.findByRole('button', { name: /^Pat Synthetic/ }, { timeout: 5000 }))
    const theirs = await screen.findByRole('region', { name: "Pat's self-reflection" })
    expect(within(theirs).getByText('Went best')).toBeInTheDocument()
    expect(within(theirs).getByText('Long passing')).toBeInTheDocument()
    expect(within(theirs).getByText('Found hard, or stays away from')).toBeInTheDocument()
    expect(within(theirs).getByText('Taller players')).toBeInTheDocument()
    expect(within(theirs).getByText('Wants to work on: Physical')).toBeInTheDocument()
    await user().click(within(theirs).getByRole('button', { name: 'Add' }))
    expect(within(theirs).getByText('Added')).toBeInTheDocument()
    expect(screen.getByText('New: Wins their headers')).toBeInTheDocument()

    // His word on the objective waits for the coach's.
    expect(screen.getByText("Pat's answer shows after yours")).toBeInTheDocument()
    const progress = screen.getByRole('group', { name: 'Progress on Scans before receiving' })
    await user().click(within(progress).getByRole('button', { name: 'On track' }))
    expect(screen.queryByText("Pat's answer shows after yours")).toBeNull()
    expect(screen.getByText('Pat:').parentElement).toHaveTextContent('Pat: Some progressTalk first')
    await user().click(within(progress).getByRole('button', { name: 'Some progress' }))
    expect(screen.getByText('Same answer')).toBeInTheDocument()

    await user().click(screen.getByRole('button', { name: 'Done' }))
    await toList()
    await sendFrom('Send 1 ready report')
    await waitFor(() => expect(published).toHaveLength(1))
    expect((published[0] as { p_objectives: unknown }).p_objectives).toEqual([
      { squad_player_id: 'pat', progress: [{ player_objective_id: 'o1', status: 'some_progress' }], add: ['Wins their headers'] }])
  }, 30_000)

  it('Add is refused with two objectives set; a player who hasn\'t sent has no card', async () => {
    idpOn = true
    reflections = [pats()]
    server.use(table('player_objectives', [objective('o1', 'Scans before receiving'), objective('o2', 'Holds the line together')]))
    renderApp('/coach/evaluation')
    await user().click(await screen.findByRole('button', { name: /^Pat Synthetic/ }, { timeout: 5000 }))
    const theirs = await screen.findByRole('region', { name: "Pat's self-reflection" })
    await user().click(within(theirs).getByRole('button', { name: 'Add' }))
    expect(within(theirs).getByText('Two at a time. Mark one Met, or remove one.')).toBeInTheDocument()
    expect(screen.queryByText('New: Wins their headers')).toBeNull()
    await user().click(screen.getByRole('button', { name: 'Quinn Synthetic, To do' }))
    expect(await screen.findByRole('heading', { name: 'Quinn Synthetic' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: "Quinn's self-reflection" })).toBeNull()
  }, 30_000)

  it('with idp off, none of it, and nothing read', async () => {
    reflections = [pats()]
    renderApp('/coach/evaluation')
    await user().click(await screen.findByRole('button', { name: /^Pat Synthetic/ }, { timeout: 5000 }))
    expect(screen.queryByRole('region', { name: "Pat's self-reflection" })).toBeNull()
    await toList()
    expect(screen.queryByText(/self-reflections in/)).toBeNull()
    expect(reads).not.toContain('/rest/v1/player_reflections')
  }, 30_000)
})

// TRAK-1004: since report day offers the topics' practices, these give Running with the ball (tec02), Beating a player
// (tec03) and Ball control (tec01); last time's Skipping is an old drill, still named.
describe('TRAK-826: the coach gives homework', () => {
  const objectivesOf = () => (published[0] as { p_objectives: unknown }).p_objectives
  const openPat = async () => {
    renderApp('/coach/evaluation')
    await user().click(await screen.findByRole('button', { name: /^Pat Synthetic/ }, { timeout: 5000 }))
    return screen.findByRole('slider', { name: 'Technical' })
  }

  it('is offered only on a low band: a drill and how often, until the next report day, and it goes with the report', async () => {
    idpOn = true
    const technical = await openPat()
    expect(screen.queryByRole('button', { name: /^Give homework/ })).toBeNull()
    setSlider(technical, 4)
    expect(await screen.findAllByRole('button', { name: /^Give homework/ })).toHaveLength(1)
    await user().click(screen.getByRole('button', { name: 'Give homework for Technical' }))
    const sheet = await screen.findByRole('dialog', { name: 'Homework: Technical' })
    const set = within(sheet).getByRole('button', { name: 'Set homework' })
    expect(set).toBeDisabled()
    await user().click(within(sheet).getByRole('radio', { name: 'Running with the ball' }))
    await user().click(within(sheet).getByRole('button', { name: '3× a week' }))
    await user().click(set)
    const next = evaluationDates({ startsOn: plan.starts_on as string, endsOn: plan.ends_on as string, every: '4w' }).find(d => d > expected().due.dueOn!)!
    expect(await screen.findByText('Running with the ball')).toBeInTheDocument()
    expect(screen.getByText(`3× a week until ${evalDay(next)}`)).toBeInTheDocument()
    // Preview shows it in the report, as Send will give it.
    server.use(rpc('coach_player_report', ({ p_report_day }) => ({
      squad_player_id: 'pat', player_name: 'Pat Synthetic', squad: 'U16', season_starts_on: plan.starts_on, period_from: plan.starts_on,
      report_day: p_report_day, last_report_day: null, assessments: [], before_season: null, matches: [], objectives: [],
      trainings: { attended: 0, total: 0 }, homework: [], last_homework: [] })))
    await user().click(screen.getByRole('button', { name: 'Preview' }))
    const inReport = await screen.findByRole('list', { name: 'Homework' })
    expect(inReport).toHaveTextContent('Technical')
    expect(inReport).toHaveTextContent('Running with the ball')
    expect(inReport).toHaveTextContent(`3× a week until ${evalDay(next)}`)
    await closePopup()
    await user().click(await screen.findByRole('button', { name: 'Done' }))
    await toList()
    await sendFrom('Send 1 ready report')
    await waitFor(() => expect(published).toHaveLength(1))
    expect(objectivesOf()).toEqual([{ squad_player_id: 'pat', progress: [], add: [], homework: [{ area: 'technical', drill: 'tec02', per_week: 3 }] }])
  }, 30_000)

  it('raising the band removes it, and the bin takes it away', async () => {
    idpOn = true
    const technical = await openPat()
    setSlider(technical, 3)
    await user().click(await screen.findByRole('button', { name: 'Give homework for Technical' }))
    const sheet = await screen.findByRole('dialog', { name: 'Homework: Technical' })
    await user().click(within(sheet).getByRole('radio', { name: 'Beating a player' }))
    await user().click(within(sheet).getByRole('button', { name: 'Set homework' }))
    expect(await screen.findByText('Beating a player')).toBeInTheDocument()
    setSlider(technical, 5)
    expect(screen.queryByText('Beating a player')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Give homework/ })).toBeNull()
    setSlider(technical, 4)
    await user().click(await screen.findByRole('button', { name: 'Remove Technical homework' }))
    expect(screen.getByRole('button', { name: 'Give homework for Technical' })).toBeInTheDocument()
    setSlider(technical, 5)
    await user().click(screen.getByRole('button', { name: 'Done' }))
    await toList()
    await sendFrom('Send 1 ready report')
    await waitFor(() => expect(published).toHaveLength(1))
    expect(objectivesOf()).toEqual([])
  }, 30_000)

  it('shows last time\'s homework under its band with how much was done', async () => {
    idpOn = true
    const dates = evaluationDates({ startsOn: plan.starts_on as string, endsOn: plan.ends_on as string, every: '4w' })
    const past = dates.filter(d => d <= daysFromNow(0))
    evaluations = [{ id: 'ev-0', plan_id: 'plan-1', due_on: past.at(-2)!, closed_at: new Date().toISOString() }]
    homework = [{ id: 'h1', squad_player_id: 'pat', area: 'physical', drill: 'skipping', per_week: 3, starts_on: past.at(-2), ends_on: past.at(-1),
      homework_done: [{ week: 0 }, { week: 0 }, { week: 2 }], squad_players: { player_name: 'Pat Synthetic', age_group: 'U16' } }]
    await openPat()
    expect(await screen.findByText('Last homework: Skipping, 3 × 1 minute, done 3 of 12')).toBeInTheDocument()
  }, 30_000)

  it('none at the season\'s last report day: there is no next one to run until', async () => {
    idpOn = true
    plan = { ...plan, ends_on: daysFromNow(-1) }
    setSlider(await openPat(), 2)
    expect(screen.getByRole('slider', { name: 'Technical' })).toHaveAttribute('aria-valuenow', '2')
    expect(screen.queryByRole('button', { name: /^Give homework/ })).toBeNull()
  }, 30_000)

  it('a refusal says why, in the coach\'s words', async () => {
    idpOn = true
    server.use(http.post(`${SUPABASE_URL}/rest/v1/rpc/publish_evaluation_with_objectives`, () =>
      HttpResponse.json({ code: '22023', message: "No homework after the season's last report day" }, { status: 400 })))
    setSlider(await openPat(), 4)
    await user().click(await screen.findByRole('button', { name: 'Give homework for Technical' }))
    const sheet = await screen.findByRole('dialog', { name: 'Homework: Technical' })
    await user().click(within(sheet).getByRole('radio', { name: 'Ball control' }))
    await user().click(within(sheet).getByRole('button', { name: 'Set homework' }))
    await user().click(await screen.findByRole('button', { name: 'Done' }))
    await toList()
    await sendFrom('Send 1 ready report')
    expect(await screen.findByText(/No homework after the season's last report day/)).toBeInTheDocument()
  }, 30_000)

  it('none with idp off, and nothing read', async () => {
    setSlider(await openPat(), 2)
    expect(screen.queryByRole('button', { name: /^Give homework/ })).toBeNull()
    expect(reads).not.toContain('/rest/v1/player_homework')
  }, 30_000)
})

// TRAK-1032: homework is offered by the player's age, so the day waits for the ages and says when they didn't load.
describe("TRAK-1032: the players' ages", () => {
  const AGES = `${SUPABASE_URL}/rest/v1/rpc/coach_player_birth_dates`
  const born = () => HttpResponse.json([{ squad_player_id: 'pat', date_of_birth: daysFromNow(-5700) }])
  const pat = () => screen.findByRole('button', { name: /^Pat Synthetic/ }, { timeout: 5000 })

  it('the outline until they are in, with everything else there', async () => {
    idpOn = true
    let arrive = () => {}
    const held = new Promise<void>(done => { arrive = done })
    server.use(http.post(AGES, async () => { await held; return born() }))
    renderApp('/coach/evaluation')
    await waitFor(() => expect(reads).toContain('/rest/v1/rpc/coach_player_birth_dates'), { timeout: 5000 })
    await expect(screen.findByRole('button', { name: /^Pat Synthetic/ }, { timeout: 1500 })).rejects.toThrow()
    expect(screen.getByRole('status', { name: 'Loading your reports…' })).toBeInTheDocument()
    arrive()
    expect(await pat()).toBeInTheDocument()
  }, 30_000)

  it('a failed read says so, and Retry reads them again', async () => {
    idpOn = true
    let down = true
    server.use(http.post(AGES, () => (down ? HttpResponse.json({ message: 'down' }, { status: 500 }) : born())))
    renderApp('/coach/evaluation')
    const retry = await screen.findByRole('button', { name: 'Retry' }, { timeout: 15_000 })
    expect(screen.queryByRole('button', { name: /^Pat Synthetic/ })).toBeNull()
    down = false
    await user().click(retry)
    expect(await pat()).toBeInTheDocument()
  }, 30_000)

  it('with idp off they are never read, and the day opens', async () => {
    renderApp('/coach/evaluation')
    expect(await pat()).toBeInTheDocument()
    expect(reads).not.toContain('/rest/v1/rpc/coach_player_birth_dates')
  }, 30_000)

  it('a squad whose players have just left has no ages to wait for, and the day opens', async () => {
    idpOn = true
    // The squads were read a moment before the roster.
    server.use(http.get(`${SUPABASE_URL}/rest/v1/squad_players`, ({ request }) =>
      HttpResponse.json(new URL(request.url).searchParams.get('select') === 'age_group,status' ? [{ age_group: 'U16', status: 'active' }] : [])))
    renderApp('/coach/evaluation')
    expect(await screen.findByText('Nobody in U16 can get a report yet.', {}, { timeout: 5000 })).toBeInTheDocument()
  }, 30_000)
})
