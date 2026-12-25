/**
 * TRAK-830 (IDP 20/27, index TRAK-810, v7 "the player page"): with idp on, the coach's page of a player adds every line
 * played to Can also play (display only: the coach's own list in the editor stays as it was) and counts the matches at
 * each line on a small pitch, the main position outlined. With idp off, or before a match, nothing changes. Synthetic people.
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
type Save = { p_squad_player_id: string; p_position: string; p_also_plays: string[]; p_roles: string[] }

let n = 0
let COACH = { id: 'coach-830' }
let squad: Row[] = []
let also: { squad_player_id: string; position: string }[] = []
let roles: { squad_player_id: string; role: string }[] = []
let history: { squad_player_id: string; from_position: string | null; to_position: string; changed_at: string }[] = []
let saves: Save[] = []
let failSaving = false
let switchOn = true
let idpOn = true
let lines: { line: string; matches: number }[] = []
let asked: string[] = []

const param = (url: URL, key: string) => url.searchParams.get(key)?.replace(/^eq\./, '') ?? null
const child = (i: number, name: string, position: string | null): Row => ({
  id: `p${i}`, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active',
  shirt_number: i, position, created_at: '2026-10-01T08:00:00Z', linked_player_id: `child-${i}`,
})

beforeEach(() => {
  localStorage.clear()
  COACH = { id: `coach-830-${++n}` }
  squad = [child(1, 'Synthetic Pat Defender', 'Defender'), child(2, 'Synthetic Bo Midfielder', 'Midfielder'), child(3, 'Synthetic Cy Attacker', 'Attacker')]
  also = []
  roles = []
  history = [{ squad_player_id: 'p1', from_position: null, to_position: 'Defender', changed_at: '2026-11-04T09:00:00Z' }]
  saves = []
  failSaving = false
  switchOn = true
  idpOn = true
  lines = []
  asked = []
  signInAs(COACH)
  server.use(
    // TRAK-355: who the coach is watching; no one.
    table('player_watches', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Synthetic Coach', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    http.get(`${SUPABASE_URL}/rest/v1/squad_players`, () => HttpResponse.json(squad)),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', args => args.p_feature !== 'idp' || idpOn),
    rpc('coach_player_lines', args => { asked.push(args.p_squad_player_id as string); return lines }),
    http.get(`${SUPABASE_URL}/rest/v1/squad_player_also_plays`, () => HttpResponse.json(also)),
    http.get(`${SUPABASE_URL}/rest/v1/squad_player_roles`, () => HttpResponse.json(roles)),
    http.get(`${SUPABASE_URL}/rest/v1/squad_position_history`, ({ request }) =>
      HttpResponse.json(history.filter(h => h.squad_player_id === param(new URL(request.url), 'squad_player_id')))),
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
    http.get(`${SUPABASE_URL}/rest/v1/season_plans`, () => HttpResponse.json([{ id: 'plan-1', squad: 'U16', starts_on: null, ends_on: null, shared_at: null, positions_known: 'yes' }])),
    table('season_objectives', []),
    table('training_notes', []),
    // TRAK-354: the player's page also lists their objectives; none.
    table('player_objectives', []),
    table('squad_player_profiles', []),
    rpc('coach_player_birth_dates', () => []),
    rpc('coach_squad_season', () => []),
    table('coach_assessments', []),
    table('coach_assessment_notes', []),
    table('coach_shared_feedback', []),
    table('coach_sessions', []),
  )
})
afterEach(() => { cleanup(); forgetScreens(); localStorage.clear() })

const user = () => userEvent.setup()
const sheet = (first: string) => screen.findByRole('dialog', { name: `${first}'s position and roles` })
const choice = (scope: HTMLElement, name: string) => within(scope).getByRole('button', { name })

const pitch = () => screen.findByRole('img', { name: /^Matches by position:/ })

describe('TRAK-830: the lines a player has played, on the coach\'s page', () => {
  it('adds every line played to Can also play and counts the matches on a small pitch, the main position outlined', async () => {
    also = [{ squad_player_id: 'p1', position: 'Goalkeeper' }]
    lines = [{ line: 'Defender', matches: 4 }, { line: 'Attacker', matches: 1 }, { line: 'Midfielder', matches: 2 }]
    renderApp('/coach/squad/player/p1')
    const section = await screen.findByRole('region', { name: 'Position and roles' })
    expect(await pitch()).toHaveAccessibleName('Matches by position: Goalkeeper 0, Defender 4, Midfielder 2, Attacker 1')
    expect(asked).toContain('p1')
    // In the pitch's order; never the main position.
    expect(await within(section).findByText('Goalkeeper, Midfielder, Attacker')).toBeInTheDocument()
    const zone = (line: string) => section.querySelector(`[data-line="${line}"]`) as HTMLElement
    expect(zone('Defender')).toHaveTextContent('DEF (main)4matches')
    expect(zone('Defender').className).toContain('ring-brand')
    expect(zone('Attacker')).toHaveTextContent('ATT1match')
    expect(zone('Goalkeeper')).toHaveTextContent('GK–')
    expect(zone('Goalkeeper').style.background).toBe('')

    // Display only: the editor still holds the coach's own Can also play.
    await user().click(within(section).getByRole('button', { name: "Edit Synthetic's position and roles" }))
    const cover = within(await sheet('Synthetic')).getByRole('group', { name: /Can also play/ })
    expect(choice(cover, 'Goalkeeper')).toHaveAttribute('aria-pressed', 'true')
    expect(choice(cover, 'Midfielder')).toHaveAttribute('aria-pressed', 'false')
    expect(choice(cover, 'Attacker')).toHaveAttribute('aria-pressed', 'false')
  })

  it('before a first match: no pitch, and Can also play as the coach set it', async () => {
    also = [{ squad_player_id: 'p1', position: 'Midfielder' }]
    renderApp('/coach/squad/player/p1')
    const section = await screen.findByRole('region', { name: 'Position and roles' })
    await waitFor(() => expect(asked).toContain('p1'))
    await waitFor(() => expect(within(section).getByText('Midfielder')).toBeInTheDocument())
    expect(screen.queryByRole('img', { name: /^Matches by position/ })).toBeNull()
  })

  it('with idp off: not asked, no pitch, Can also play unchanged', async () => {
    idpOn = false
    lines = [{ line: 'Attacker', matches: 3 }]
    renderApp('/coach/squad/player/p1')
    const section = await screen.findByRole('region', { name: 'Position and roles' })
    await waitFor(() => expect(within(section).getByText('None yet')).toBeInTheDocument())
    expect(asked).toEqual([])
    expect(screen.queryByRole('img', { name: /^Matches by position/ })).toBeNull()
  })
})
