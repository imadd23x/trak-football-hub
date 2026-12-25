/**
 * TRAK-451 (walk-through of 11 Nov): a player's page in Squad gets structure. Inside the page's card, two smaller cards:
 * position, roles and the profile with Edit profile; then the season so far with the radar chart, a light line above the
 * chart. Every block has a bold title. TRAK-546 (Kostas, 22 Nov): "Season so far" and its radar come off; Position and
 * roles, and About, are a card each, About's pencil right of its title. Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { forgetScreens } from '@/lib/screen-memory'

let n = 0
let COACH = { id: 'coach-451' }
let seasonPlan = true
const player = (id: string, name: string, position: string) => ({ id, coach_user_id: COACH.id, player_name: name, age_group: 'U16', status: 'active',
  shirt_number: 5, position, created_at: '2026-09-01T08:00:00Z', linked_player_id: `child-${id}` })
const recently = new Date(Date.now() - 3 * 86_400_000).toISOString()

beforeEach(() => {
  localStorage.clear()
  COACH = { id: `coach-451-${++n}` }
  seasonPlan = true
  signInAs(COACH)
  server.use(
    table('player_watches', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    http.get(`${SUPABASE_URL}/rest/v1/squad_players`, () => HttpResponse.json([player('p1', 'Traianos Dellas', 'Defender'), player('p2', 'Angelos Basinas', 'Midfielder')])),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', args => args.p_feature !== 'season_plan' || seasonPlan),
    table('squad_player_also_plays', []), table('squad_player_roles', []), table('squad_position_history', []),
    http.get(`${SUPABASE_URL}/rest/v1/season_plans`, () => HttpResponse.json([{ id: 'plan-1', squad: 'U16', starts_on: null, ends_on: null, shared_at: null, positions_known: 'yes' }])),
    table('season_objectives', []), table('training_notes', []), table('player_objectives', []), table('squad_player_profiles', []),
    rpc('coach_player_birth_dates', () => []), rpc('coach_squad_season', () => []), rpc('coach_player_lines', () => []),
    // One assessment this season, so the season so far has a radar chart.
    table('coach_assessments', [{ id: 'a1', squad_player_id: 'p1', coach_user_id: COACH.id, created_at: recently, published_at: recently, coach_rating: 7,
      work_rate: 7, technical: 6, physical: 8, coachability: 7, attitude: 8, tactical: 6, session_id: null }]),
    table('coach_assessment_notes', []), table('coach_shared_feedback', []), table('coach_sessions', []),
    table('assessment_objectives', []), // TRAK-526: each card's objective check-in
  )
})
afterEach(() => { cleanup(); forgetScreens(); localStorage.clear() })

/** The smaller card a block sits in, inside the page's own card. */
const innerCard = (element: HTMLElement) => element.closest('[data-inner-card]')

/** TRAK-679: Escape, Cancel and Save each close Traianos's objectives sheet and give focus back to its pencil. */
async function objectivesGiveFocusBack(user: ReturnType<typeof userEvent.setup>) {
  server.use(
    table('player_objectives', ['Win the first ball', 'Talk to the back line'].map((title, slot) => ({ id: `o${slot}`, squad_player_id: 'p1', title,
      source: 'own', season_objective_id: null, created_at: recently, status: null, retired_at: null, slot }))),
    rpc('save_player_objectives', () => null),
  )
  renderApp('/coach/squad/player/p1')
  const pencil = await screen.findByRole('button', { name: "Edit Traianos's objectives" })
  for (const close of ['{Escape}', 'Cancel', 'Save']) {
    await user.click(pencil)
    const sheet = await screen.findByRole('dialog', { name: "Traianos's objectives" })
    if (close === '{Escape}') await user.keyboard(close)
    else {
      // Save waits for a change: drop one objective first.
      if (close === 'Save') await user.click(await within(sheet).findByRole('button', { name: /Talk to the back line/ }))
      await user.click(await within(sheet).findByRole('button', { name: close }))
    }
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(pencil).toHaveFocus())
  }
}

