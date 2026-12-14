/**
 * TRAK-831 (IDP 21/27, index TRAK-810, v7 "a new squad, set up once"): with idp on, step 2 of the season plan set-up is a
 * pitch. Select a player, select a line, then roles; every change saves at once. On a move, roles follow the line: a
 * preset stays only while its line is one the player plays, the coach's own roles stay. With idp off, the lists as before.
 * Test people are Greece's Euro 2004 squad.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { followLine } from '@/lib/positions'

type Row = { id: string; coach_user_id: string; player_name: string; age_group: string; status: string; shirt_number: number; position: string | null; created_at: string; linked_player_id: string | null }
type Save = { p_squad_player_id: string; p_position: string; p_also_plays: string[]; p_roles: string[] }

let n = 0
let COACH = { id: 'coach-831' }
let squad: Row[] = []
let also: { squad_player_id: string; position: string }[] = []
let roles: { squad_player_id: string; role: string }[] = []
let saves: Save[] = []
let failSaving = false
let idpOn = true

const child = (i: number, name: string, position: string | null = null): Row => ({
  id: `p${i}`, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active',
  shirt_number: i, position, created_at: '2026-10-01T08:00:00Z', linked_player_id: `child-${i}`,
})

beforeEach(() => {
  COACH = { id: `coach-831-${++n}` }
  squad = [child(1, 'Antonios Nikopolidis'), child(4, 'Traianos Dellas'), child(6, 'Angelos Basinas'), child(9, 'Angelos Charisteas')]
  also = []
  roles = []
  saves = []
  failSaving = false
  idpOn = true
  signInAs(COACH)
  server.use(
    table('player_watches', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    http.get(`${SUPABASE_URL}/rest/v1/squad_players`, () => HttpResponse.json(squad)),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', args => args.p_feature !== 'squad_grid' && (args.p_feature !== 'idp' || idpOn)),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/save_player_position_and_roles`, async ({ request }) => {
      const body = await request.json() as Save
      if (failSaving) return HttpResponse.json({ message: 'down' }, { status: 503 })
      saves.push(body)
      const id = body.p_squad_player_id
      also = [...also.filter(a => a.squad_player_id !== id), ...body.p_also_plays.map(position => ({ squad_player_id: id, position }))]
      roles = [...roles.filter(r => r.squad_player_id !== id), ...body.p_roles.map(role => ({ squad_player_id: id, role }))]
      squad = squad.map(row => (row.id === id ? { ...row, position: body.p_position } : row))
      return new HttpResponse(null, { status: 204 })
    }),
    http.get(`${SUPABASE_URL}/rest/v1/squad_player_also_plays`, () => HttpResponse.json(also)),
    http.get(`${SUPABASE_URL}/rest/v1/squad_player_roles`, () => HttpResponse.json(roles)),
    table('squad_position_history', []),
    table('season_plans', [{ id: 'plan-1', squad: 'U16', starts_on: null, ends_on: null, shared_at: null, positions_known: 'yes' }]),
    table('season_objectives', []),
    table('training_notes', []),
    table('squad_player_profiles', []),
    table('player_objectives', []),
    rpc('coach_player_birth_dates', () => []),
    table('coach_assessments', []),
    table('coach_sessions', []),
  )
})
afterEach(cleanup)

const user = () => userEvent.setup()
const line = (name: RegExp) => screen.getByRole('region', { name })
const chipIn = (scope: HTMLElement, name: string) => within(scope).getByRole('button', { name })

describe('TRAK-831: positions on a pitch', () => {
  it('select a player, select a line, then roles; a move takes the roles of the old line away', async () => {
    const u = user()
    renderApp('/coach/season-plan/positions')
    expect(await screen.findByRole('heading', { name: '0 of 4 placed' })).toBeInTheDocument()
    // Attack at the top, the goalkeeper at the bottom; nobody has a line yet.
    expect(screen.getAllByRole('region', { name: / · \d+$/ }).filter(r => r.dataset.line).map(r => r.getAttribute('aria-label')))
      .toEqual(['Attackers · 0', 'Midfielders · 0', 'Defenders · 0', 'Goalkeepers · 0'])
    const loose = screen.getByRole('region', { name: 'No position yet · 4' })
    // No player picked: the lines take nothing.
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull()

    await u.click(chipIn(loose, 'Traianos Dellas'))
    expect(chipIn(loose, 'Traianos Dellas')).toHaveAttribute('aria-pressed', 'true')
    await u.click(screen.getByRole('button', { name: 'Move Traianos to Defenders' }))
    await waitFor(() => expect(saves).toEqual([{ p_squad_player_id: 'p4', p_position: 'Defender', p_also_plays: [], p_roles: [] }]))
    expect(await screen.findByRole('heading', { name: '1 of 4 placed' })).toBeInTheDocument()
    expect(chipIn(line(/^Defenders/), 'Traianos Dellas')).toHaveAttribute('aria-pressed', 'true')
    // Already a defender: no Move to Defenders.
    expect(screen.queryByRole('button', { name: 'Move Traianos to Defenders' })).toBeNull()

    // Then his roles, from the defender's presets.
    const panel = screen.getByRole('region', { name: 'Traianos Dellas’s roles' })
    await u.click(within(panel).getByRole('button', { name: 'Stopper' }))
    await waitFor(() => expect(saves.at(-1)).toEqual({ p_squad_player_id: 'p4', p_position: 'Defender', p_also_plays: [], p_roles: ['Stopper'] }))
    await waitFor(() => expect(chipIn(line(/^Defenders/), 'Traianos Dellas')).toHaveTextContent('4DellasStopper'))

    // Moved to midfield, Stopper goes; the roles are a midfielder's.
    await u.click(screen.getByRole('button', { name: 'Move Traianos to Midfielders' }))
    await waitFor(() => expect(saves.at(-1)).toEqual({ p_squad_player_id: 'p4', p_position: 'Midfielder', p_also_plays: [], p_roles: [] }))
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Traianos Dellas’s roles' })).getByRole('button', { name: 'Box-to-box' })).toBeInTheDocument())
    expect(within(screen.getByRole('region', { name: 'Traianos Dellas’s roles' })).queryByRole('button', { name: 'Stopper' })).toBeNull()

    // Everyone can be placed.
    for (const [name, first, to] of [['Antonios Nikopolidis', 'Antonios', 'Goalkeepers'], ['Angelos Basinas', 'Angelos', 'Midfielders'], ['Angelos Charisteas', 'Angelos', 'Attackers']]) {
      await u.click(within(screen.getByRole('region', { name: /^No position yet/ })).getByRole('button', { name }))
      await u.click(screen.getByRole('button', { name: `Move ${first} to ${to}` }))
    }
    expect(await screen.findByRole('heading', { name: '4 of 4 placed' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^No position yet/ })).toBeNull()
  })

  it('a move keeps the Can also play line\'s roles and the coach\'s own; the pencil opens the full panel', async () => {
    const u = user()
    squad = [child(4, 'Traianos Dellas', 'Defender')]
    also = [{ squad_player_id: 'p4', position: 'Midfielder' }]
    roles = [{ squad_player_id: 'p4', role: 'Stopper' }, { squad_player_id: 'p4', role: 'Box-to-box' }, { squad_player_id: 'p4', role: 'Reads the game' }]
    renderApp('/coach/season-plan/positions')
    await u.click(chipIn(await screen.findByRole('region', { name: /^Defenders/ }), 'Traianos Dellas'))
    await u.click(screen.getByRole('button', { name: 'Move Traianos to Attackers' }))
    await waitFor(() => expect(saves.at(-1)).toEqual({ p_squad_player_id: 'p4', p_position: 'Attacker', p_also_plays: ['Midfielder'], p_roles: ['Box-to-box', 'Reads the game'] }))

    await u.click(screen.getByRole('button', { name: "Edit Traianos's position and roles" }))
    expect(await screen.findByRole('dialog', { name: "Traianos's position and roles" })).toBeInTheDocument()
  })

  it('a failed save says so', async () => {
    const u = user()
    failSaving = true
    renderApp('/coach/season-plan/positions')
    await u.click(chipIn(await screen.findByRole('region', { name: /^No position yet/ }), 'Angelos Basinas'))
    await u.click(screen.getByRole('button', { name: 'Move Angelos to Midfielders' }))
    expect(await screen.findByText("Couldn't save Angelos Basinas's position. Check your connection and tap again.")).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '0 of 4 placed' })).toBeInTheDocument()
  })

  it('with idp off, the lists as before', async () => {
    idpOn = false
    renderApp('/coach/season-plan/positions')
    expect(await screen.findByRole('group', { name: "Traianos Dellas's position" })).toBeInTheDocument()
    expect(document.querySelector('[data-line]')).toBeNull()
  })
})

describe('TRAK-831: roles follow the line', () => {
  it('keeps a preset only while its line is played, and the coach\'s own', () => {
    expect(followLine(['Stopper', 'Box-to-box', 'Reads the game'], 'Attacker', ['Midfielder'])).toEqual(['Box-to-box', 'Reads the game'])
    expect(followLine(['Stopper', 'Winger'], 'Attacker', [])).toEqual(['Winger'])
    expect(followLine([], 'Goalkeeper', [])).toEqual([])
  })
})
