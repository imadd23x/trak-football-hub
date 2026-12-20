/**
 * TRAK-936 (J5, found in the TRAK-899 live run, step 4.9): season_plan_for_player sends `supports` as the squad
 * objective's id, and Development › Objectives printed it ("Part of: c6954821-…"). A player's objective linked to a squad
 * objective shows that objective's name after "Part of:", and nothing shows an id. Footballers' names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

const SQUAD_ID = 'c6954821-2b6e-4cff-af47-d2d16dd491bd'
const GONE_ID = '0b1f3e2a-9c4d-4e5f-8a6b-7c8d9e0f1a2b'
const LINKED = { id: 'po-linked', slot: 1, title: 'Steps in to win it the moment we lose it', status: 'open', current: null,
  supports: SQUAD_ID, shared_at: '2026-12-01T08:00:00Z', history: [] }
const UNKNOWN = { id: 'po-unknown', slot: 2, title: 'Wins their headers', status: 'open', current: null,
  supports: GONE_ID, shared_at: '2026-12-01T08:00:00Z', history: [] }

let n = 0
beforeEach(() => {
  const me = { id: `player-936-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-936', coach_user_id: 'coach-936', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-936', squad: 'U16', coach_name: 'Luis Enrique', time_zone: 'Europe/London', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Defender', also_plays: [], roles: [],
      season_objectives: [{ id: SQUAD_ID, place: 1, title: 'Win it back within 5 seconds', looks_like: 'The nearest three press at once.' }],
      objectives: [LINKED, UNKNOWN], is_new: false, shared_at: '2026-08-01T10:00:00Z',
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const card = (name: string) => screen.findByRole('article', { name }, { timeout: 8000 })

describe('TRAK-936: Part of shows the squad objective\'s name', () => {
  it('a linked objective names its squad objective, and no id is on the page', async () => {
    renderApp('/player/development/objectives')
    expect(within(await card('Steps in to win it the moment we lose it')).getByText('Part of: Win it back within 5 seconds')).toBeInTheDocument()
    // An id the player can't read a name for (e.g. a squad objective no longer open) gets no "Part of" line at all.
    expect(within(await card('Wins their headers')).queryByText(/^Part of/)).toBeNull()
    expect(document.body.textContent).not.toContain(SQUAD_ID)
    expect(document.body.textContent).not.toContain(GONE_ID)
  })
})
