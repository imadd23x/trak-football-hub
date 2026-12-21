/**
 * TRAK-944 (Tarek, 20 Dec): a benched player goes back on the pitch in one move. Their card, where "Move to bench" was,
 * now has "Move to the pitch": select a place, and they start there; whoever played there goes to the bench. The same
 * card on a phone (a bottom sheet) and a laptop (beside the pitch). A child whose family said they can't make it isn't
 * offered it. Every child here is a midfielder. Test people are named after footballers.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { listOptions, pickOption } from '@/test/arc-select'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const phoneTZ = process.env.TZ
beforeAll(() => { process.env.TZ = 'Asia/Dubai' })
afterAll(() => { process.env.TZ = phoneTZ })

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
let n = 0
let COACH = { id: 'coach-944' }

function game() {
  const kickOff = Math.ceil((Date.now() + 5 * DAY) / MINUTE) * MINUTE
  const at = new Date(kickOff + 4 * 60 * MINUTE).toISOString()
  return {
    id: 'g1', coach_user_id: COACH.id, squad: 'U16', title: 'vs Parkview Athletic', event_type: 'match', published: true, status: 'scheduled',
    starts_at: new Date(kickOff).toISOString(), ends_at: new Date(kickOff + 90 * MINUTE).toISOString(),
    event_date: at.slice(0, 10), start_time: `${at.slice(11, 16)}:00`, end_time: null, meet_time: null,
    opponent: 'Parkview Athletic', home_away: 'home', venue: 'Rehearsal Park', kit: null, kit_snapshot: null,
    family_note: null, notes: null, series_id: null, training_themes: [], cancel_reason: null,
  }
}
const child = (id: string, name: string, shirt: number) =>
  ({ id, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active', shirt_number: shirt, position: 'Midfielder', created_at: '2026-10-01T08:00:00Z' })

/** The plan and its line-up as the database keeps them; Save draft's rows are kept in `saves`. */
function store() {
  const saves: Record<string, unknown>[][] = []
  server.use(
    table('season_plans', []),
    table('game_plans', []),
    http.post(`${SUPABASE_URL}/rest/v1/game_plans`, () => new HttpResponse(null, { status: 201 })),
    table('game_plan_players', []),
    http.post(`${SUPABASE_URL}/rest/v1/game_plan_players`, async ({ request }) => {
      saves.push(await request.json() as Record<string, unknown>[])
      return new HttpResponse(null, { status: 201 })
    }),
  )
  return saves
}

beforeEach(() => {
  COACH = { id: `coach-944-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', [
      child('zagorakis', 'Theodoros Zagorakis', 7), child('basinas', 'Angelos Basinas', 6), child('nikopolidis', 'Antonios Nikopolidis', 1),
    ]),
    // Nikopolidis's family said he can't make it.
    table('event_confirmations', []),
    table('event_absences', [{ squad_player_id: 'nikopolidis' }]),
    rpc('coach_squad_player_consent_required', () => false),
    table('coach_assessments', []),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('coach_calendar_events', [game()]),
    rpc('feature_on', () => true),
    table('game_evaluations', []),
    table('game_evaluation_players', []),
    table('game_evaluation_notes', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
    table('squad_player_also_plays', []),
    table('squad_player_roles', []),
    table('squad_player_profiles', []),
    table('formation_copies', []),
    // No default formation to load, and no player pictures.
    rpc('load_default_formation', () => null),
    http.post(`${SUPABASE_URL}/storage/v1/object/sign/player-pictures`, () => HttpResponse.json([])),
  )
})
afterEach(() => { cleanup(); localStorage.clear() })

async function openLineUp(user: ReturnType<typeof userEvent.setup>) {
  renderApp('/coach/matches/g1?tab=plan')
  await user.click(await screen.findByRole('button', { name: 'Next: Line-up and jobs' }))
  return screen.findByRole('group', { name: /^4-4-2, starting players/ })
}
const slot = (number: number) => screen.getByRole('button', { name: new RegExp(`slot ${number}(,|$)`, 'i') })
const bench = () => screen.getByRole('tabpanel', { name: /^Bench/ })

describe('TRAK-944: a benched player goes back on the pitch in one move', { timeout: 30_000 }, () => {
  it('Move to bench, then Move to the pitch from the same card; a taken place sends its player to the bench; it saves', async () => {
    const user = userEvent.setup()
    const saves = store()
    await openLineUp(user)
    // Zagorakis starts at slot 3, then the coach benches him.
    await user.click(slot(3))
    await user.click(screen.getByRole('combobox', { name: 'Who plays here?' }))
    await user.click(await screen.findByRole('option', { name: /^Theodoros Zagorakis/ }))
    await user.click(screen.getByRole('button', { name: 'Move to bench' }))
    expect(slot(3)).toHaveAccessibleName('Slot 3, empty')

    // His card stays open, and says how back: every place, with who plays there.
    const places = await listOptions('Move to the pitch')
    expect(places).toHaveLength(11)
    expect(places[0]).toBe('Goalkeeper, slot 1')
    await pickOption('Move to the pitch', 'Defender, slot 3')
    expect(slot(3)).toHaveAccessibleName(/^Theodoros Zagorakis, slot 3/)
    expect(screen.getByRole('button', { name: 'Move to bench' })).toBeInTheDocument()

    // From the Bench list: Basinas takes slot 3, and Zagorakis goes to the bench.
    await user.click(within(bench()).getByRole('button', { name: /^Angelos Basinas, bench/ }))
    await pickOption('Move to the pitch', 'Defender, slot 3 (Theodoros Zagorakis)')
    expect(slot(3)).toHaveAccessibleName(/^Angelos Basinas, slot 3/)
    expect(within(bench()).getByRole('button', { name: /^Theodoros Zagorakis, bench/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()
    const rows = Object.fromEntries(saves.at(-1)!.map(row => [row.squad_player_id, [row.role, row.slot]]))
    expect(rows).toMatchObject({ basinas: ['starter', 3], zagorakis: ['bench', null] })
  })

  it('a child whose family said they can\'t make it is not offered the pitch', async () => {
    const user = userEvent.setup()
    store()
    await openLineUp(user)
    await user.click(screen.getByRole('tab', { name: /^Not attending/ }))
    await user.click(within(screen.getByRole('tabpanel', { name: /^Not attending/ })).getByRole('button', { name: /^Antonios Nikopolidis/ }))
    expect(screen.queryByRole('combobox', { name: 'Move to the pitch' })).toBeNull()
  })
})
