/**
 * TRAK-731 (Player look 8/15, index TRAK-723): with player_frame on, Development › Objectives shows how
 * far along each objective is and how it got there. Yours: a card per open objective with its path, its word and the
 * next step, every answer newest first, and "Part of" its squad objective; a card with one answer; one with none (an
 * empty path, no history). The squad: each with its "looks like" line. Done this season: a full path and the day it
 * was met. A card opens its pop-up, whose status is its path. Footballers' names.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { objectiveSteps } from '@/lib/my-season'

const FOUR = { id: 'po-scan', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: 'Play out from the back',
  shared_at: '2026-10-01T08:00:00Z', history: [{ due_on: '2026-10-31', status: 'not_yet' }, { due_on: '2026-11-14', status: 'some_progress' },
    { due_on: '2026-11-22', status: 'some_progress' }, { due_on: '2026-11-28', status: 'on_track' }] }
const ONE = { id: 'po-weak', slot: 2, title: 'Weak-foot passing', status: 'open', current: 'some_progress', supports: null,
  shared_at: '2026-11-01T08:00:00Z', history: [{ due_on: '2026-11-28', status: 'some_progress' }] }
const NONE = { id: 'po-new', slot: 3, title: 'Attack the far post', status: 'open', current: null, supports: null,
  shared_at: '2026-12-01T08:00:00Z', history: [] }
const MET = { id: 'po-met', slot: 4, title: 'Runs in behind', status: 'met', current: 'met', supports: 'Press as a team',
  shared_at: '2026-09-01T08:00:00Z', history: [{ due_on: '2026-10-25', status: 'on_track' }, { due_on: '2026-11-29', status: 'met' }] }

let n = 0
beforeEach(() => {
  const me = { id: `player-731-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-731', coach_user_id: 'coach-731', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-731', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Attacker', also_plays: [], roles: [],
      season_objectives: [{ id: 'so-1', place: 1, title: 'Play out from the back', looks_like: 'We build from the keeper, on the floor.' },
        { id: 'so-2', place: 2, title: 'Press as a team', looks_like: 'Nobody presses alone. The nearest three go together.' }],
      objectives: [FOUR, ONE, NONE, MET], is_new: false, shared_at: '2026-08-01T10:00:00Z',
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const region = (name: string) => screen.findByRole('region', { name }, { timeout: 8000 })
const card = (name: string) => screen.findByRole('article', { name }, { timeout: 8000 })
const answers = (el: HTMLElement) => within(el).queryAllByRole('listitem').map(li => li.textContent)

describe('TRAK-731: a card\'s steps', () => {
  it('four answers, one, none, and a met one', () => {
    expect(objectiveSteps(FOUR as never)).toMatchObject({ now: 'on_track', before: 'some_progress', next: 'met' })
    expect(objectiveSteps(FOUR as never).history.map(h => h.due_on)).toEqual(['2026-11-28', '2026-11-22', '2026-11-14', '2026-10-31'])
    expect(objectiveSteps(ONE as never)).toMatchObject({ now: 'some_progress', before: null, next: 'on_track' })
    expect(objectiveSteps(NONE as never)).toEqual({ now: null, before: null, next: null, history: [] })
    expect(objectiveSteps(MET as never)).toMatchObject({ now: 'met', before: 'on_track', next: null })
  })
})

describe('TRAK-731: Objectives in the player look', () => {
  it('Yours: a card with four answers, its path, Next and Part of; one with one answer; one with none', async () => {
    renderApp('/player/development/objectives')
    const yours = await region('Yours')
    const four = await card('Scan before you receive')
    expect(yours).toContainElement(four)
    expect(within(four).getByRole('img', { name: 'Scan before you receive: On track, step 3 of 4. Next: Met' })).toBeInTheDocument()
    expect(within(four).getByText('Next: Met')).toBeInTheDocument()
    expect(answers(four)).toEqual(['Sat 28 NovOn track', 'Sun 22 NovSome progress', 'Sat 14 NovSome progress', 'Sat 31 OctNot yet'])
    expect(within(four).getByText('Part of: Play out from the back')).toBeInTheDocument()
    expect(within(four).getByRole('link')).toHaveAttribute('href', '/player/development/objectives/po-scan')

    const one = await card('Weak-foot passing')
    expect(answers(one)).toEqual(['Sat 28 NovSome progress'])
    expect(within(one).getByText('Next: On track')).toBeInTheDocument()
    expect(within(one).queryByText(/^Part of/)).toBeNull()

    const none = await card('Attack the far post')
    expect(within(none).getByRole('img', { name: 'Attack the far post: Not rated yet' })).toBeInTheDocument()
    expect(none.querySelectorAll('[data-filled]')).toHaveLength(0)
    expect(answers(none)).toEqual([])
    expect(within(yours).queryByText('Runs in behind')).toBeNull()
  }, 20_000)

  it('The squad with each "looks like" line; Done this season with a full path and the day it was met', async () => {
    renderApp('/player/development/objectives')
    const squad = await region('The squad')
    expect(await within(squad).findByText('Nobody presses alone. The nearest three go together.')).toBeInTheDocument()
    expect(within(squad).getByText('We build from the keeper, on the floor.')).toBeInTheDocument()

    const done = await region('Done this season')
    const met = within(done).getByRole('article', { name: 'Runs in behind' })
    expect(met.querySelectorAll('[data-filled]')).toHaveLength(4)
    expect(within(met).getByText('Met on Sun 29 Nov')).toBeInTheDocument()
  }, 20_000)

  it('a card opens its pop-up, whose status is its path', async () => {
    renderApp('/player/development/objectives/po-scan')
    const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
    expect(await within(pop).findByRole('img', { name: /^Scan before you receive: On track/ })).toBeInTheDocument()
    expect(within(pop).getByText('Set on')).toBeInTheDocument()
  }, 20_000)
})
