/**
 * TRAK-674 (Kostas, 30 Nov): the age group a player and their parent see is the squad the coach put the player in.
 * Paolo Maldini's profile said U17, the age group saved at sign-up, while his coach had him in U18. The sign-up value
 * shows only while the player is on no roster.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { rosterSquad } from '@/lib/roster-squad'
import { fetchParentDevelopment } from '@/lib/parent-data'

describe('TRAK-674: rosterSquad', () => {
  it("the coach's squad wins over the sign-up value", () => {
    expect(rosterSquad([{ age_group: 'U18', status: 'active' }], 'U17')).toBe('U18')
  })
  it('two squads show both, youngest first, each once', () => {
    expect(rosterSquad([{ age_group: 'U18', status: 'active' }, { age_group: ' U16 ', status: 'active' }, { age_group: 'U18', status: 'active' }], 'U17'))
      .toBe('U16 / U18')
  })
  it('a released, archived or departed row is not a squad the player is in', () => {
    expect(rosterSquad([{ age_group: 'U14', status: 'released' }, { age_group: 'U15', status: 'archived' }, { age_group: 'U16', status: 'coach_departed' },
      { age_group: 'U18', status: 'active' }], null)).toBe('U18')
  })
  it('on no roster, the sign-up value; with neither, nothing', () => {
    expect(rosterSquad([], 'U17')).toBe('U17')
    expect(rosterSquad([{ age_group: 'U14', status: 'released' }], ' U17 ')).toBe('U17')
    expect(rosterSquad(null, null)).toBeNull()
    expect(rosterSquad([{ age_group: '  ', status: 'active' }], '')).toBeNull()
  })
})

let n = 0
let PLAYER = { id: 'player-674' }
const roster = (rows: Record<string, unknown>[]) => table('squad_players', rows.map((row, i) => ({ id: `sq-674-${i}`, coach_user_id: 'coach-674', linked_player_id: PLAYER.id, ...row })))

beforeEach(() => {
  PLAYER = { id: `player-674-${++n}` }
  signInAs(PLAYER)
  server.use(
    table('profiles', [{ id: 'p', user_id: PLAYER.id, role: 'player', full_name: 'Paolo Maldini' }]),
    // Saved at sign-up: U17. The coach has him in U18.
    table('player_details', [{ user_id: PLAYER.id, position: 'Defender', current_club: 'Rehearsal FC', age_group: 'U17' }]),
    table('matches', []), table('coach_assessments', []), table('coach_shared_feedback', []), table('recognition_awards', []),
    rpcRows('child_events', []), rpcRows('season_plan_for_player', []),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
  )
})
afterEach(() => cleanup())

describe("TRAK-674: the player's screens", () => {
  it("Home says the coach's squad, not the sign-up age group", async () => {
    server.use(roster([{ age_group: 'U18', status: 'active' }]))
    renderApp('/player/home')
    expect(await screen.findByText('Rehearsal FC, U18')).toBeInTheDocument()
    expect(screen.queryByText(/U17/)).toBeNull()
  })

  it('Home keeps the sign-up age group while the player is on no roster', async () => {
    server.use(roster([]))
    renderApp('/player/home')
    expect(await screen.findByText('Rehearsal FC, U17')).toBeInTheDocument()
  })

  it("the Profile says the coach's squad", async () => {
    server.use(roster([{ age_group: 'U18', status: 'active' }]))
    renderApp('/player/profile')
    expect(await screen.findByText(/U18/)).toBeInTheDocument()
    expect(screen.queryByText(/U17/)).toBeNull()
  })
})

describe("TRAK-674: the parent's read", () => {
  it("a parent's child details carry the coach's squad", async () => {
    server.use(roster([{ age_group: 'U18', status: 'active' }]))
    const development = await fetchParentDevelopment(PLAYER.id, new AbortController().signal)
    expect(development.details?.age_group).toBe('U18')
  })
  it('a child on no roster keeps the sign-up age group', async () => {
    server.use(roster([]))
    const development = await fetchParentDevelopment(PLAYER.id, new AbortController().signal)
    expect(development.details?.age_group).toBe('U17')
  })
})
