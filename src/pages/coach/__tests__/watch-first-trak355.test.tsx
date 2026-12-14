/**
 * TRAK-355 (Season plan 7/18, spec TRAK-348): watch first. The coach sets the squad's reminder (trainings offered only
 * where the squad has them, Tarek 6 Nov), watches a player instead of setting them up, and Squad shows them as
 * Watching. When the reminder is due, Home's Needs you brings them back, and the card opens Positions with their sheet
 * open; once they're set up, the card goes. TRAK-795 (Kostas, 11 Dec): watching means "no position yet". Not yet
 * watches only players without one, placing a player ends the watch, Watch first is offered only until a position is
 * picked, and Player objectives keeps everyone in their line. Synthetic people; the stand-in backend remembers what's
 * saved, as the database would.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { forgetScreens } from '@/lib/screen-memory'

type Row = { id: string; coach_user_id: string; player_name: string; age_group: string; status: string; shirt_number: number; position: string | null; created_at: string; linked_player_id: string | null }
type Watch = { squad_player_id: string; since: string }

let n = 0
let COACH = { id: 'coach-355' }
let squad: Row[] = []
let watches: Watch[] = []
let held: { id: string; squad_player_id: string; title: string; source: string; season_objective_id: string | null; created_at: string }[] = []
let plan = { id: 'plan-1', squad: 'U16', starts_on: null, ends_on: null, shared_at: null, positions_known: 'yes', watch_rule: 'w2' }
let watchCalls: string[][] = []
let ruleWrites: unknown[] = []
let trainings: { squad: string | null; status: string }[] = []

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
const recentlyAssessed = (...ids: string[]) => table('coach_assessments', ids.map(id => ({ squad_player_id: id, coach_user_id: COACH.id,
  created_at: new Date(Date.now() - 86400_000).toISOString(), published_at: new Date(Date.now() - 86400_000).toISOString() })))
const child = (i: number, name: string, position: string | null): Row => ({
  id: `p${i}`, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active',
  shirt_number: i, position, created_at: '2026-10-01T08:00:00Z', linked_player_id: `child-${i}`,
})

beforeEach(() => {
  localStorage.clear()
  COACH = { id: `coach-355-${++n}` }
  squad = [child(1, 'Omar Synthetic', null), child(2, 'Bea Synthetic', 'Defender'), child(3, 'Cal Synthetic', 'Attacker'), child(4, 'Dee Synthetic', 'Midfielder')]
  watches = []
  held = [{ id: 'o1', squad_player_id: 'p3', title: 'Runs in behind', source: 'library', season_objective_id: null, created_at: '2026-11-01T08:00:00Z' }]
  plan = { id: 'plan-1', squad: 'U16', starts_on: null, ends_on: null, shared_at: null, positions_known: 'yes', watch_rule: 'w2' }
  watchCalls = []
  ruleWrites = []
  trainings = []
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Synthetic Coach', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null, time_zone: 'Asia/Dubai' }]),
    http.get(`${SUPABASE_URL}/rest/v1/squad_players`, () => HttpResponse.json(squad)),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', args => args.p_feature !== 'squad_grid' && args.p_feature !== 'idp'), // TRAK-716: the clustered list, not the picture tiles; TRAK-831: idp off, the lists
    http.get(`${SUPABASE_URL}/rest/v1/season_plans`, () => HttpResponse.json([plan])),
    http.patch(`${SUPABASE_URL}/rest/v1/season_plans`, async ({ request }) => {
      const body = await request.json() as { watch_rule?: string }
      ruleWrites.push(body)
      plan = { ...plan, ...body } as typeof plan
      return new HttpResponse(null, { status: 204 })
    }),
    table('season_objectives', []),
    http.get(`${SUPABASE_URL}/rest/v1/player_watches`, () => HttpResponse.json(watches)),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/watch_players`, async ({ request }) => {
      const { p_squad_player_ids: ids } = await request.json() as { p_squad_player_ids: string[] }
      watchCalls.push(ids)
      // As the database does: a player with objectives, or a position (TRAK-795), isn't watched.
      const watched = ids.filter(id => !held.some(o => o.squad_player_id === id) && !squad.find(p => p.id === id)?.position)
      watches = [...watches.filter(w => !watched.includes(w.squad_player_id)), ...watched.map(id => ({ squad_player_id: id, since: new Date().toISOString() }))]
      return HttpResponse.json(watched.length)
    }),
    http.get(`${SUPABASE_URL}/rest/v1/player_objectives`, () => HttpResponse.json(held)),
    // As the database does: placing a player ends their watch (TRAK-795).
    http.post(`${SUPABASE_URL}/rest/v1/rpc/set_player_position`, async ({ request }) => {
      const { p_squad_player_id: id, p_position: position } = await request.json() as { p_squad_player_id: string; p_position: string }
      squad = squad.map(p => (p.id === id ? { ...p, position } : p))
      watches = watches.filter(w => w.squad_player_id !== id)
      return HttpResponse.json(position)
    }),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/save_player_position_and_roles`, async ({ request }) => {
      const { p_squad_player_id: id, p_position: position } = await request.json() as { p_squad_player_id: string; p_position: string }
      squad = squad.map(p => (p.id === id ? { ...p, position } : p))
      watches = watches.filter(w => w.squad_player_id !== id)
      return new HttpResponse(null, { status: 204 })
    }),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/save_player_objectives`, async ({ request }) => {
      const body = await request.json() as { p_squad_player_id: string; p_objectives: { title: string; source: string; season_objective_id: string | null }[] }
      held = [...held.filter(o => o.squad_player_id !== body.p_squad_player_id), ...body.p_objectives.map((o, i) => ({ ...o, id: `o-${body.p_squad_player_id}-${i}`, squad_player_id: body.p_squad_player_id, created_at: new Date().toISOString() }))]
      // As the database does: objectives end the watch.
      if (body.p_objectives.length) watches = watches.filter(w => w.squad_player_id !== body.p_squad_player_id)
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) =>
      HttpResponse.json(new URL(request.url).searchParams.get('event_type') === 'eq.training' ? trainings : [])),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('squad_player_also_plays', []),
    table('squad_player_roles', []),
    table('training_notes', []),
    table('squad_player_profiles', []),
    rpc('coach_player_birth_dates', () => []),
    rpc('coach_squad_season', () => []),
    table('coach_assessments', []),
    table('coach_assessment_notes', []),
    table('coach_shared_feedback', []),
    table('event_absences', []),
    table('event_confirmations', []),
    table('notification_settings', []),
    table('game_plans', []),
    table('game_evaluations', []),
    rpc('game_plan_changes', () => []),
    http.get(`${SUPABASE_URL}/rest/v1/game_shares`, () => HttpResponse.json([])),
  )
})
afterEach(() => { cleanup(); forgetScreens(); localStorage.clear() })

const user = () => userEvent.setup()
const rulePicker = () => screen.getByRole('group', { name: /^Remind me/ })

describe('TRAK-355 watch first', () => {
  it('Not yet watches the players without a position, and the reminder is the squad\'s: weeks only where it has no trainings', async () => {
    plan = { ...plan, positions_known: null as unknown as string }
    renderApp('/coach/season-plan/positions')
    await user().click(await screen.findByRole('radio', { name: /^Not yet/ }))
    await user().click(screen.getByRole('button', { name: 'Continue' }))
    // TRAK-795: Omar is the only one without a position.
    await waitFor(() => expect(watchCalls).toEqual([['p1']]))
    expect(await screen.findByText('Watching 1 player first. Nothing goes out until you share the plan.')).toBeInTheDocument()
    // No trainings on the schedule or in the register: weeks only.
    await waitFor(() => expect(within(rulePicker()).getAllByRole('button').map(b => b.textContent)).toEqual(['1 week', '2 weeks', '4 weeks']))
    expect(within(rulePicker()).getByRole('button', { name: '2 weeks' })).toHaveAttribute('aria-pressed', 'true')
    await user().click(within(rulePicker()).getByRole('button', { name: '4 weeks' }))
    // The answer saved first; then the reminder.
    await waitFor(() => expect(ruleWrites).toEqual([{ positions_known: 'not_yet' }, { watch_rule: 'w4' }]))
  }, 30_000)

  it('offers trainings where the squad has them on its schedule', async () => {
    plan = { ...plan, positions_known: 'not_yet' }
    trainings = [{ squad: 'U16', status: 'scheduled' }]
    watches = [{ squad_player_id: 'p1', since: daysAgo(1) }]
    renderApp('/coach/season-plan/positions')
    await waitFor(() => expect(within(rulePicker()).getAllByRole('button').map(b => b.textContent)).toEqual(['1 week', '2 weeks', '4 weeks', '2 trainings', '4 trainings']))
  })

  it('Watch first from the position sheet, only until a position is picked; Squad shows Watching', async () => {
    renderApp('/coach/season-plan/positions')
    // A placed player's sheet has no Watch first.
    await user().click(await screen.findByRole('button', { name: /^Bea Synthetic/ }))
    const bea = await screen.findByRole('dialog', { name: "Bea's position and roles" })
    expect(within(bea).queryByRole('button', { name: 'Watch first' })).toBeNull()
    await user().click(within(bea).getByRole('button', { name: 'Cancel' }))
    // Omar has none: Watch first is there until a position is picked, and back once it's taken off again.
    await user().click(await screen.findByRole('button', { name: /^Omar Synthetic/ }))
    const omar = await screen.findByRole('dialog', { name: "Omar's position and roles" })
    await user().click(within(omar).getByRole('button', { name: 'Defender' }))
    expect(within(omar).queryByRole('button', { name: 'Watch first' })).toBeNull()
    await user().click(within(omar).getByRole('button', { name: 'Cancel' }))
    await user().click(await screen.findByRole('button', { name: /^Omar Synthetic/ }))
    const again = await screen.findByRole('dialog', { name: "Omar's position and roles" })
    await user().click(within(again).getByRole('button', { name: 'Watch first' }))
    await waitFor(() => expect(watchCalls).toEqual([['p1']]))
    expect(await screen.findByText(/^Watching 1 player: Trak reminds you after 2 weeks/)).toBeInTheDocument()

    cleanup()
    renderApp('/coach/squad')
    expect(await screen.findByRole('button', { name: /Omar Synthetic/ })).toHaveTextContent('Watching')
  }, 30_000)

  // TRAK-795: Kostas's U17 (11 Dec). Not yet, then everyone placed: nobody is watched any more, and Player objectives
  // shows every player in their line, with no Watching list and no Watch first.
  it('placing a watched player ends the watch, and Player objectives keeps everyone in their line', async () => {
    watches = [{ squad_player_id: 'p1', since: daysAgo(1) }]
    renderApp('/coach/season-plan/positions')
    const row = (await screen.findByRole('button', { name: /^Omar Synthetic/ })).closest('li')!
    expect(row).toHaveTextContent('Watching')
    await user().click(within(row).getByRole('button', { name: 'Goalkeeper' }))
    await waitFor(() => expect(watches).toEqual([]))
    await waitFor(() => expect(screen.getByRole('button', { name: /^Omar Synthetic/ }).closest('li')).not.toHaveTextContent('Watching'))

    cleanup()
    // A watch left from before a position was set doesn't count either.
    watches = [{ squad_player_id: 'p2', since: daysAgo(1) }, { squad_player_id: 'p4', since: daysAgo(20) }]
    renderApp('/coach/season-plan/objectives')
    const defenders = await screen.findByRole('region', { name: /^Defenders/ })
    expect(within(defenders).getByRole('button', { name: /^Bea Synthetic/ })).not.toHaveTextContent('Watching')
    expect(screen.getByRole('region', { name: /^Midfielders/ })).toHaveTextContent('Dee Synthetic')
    expect(screen.queryByRole('region', { name: /^Watching/ })).toBeNull()
    expect(screen.queryByRole('region', { name: /^Ready to set up/ })).toBeNull()
    await user().click(within(defenders).getByRole('button', { name: /^Bea Synthetic/ }))
    const sheet = await screen.findByRole('dialog', { name: "Bea's objectives" })
    expect(within(sheet).queryByRole('button', { name: /^(Watch first|Keep watching)$/ })).toBeNull()
  }, 30_000)

  it('when the reminder is due, Home brings the player back; the card opens Positions with their sheet, and placing them ends it', async () => {
    watches = [{ squad_player_id: 'p1', since: daysAgo(15) }]
    // TRAK-610: a suggestion once nobody is unplaced or due an assessment (the Players jobs' order). TRAK-795: Omar,
    // watched, isn't counted as needing a position.
    server.use(recentlyAssessed('p1', 'p2', 'p3', 'p4'))
    renderApp('/coach/home')
    // TRAK-494 (Kostas, 20 Nov): the title says why; the line under it, who.
    const card = await screen.findByText('Watched 2 weeks', {}, { timeout: 5000 })
    expect(screen.getByText('Set Omar up')).toBeInTheDocument()
    expect(screen.queryByText('1 player needs a position')).toBeNull()
    await user().click(within(card.closest('li, article, section, div[role="listitem"]') ?? document.body).getAllByRole('button', { name: 'Set up' })[0])
    await waitFor(() => expect(window.location.pathname).toBe('/coach/season-plan/positions'))
    const sheet = await screen.findByRole('dialog', { name: "Omar's position and roles" })
    expect(within(sheet).getByRole('button', { name: 'Keep watching' })).toBeInTheDocument()
    await user().click(within(sheet).getByRole('button', { name: 'Goalkeeper' }))
    await user().click(within(sheet).getByRole('button', { name: /^Save/ }))
    await waitFor(() => expect(watches).toEqual([]))

    cleanup()
    renderApp('/coach/home')
    await screen.findByRole('region', { name: 'To-do' }, { timeout: 5000 })
    expect(screen.queryByText('Set Omar up')).toBeNull()
  }, 30_000)

  // TRAK-795: a player still being watched isn't counted as needing a position until their reminder is due; a player
  // nobody watches still is (the next test).
  it('Home doesn\'t count a watched player as needing a position before their reminder', async () => {
    watches = [{ squad_player_id: 'p1', since: daysAgo(1) }]
    server.use(recentlyAssessed('p1', 'p2', 'p3', 'p4'))
    renderApp('/coach/home')
    await screen.findByRole('region', { name: 'To-do' }, { timeout: 5000 })
    // Let the watches arrive before deciding nothing shows.
    await waitFor(() => expect(screen.queryByText('Set Omar up')).toBeNull())
    expect(screen.queryByText('1 player needs a position')).toBeNull()
  }, 30_000)

  it('Home still counts an unwatched player with no position', async () => {
    server.use(recentlyAssessed('p1', 'p2', 'p3', 'p4'))
    renderApp('/coach/home')
    const row = (await screen.findByText('1 player needs a position', {}, { timeout: 5000 })).closest('li')!
    await user().click(within(row).getByRole('button', { name: 'Place them' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/season-plan/positions'))
  }, 30_000)
})
