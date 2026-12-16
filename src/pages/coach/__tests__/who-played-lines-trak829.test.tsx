/**
 * TRAK-829 (IDP 19/27, index TRAK-810, v7 "Where they played"): with idp on, Who played says where each player played. A
 * starter's line comes from the line-up, locked; a bench player who came on starts at their profile's position and the coach
 * can change it; moves are kept in the order the coach picks them. Publish lists who came on and who moved, and waits until
 * every bench player who played has a line. Test people are named after footballers (Greece, Euro 2004).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const phoneTZ = process.env.TZ
beforeAll(() => { process.env.TZ = 'Asia/Dubai' })
afterAll(() => { process.env.TZ = phoneTZ })

const MINUTE = 60_000
let n = 0
let COACH = { id: 'coach-829' }

/** A match that kicked off `ago` ms before now and lasts 90 minutes, on the academy's clock (Dubai, UTC+4). */
function game(ago: number) {
  const kickOff = Date.now() - ago
  const at = new Date(kickOff + 4 * 60 * MINUTE).toISOString()
  return {
    id: 'g1', coach_user_id: COACH.id, squad: 'U16', title: 'vs Parkview Athletic', event_type: 'match', published: true, status: 'scheduled',
    starts_at: new Date(kickOff).toISOString(), ends_at: new Date(kickOff + 90 * MINUTE).toISOString(),
    event_date: at.slice(0, 10), start_time: at.slice(11, 19), end_time: null, meet_time: null, competition: 'league',
    opponent: 'Parkview Athletic', home_away: 'home', venue: 'Rehearsal Park', kit: null, kit_snapshot: null,
    family_note: null, notes: null, series_id: null, training_themes: [], cancel_reason: null,
  }
}
const child = (id: string, name: string, shirt: number) =>
  ({ id, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active', shirt_number: shirt, position: 'Midfielder', created_at: '2026-10-01T08:00:00Z' })
const PLAN = {
  event_id: 'g1', strength: 'similar', their_formation: '4-3-3', key_players: [], scouting: '', format: 11, formation: '4-4-2',
  goals: [{ title: 'Win the second ball', looks_like: 'First to every loose ball.' }, { title: 'Press their 6', looks_like: '' }],
  created_at: '2026-10-28T09:00:00Z', updated_at: '2026-10-28T09:00:00Z',
}
// At kick-off: Zagorakis and Dellas started, Charisteas was on the bench (no row: the bench by default), Karagounis left out.
const LINE_UP = [
  { event_id: 'g1', squad_player_id: 'zagorakis', role: 'starter', slot: 4, job: 'Stay tight.', note: '', context: ['out_of_position'], expectation: 'stretch' },
  { event_id: 'g1', squad_player_id: 'dellas', role: 'starter', slot: 2, job: 'Win the header.', note: '', context: [], expectation: 'usual' },
  { event_id: 'g1', squad_player_id: 'karagounis', role: 'not_selected', slot: null, job: '', note: '', context: [], expectation: 'usual' },
]
const SAVED_AT = '2026-10-28T17:40:00Z' // 21:40 in Dubai

type Store = { evaluation: Record<string, unknown> | null; players: Record<string, unknown>[]; notes: Record<string, unknown>[] }
let store: Store
let sent: Record<string, unknown>[]

/** The evaluation tables answer with what the last save wrote, as save_game_evaluation would. */
function backend(ago: number, refuse?: string) {
  server.use(
    table('coach_calendar_events', [game(ago)]),
    table('game_plans', [PLAN]),
    table('game_plan_players', LINE_UP),
    http.get(`${SUPABASE_URL}/rest/v1/game_evaluations`, () => HttpResponse.json(store.evaluation ? [store.evaluation] : [])),
    http.get(`${SUPABASE_URL}/rest/v1/game_evaluation_players`, () => HttpResponse.json(store.players)),
    http.get(`${SUPABASE_URL}/rest/v1/game_evaluation_notes`, () => HttpResponse.json(store.notes)),
    rpc('save_game_evaluation', args => {
      sent.push(args)
      if (refuse) return { status: 400, body: { code: 'P0001', message: refuse } }
      const players = args.p_players as { id: string; played: boolean; did_job?: string; against_expectation?: string; note?: string; line?: string; moved_to?: string[] }[]
      store = {
        evaluation: { our_score: args.p_our_score, their_score: args.p_their_score, goals: args.p_goals, how_they_scored: args.p_how_they_scored,
          plan_worked: args.p_plan_worked, saved_at: SAVED_AT, published_at: null },
        // TRAK-518: as save_game_evaluation keeps it, an answer not given stays empty.
        players: players.map(p => ({ squad_player_id: p.id, played: p.played, did_job: p.did_job ?? null, against_expectation: p.against_expectation ?? null, line: p.line ?? null, moved_to: p.moved_to ?? [] })),
        notes: players.filter(p => p.note).map(p => ({ squad_player_id: p.id, note: p.note })),
      }
      return SAVED_AT
    }),
  )
}

beforeEach(() => {
  COACH = { id: `coach-829-${++n}` }
  store = { evaluation: null, players: [], notes: [] }
  sent = []
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', [child('zagorakis', 'Theodoros Zagorakis', 7), child('dellas', 'Traianos Dellas', 5),
      child('charisteas', 'Angelos Charisteas', 9), child('karagounis', 'Giorgos Karagounis', 10)]),
    table('event_confirmations', []),
    table('event_absences', []),
    rpc('coach_squad_player_consent_required', () => false),
    table('coach_assessments', []),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('notification_settings', []),
    table('training_plans', []),
    table('game_shares', [{ event_id: 'g1', shared_at: '2026-10-27T15:30:00Z' }]),
    rpc('game_plan_changes', () => []),
    rpc('feature_on', () => true),
  )
})
afterEach(() => { vi.useRealTimers(); cleanup(); localStorage.clear() })

