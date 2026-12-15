/**
 * TRAK-844 (coach fixes 5/6): a match with no game plan has no line-up, so Who played asks who started. Each player's
 * sheet asks Started or Came on first; Who played asks the match's size once (from the squad's default formation) and
 * counts the starters against it; at the limit, Started is off for everyone else and says why. A match with a line-up
 * is unchanged. Test people are named after footballers (Spain, 2010).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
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
let COACH = { id: 'coach-844' }

/** A match that kicked off two hours ago and lasted 90 minutes, on the academy's clock (Dubai, UTC+4). */
function game() {
  const kickOff = Date.now() - 120 * MINUTE
  const at = new Date(kickOff + 4 * 60 * MINUTE).toISOString()
  return {
    id: 'g1', coach_user_id: COACH.id, squad: 'U16', title: 'vs Parkview Athletic', event_type: 'match', published: true, status: 'scheduled',
    starts_at: new Date(kickOff).toISOString(), ends_at: new Date(kickOff + 90 * MINUTE).toISOString(),
    event_date: at.slice(0, 10), start_time: at.slice(11, 19), end_time: null, meet_time: null, competition: 'league',
    opponent: 'Parkview Athletic', home_away: 'home', venue: 'Rehearsal Park', kit: null, kit_snapshot: null,
    family_note: null, notes: null, series_id: null, training_themes: [], cancel_reason: null,
  }
}
const child = (id: string, name: string, shirt: number, position: string) =>
  ({ id, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active', shirt_number: shirt, position, created_at: '2026-10-01T08:00:00Z' })
const SQUAD = [child('casillas', 'Iker Casillas', 1, 'Goalkeeper'), child('ramos', 'Sergio Ramos', 15, 'Defender'),
  child('puyol', 'Carles Puyol', 5, 'Defender'), child('xavi', 'Xavi Hernández', 8, 'Midfielder'),
  child('iniesta', 'Andrés Iniesta', 6, 'Midfielder'), child('villa', 'David Villa', 7, 'Attacker')]
// The squad's default formation is 5 a side, so a match with no plan starts at 5.
const FIVE = { id: 'f5', name: 'Small pitch', format: 5, shape: '2-2', is_default: true, formation_players: [], formation_copies: [] }
const SAVED_AT = '2026-12-14T17:40:00Z'

type Store = { evaluation: Record<string, unknown> | null; players: Record<string, unknown>[] }
let store: Store
let sent: Record<string, unknown>[]

/** No plan and no line-up; the evaluation tables answer with what the last save wrote, as save_game_evaluation would. */
function backend({ plan = null as Record<string, unknown> | null, lineUp = [] as Record<string, unknown>[] } = {}) {
  server.use(
    table('coach_calendar_events', [game()]),
    table('game_plans', plan ? [plan] : []),
    table('game_plan_players', lineUp),
    table('formations', [FIVE]),
    http.get(`${SUPABASE_URL}/rest/v1/game_evaluations`, () => HttpResponse.json(store.evaluation ? [store.evaluation] : [])),
    http.get(`${SUPABASE_URL}/rest/v1/game_evaluation_players`, () => HttpResponse.json(store.players)),
    http.get(`${SUPABASE_URL}/rest/v1/game_evaluation_notes`, () => HttpResponse.json([])),
    rpc('save_game_evaluation', args => {
      sent.push(args)
      const players = args.p_players as { id: string; played: boolean; line?: string; started?: boolean }[]
      store = {
        evaluation: { our_score: args.p_our_score, their_score: args.p_their_score, goals: args.p_goals, how_they_scored: args.p_how_they_scored,
          plan_worked: args.p_plan_worked, saved_at: SAVED_AT, published_at: null, size: args.p_size ?? null },
        players: players.map(p => ({ squad_player_id: p.id, played: p.played, did_job: null, against_expectation: null, line: p.line ?? null,
          moved_to: [], started: p.started ?? false, started_for: null })),
      }
      return SAVED_AT
    }),
  )
}
const saved = (id: string, started: boolean, line: string) =>
  ({ squad_player_id: id, played: true, did_job: null, against_expectation: null, line, moved_to: [], started, started_for: null })

beforeEach(() => {
  COACH = { id: `coach-844-${++n}` }
  store = { evaluation: null, players: [] }
  sent = []
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Vicente del Bosque', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', SQUAD),
    table('event_confirmations', []),
    table('event_absences', []),
    rpc('coach_squad_player_consent_required', () => false),
    table('coach_assessments', []),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('notification_settings', []),
    table('training_plans', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
    rpc('feature_on', () => true),
  )
})
afterEach(() => { cleanup(); localStorage.clear() })

const sentFor = (id: string) => (sent.at(-1)?.p_players as { id: string }[]).find(p => p.id === id)

describe('TRAK-844: who started, with no line-up', { timeout: 30_000 }, () => {
  it('the coach marks who started in the sheet; the count, the list and the save follow', async () => {
    const user = userEvent.setup()
    backend()
    renderApp('/coach/matches/g1?tab=evaluation')
    const played = await screen.findByRole('region', { name: 'Who played' })
    expect(within(played).getByRole('combobox', { name: 'Match size' })).toHaveTextContent('5 a side')
    expect(within(played).getByText('Started 0 of 5')).toBeInTheDocument()
    expect(within(played).getByRole('group', { name: 'Played' })).toBeInTheDocument()

    await user.click(within(played).getByRole('checkbox', { name: 'Iker Casillas' }))
    await user.click(within(played).getByRole('button', { name: 'Where Iker played' }))
    const sheet = await screen.findByRole('dialog', { name: 'Where Iker played' })
    const which = within(sheet).getByRole('group', { name: 'Started or came on' })
    expect(within(which).getByRole('radio', { name: 'Came on' })).toBeChecked()
    expect(within(sheet).getByRole('group', { name: 'Came on as' })).toBeInTheDocument()
    await user.click(within(which).getByRole('radio', { name: 'Started' }))
    expect(within(sheet).getByRole('group', { name: 'Started as' })).toBeInTheDocument()
    expect(within(sheet).getByRole('radio', { name: 'Goalkeeper' })).toBeChecked()
    await user.click(within(sheet).getByRole('button', { name: 'Done' }))

    expect(within(played).getByText('Started 1 of 5')).toBeInTheDocument()
    expect(within(within(played).getByRole('group', { name: 'Started' })).getByRole('checkbox', { name: 'Iker Casillas' })).toBeChecked()
    expect(within(played).getByRole('group', { name: 'Came on' })).not.toHaveTextContent('Iker Casillas')

    await user.click(within(played).getByRole('checkbox', { name: 'David Villa' }))
    await user.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()
    expect(sent.at(-1)).toMatchObject({ p_size: 5 })
    expect(sentFor('casillas')).toMatchObject({ played: true, started: true, line: 'Goalkeeper' })
    expect(sentFor('villa')).toMatchObject({ played: true, line: 'Attacker' })
    expect(sentFor('villa')).not.toHaveProperty('started')

    // Publish lists who started apart from who came on.
    await user.click(screen.getByRole('button', { name: 'Next: Player evaluation' }))
    await user.click(screen.getByRole('button', { name: 'Next: Publish' }))
    const card = screen.getByRole('region', { name: 'Evaluation review' })
    const row = (label: string) => within(within(card).getByRole('list', { name: 'The plan' })).getAllByRole('listitem').find(item => item.textContent?.startsWith(label)) as HTMLElement
    expect(row('Started')).toHaveTextContent('StartedCasillas (GK)')
    expect(row('Came on')).toHaveTextContent('Came onVilla (ATT)')
  })

  it('at the match\'s size, Started is off for everyone else and says why; unticking a starter frees a place', async () => {
    const user = userEvent.setup()
    store = {
      evaluation: { our_score: 2, their_score: 1, goals: [{ scorer: null, assist: null }, { scorer: null, assist: null }], how_they_scored: '',
        plan_worked: [], saved_at: SAVED_AT, published_at: null, size: 5 },
      players: [saved('casillas', true, 'Goalkeeper'), saved('ramos', true, 'Defender'), saved('puyol', true, 'Defender'),
        saved('xavi', true, 'Midfielder'), saved('iniesta', true, 'Midfielder'), saved('villa', false, 'Attacker')],
    }
    backend()
    renderApp('/coach/matches/g1?tab=evaluation')
    const played = await screen.findByRole('region', { name: 'Who played' })
    expect(within(played).getByText('Started 5 of 5: the side is full')).toBeInTheDocument()

    await user.click(within(played).getByRole('button', { name: 'Where David played' }))
    const sheet = await screen.findByRole('dialog', { name: 'Where David played' })
    const off = within(within(sheet).getByRole('group', { name: 'Started or came on' })).getByRole('radio', { name: /^Started/ })
    expect(off).toBeDisabled()
    expect(within(sheet).getByText('Started 5 of 5: the side is full')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Done' }))

    // Xavi didn't play after all: he no longer started, so there is room.
    await user.click(within(played).getByRole('checkbox', { name: 'Xavi Hernández' }))
    expect(within(played).getByText('Started 4 of 5')).toBeInTheDocument()
    await user.click(within(played).getByRole('button', { name: 'Where David played' }))
    const again = await screen.findByRole('dialog', { name: 'Where David played' })
    expect(within(within(again).getByRole('group', { name: 'Started or came on' })).getByRole('radio', { name: 'Started' })).toBeEnabled()
  })

  it('a match with a line-up is unchanged: no size, no Started or came on', async () => {
    const user = userEvent.setup()
    backend({
      plan: { event_id: 'g1', strength: 'similar', their_formation: '2-2', key_players: [], scouting: '', format: 5, formation: '2-2', goals: [],
        created_at: '2026-12-10T09:00:00Z', updated_at: '2026-12-10T09:00:00Z' },
      lineUp: [{ event_id: 'g1', squad_player_id: 'casillas', role: 'starter', slot: 1, job: '', note: '', context: [], expectation: 'usual' }],
    })
    renderApp('/coach/matches/g1?tab=evaluation')
    const played = await screen.findByRole('region', { name: 'Who played' })
    expect(within(played).queryByRole('combobox', { name: 'Match size' })).toBeNull()
    expect(within(played).queryByText(/^Started \d/)).toBeNull()
    await user.click(within(played).getByRole('checkbox', { name: 'David Villa' }))
    await user.click(within(played).getByRole('button', { name: 'Where David played' }))
    const sheet = await screen.findByRole('dialog', { name: 'Where David played' })
    expect(within(sheet).queryByRole('group', { name: 'Started or came on' })).toBeNull()
    expect(within(sheet).getByRole('group', { name: 'Came on as' })).toBeInTheDocument()
  })
})