describe("TRAK-451: a player's page has structure", () => {
  it('TRAK-546: two smaller cards, position and roles, and About with its pencil right of its title; no season radar', async () => {
    renderApp('/coach/squad/player/p1')
    const position = await screen.findByRole('heading', { name: 'Position and roles' })
    const about = await screen.findByRole('heading', { name: 'About Traianos' })
    expect(innerCard(position)).not.toBeNull()
    expect(innerCard(about)).not.toBeNull()
    expect(innerCard(about)).not.toBe(innerCard(position))
    // The pencil shares the title's row, as Position and roles' does.
    const pencil = await within(innerCard(about) as HTMLElement).findByRole('button', { name: /profile/i })
    expect(about.parentElement).toContainElement(pencil)
    expect(screen.queryByRole('heading', { name: 'Season so far' })).toBeNull()
    expect(screen.queryByRole('figure', { name: /Traianos Dellas/ })).toBeNull()
  })

  it('every block has a bold title, the same one each time', async () => {
    renderApp('/coach/squad/player/p1')
    await screen.findByRole('heading', { name: 'About Traianos' })
    // TRAK-461: the assessments grow into place once read.
    await screen.findByRole('heading', { name: 'Assessments', level: 4 })
    const titles = ['Position and roles', 'About Traianos', 'Objective', 'Assessments']
      .map(name => screen.getByRole('heading', { name, level: 4 }))
    // Dimos, 25 Nov: the same title on every block. TRAK-852: in sentence case, as Pen draws it; it was black capitals.
    for (const title of titles) expect(title).not.toHaveClass('uppercase')
    expect(new Set(titles.map(title => title.className)).size).toBe(1)
  })

  it('without the season plan: the profile card alone, still titled, and no season radar', async () => {
    seasonPlan = false
    renderApp('/coach/squad/player/p1')
    const about = await screen.findByRole('heading', { name: 'About Traianos' })
    expect(screen.queryByRole('heading', { name: 'Position and roles' })).toBeNull()
    expect(innerCard(about)).not.toBeNull()
    expect(screen.queryByRole('heading', { name: 'Season so far' })).toBeNull()
  })

  it('TRAK-565: a phone keeps two cards with a pencil each', async () => {
    renderApp('/coach/squad/player/p1')
    const position = await screen.findByRole('heading', { name: 'Position and roles' })
    const about = await screen.findByRole('heading', { name: 'About Traianos' })
    expect(within(innerCard(position) as HTMLElement).getByRole('button', { name: "Edit Traianos's position and roles" })).toBeInTheDocument()
    expect(await within(innerCard(about) as HTMLElement).findByRole('button', { name: "Edit Traianos's profile" })).toBeInTheDocument()
  })

  // TRAK-650: the page opens its editors itself, with no Trigger of their own, so Radix had nowhere to give focus back to.
  it('TRAK-650: on a phone, closing an editor gives focus back to the pencil that opened it', async () => {
    const user = userEvent.setup()
    renderApp('/coach/squad/player/p1')
    for (const [name, dialog] of [["Edit Traianos's position and roles", "Traianos's position and roles"], ["Edit Traianos's profile", "Traianos's profile"]] as const) {
      const pencil = await screen.findByRole('button', { name })
      await user.click(pencil)
      await screen.findByRole('dialog', { name: dialog })
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(pencil).toHaveFocus())
    }
  })

  it('TRAK-679: on a phone, closing the objectives sheet gives focus back to its pencil', async () => {
    await objectivesGiveFocusBack(userEvent.setup())
  })
})

// TRAK-565 (phone review 23 Nov, narrowed by Imad 24 Nov; Imad chose the menu 30 Nov): on a laptop, where the two cards
// sat side by side with a pencil each, Position and roles and About share one card and one pencil. The pencil opens a
// menu of the two editors.
describe("TRAK-565: a player's page on a laptop", () => {
  const realMatchMedia = window.matchMedia
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      matches: query === SIDE_MENU_QUERY, media: query, onchange: null,
      addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia
  })
  afterEach(() => { window.matchMedia = realMatchMedia })

  it('one card and one pencil for Position, roles and About; its menu opens either editor', async () => {
    const user = userEvent.setup()
    renderApp('/coach/squad/player/p1')
    const position = await screen.findByRole('heading', { name: 'Position and roles' })
    const about = await screen.findByRole('heading', { name: 'About Traianos' })
    const card = innerCard(position) as HTMLElement
    expect(card).not.toBeNull()
    expect(innerCard(about)).toBe(card)
    const pencil = await within(card).findByRole('button', { name: "Edit Traianos's profile" })
    expect(within(card).getAllByRole('button', { name: /^Edit / })).toEqual([pencil])

    await user.click(pencil)
    await user.click(await screen.findByRole('menuitem', { name: 'About Traianos' }))
    expect(await screen.findByRole('dialog', { name: "Traianos's profile" })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.click(pencil)
    await user.click(await screen.findByRole('menuitem', { name: 'Position and roles' }))
    expect(await screen.findByRole('dialog', { name: "Traianos's position and roles" })).toBeInTheDocument()
  })

  it("TRAK-650: closing an editor gives focus back to the card's pencil", async () => {
    const user = userEvent.setup()
    renderApp('/coach/squad/player/p1')
    const pencil = await screen.findByRole('button', { name: "Edit Traianos's profile" })
    for (const [item, dialog] of [['About Traianos', "Traianos's profile"], ['Position and roles', "Traianos's position and roles"]] as const) {
      await user.click(pencil)
      await user.click(await screen.findByRole('menuitem', { name: item }))
      await screen.findByRole('dialog', { name: dialog })
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      await waitFor(() => expect(pencil).toHaveFocus())
    }
  })

  it('TRAK-679: closing the objectives sheet gives focus back to its pencil', async () => {
    await objectivesGiveFocusBack(userEvent.setup())
  })
})