const next = (label: string) => userEvent.click(screen.getByRole('button', { name: label }))
/** A player's card. jsdom ignores `inert`, so a closed card's fields are still found: ask inside the open one. */
const sentFor = (id: string) => (sent.at(-1)?.p_players as { id: string }[]).find(p => p.id === id)

describe('TRAK-829: where they played, in Who played', { timeout: 30_000 }, () => {
  it('a starter’s line is the line-up’s, locked', async () => {
    const user = userEvent.setup()
    backend(120 * MINUTE)
    renderApp('/coach/matches/g1?tab=evaluation')
    const played = await screen.findByRole('region', { name: 'Who played' })
    // 4-4-2: slots 2 to 5 are the back four.
    expect(within(played).getByRole('button', { name: 'Where Theodoros played' })).toHaveTextContent('DEF')
    await user.click(within(played).getByRole('button', { name: 'Where Theodoros played' }))
    const sheet = await screen.findByRole('dialog', { name: 'Where Theodoros played' })
    expect(within(sheet).getByText('Started')).toBeInTheDocument()
    expect(within(sheet).getByText('Line-up').parentElement).toHaveTextContent('Defender')
    expect(within(sheet).queryByRole('group', { name: 'Came on as' })).toBeNull()
    expect(within(sheet).getByRole('group', { name: 'Then moved to' })).toBeInTheDocument()
  })

  it('a bench player starts at their position; the coach changes it and says where they moved, in order', async () => {
    const user = userEvent.setup()
    backend(120 * MINUTE)
    renderApp('/coach/matches/g1?tab=evaluation')
    const played = await screen.findByRole('region', { name: 'Who played' })
    expect(within(played).queryByRole('button', { name: 'Where Angelos played' })).toBeNull()
    await user.click(within(played).getByRole('checkbox', { name: 'Angelos Charisteas' }))
    expect(within(played).getByRole('button', { name: 'Where Angelos played' })).toHaveTextContent('MID')

    await user.click(within(played).getByRole('button', { name: 'Where Angelos played' }))
    const sheet = await screen.findByRole('dialog', { name: 'Where Angelos played' })
    await user.click(within(sheet).getByRole('radio', { name: 'Attacker' }))
    const moves = within(sheet).getByRole('group', { name: 'Then moved to' })
    expect(within(moves).queryByRole('button', { name: 'Attacker' })).toBeNull()
    await user.click(within(moves).getByRole('button', { name: 'Midfielder' }))
    await user.click(within(moves).getByRole('button', { name: 'Defender' }))
    await user.click(within(sheet).getByRole('button', { name: 'Done' }))
    expect(within(played).getByRole('button', { name: 'Where Angelos played' })).toHaveTextContent('ATT → MID → DEF')

    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()
    expect(sentFor('charisteas')).toMatchObject({ played: true, line: 'Attacker', moved_to: ['Midfielder', 'Defender'] })
    // The database takes a starter's line from the line-up.
    expect(sentFor('zagorakis')).not.toHaveProperty('line')
  })

  it('Publish lists who came on and who moved, and waits for a bench player with no line', async () => {
    const user = userEvent.setup()
    backend(120 * MINUTE)
    server.use(table('squad_players', [child('zagorakis', 'Theodoros Zagorakis', 7), child('dellas', 'Traianos Dellas', 5),
      { ...child('charisteas', 'Angelos Charisteas', 9), position: null }, child('karagounis', 'Giorgos Karagounis', 10)]))
    renderApp('/coach/matches/g1?tab=evaluation')
    const played = await screen.findByRole('region', { name: 'Who played' })
    await user.click(within(played).getByRole('checkbox', { name: 'Angelos Charisteas' }))
    // No position on his profile: the coach has to say.
    expect(within(played).getByRole('button', { name: 'Where Angelos played' })).toHaveTextContent('Where?')
    for (const goal of ['Win the second ball', 'Press their 6']) await user.click(within(screen.getByRole('group', { name: goal })).getByRole('button', { name: 'Partly' }))
    await next('Next: Player evaluation')
    await next('Next: Publish')
    const card = screen.getByRole('region', { name: 'Evaluation review' })
    const row = (label: string) => within(within(card).getByRole('list', { name: 'The plan' })).getAllByRole('listitem').find(item => item.textContent?.startsWith(label)) as HTMLElement
    expect(row('Came on')).toHaveTextContent('Came onCharisteas (–)')
    expect(within(row('Came on')).getByRole('img').getAttribute('aria-label')).toBe('Needed')
    expect(row('Moved')).toHaveTextContent('MovedNobody')
    expect(screen.getByText('Say where 1 player came on')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Publish' })).toBeDisabled()

    await user.click(within(card).getByRole('button', { name: 'Edit came on' }))
    await user.click(within(await screen.findByRole('region', { name: 'Who played' })).getByRole('button', { name: 'Where Angelos played' }))
    const sheet = await screen.findByRole('dialog', { name: 'Where Angelos played' })
    await user.click(within(sheet).getByRole('radio', { name: 'Attacker' }))
    await user.click(within(within(sheet).getByRole('group', { name: 'Then moved to' })).getByRole('button', { name: 'Midfielder' }))
    await user.click(within(sheet).getByRole('button', { name: 'Done' }))
    await next('Next: Player evaluation')
    await next('Next: Publish')
    const after = screen.getByRole('region', { name: 'Evaluation review' })
    const rowAfter = (label: string) => within(within(after).getByRole('list', { name: 'The plan' })).getAllByRole('listitem').find(item => item.textContent?.startsWith(label)) as HTMLElement
    expect(rowAfter('Came on')).toHaveTextContent('Came onCharisteas (ATT)')
    expect(rowAfter('Moved')).toHaveTextContent('MovedCharisteas (ATT → MID)')
    expect(screen.queryByText(/^Say where/)).toBeNull()
  })

  it('with idp off, no lines anywhere', async () => {
    const user = userEvent.setup()
    backend(120 * MINUTE)
    server.use(rpc('feature_on', ({ p_feature }) => p_feature !== 'idp'))
    renderApp('/coach/matches/g1?tab=evaluation')
    const played = await screen.findByRole('region', { name: 'Who played' })
    await user.click(within(played).getByRole('checkbox', { name: 'Angelos Charisteas' }))
    expect(within(played).queryByRole('button', { name: /^Where .* played$/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()
    expect(sentFor('charisteas')).not.toHaveProperty('line')
  })
})
