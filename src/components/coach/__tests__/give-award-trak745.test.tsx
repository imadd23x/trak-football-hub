import { describe, it, expect, beforeEach } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

/**
 * TRAK-745 (Awards 2/5, index TRAK-743): Create › Give an award, where the academy's awards switch is on. The coach
 * selects a player in their squad and an award (every type but Player of the match), may say why and add a note to the
 * family (TRAK-769), then Give award: "Award given" and Create closes. The September screens' addresses lead to Home. Test people
 * are named after footballers.
 */

// A new id per test: the app's query cache is keyed by user, so a shared id would carry one test's switch into the next.
let n = 0
let COACH = { id: 'coach-745' }
let awardsOn: boolean
let given: Record<string, unknown>[]
let blocked: string[] | null

beforeEach(() => {
  COACH = { id: `coach-745-${++n}` }
  signInAs(COACH)
  awardsOn = true
  blocked = ['sp-2']
  given = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []), table('squad_player_profiles', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH.id, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', linked_player_id: 'u-2' },
      { id: 'sp-3', coach_user_id: COACH.id, player_name: 'Stelios Giannakopoulos', age_group: 'U16', status: 'released', linked_player_id: 'u-3' },
      { id: 'sp-4', coach_user_id: COACH.id, player_name: 'Theodoros Zagorakis', age_group: 'U16', status: 'active', linked_player_id: 'u-4' },
    ]),
    rpc('coach_squad_players_consent_pending', () => ['sp-2']),
    // TRAK-767: the database's answer for who can't get an award; a player waiting for consent is among them.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/coach_squad_players_awards_blocked`, () =>
      blocked ? HttpResponse.json(blocked) : HttpResponse.json({ message: 'Server error' }, { status: 500 })),
    rpc('feature_on', ({ p_feature }) => p_feature === 'events' || (p_feature === 'awards' && awardsOn)),
    http.post(`${SUPABASE_URL}/rest/v1/recognition_awards`, async ({ request }) => {
      given.push(await request.json() as Record<string, unknown>)
      return new HttpResponse(null, { status: 201 })
    }),
  )
})

async function openMenu() {
  renderApp('/coach/schedule')
  await userEvent.click(await screen.findByRole('button', { name: 'Create' }))
  return screen.findByRole('menu', { name: 'Create' })
}

async function openGiveAward() {
  await userEvent.click(await within(await openMenu()).findByRole('menuitem', { name: 'Give an award' }))
  return screen.findByRole('combobox', { name: 'Player' })
}

async function select(name: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('TRAK-745: Give an award from Create', { timeout: 20_000 }, () => {
  it('is not offered where the academy\'s awards switch is off', async () => {
    awardsOn = false
    const menu = await openMenu()
    await waitFor(() => expect(within(menu).getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Assess player', 'New event']))
  })

  it.each([
    ['Player of the Week', 'player_of_week'], ['Player of the Month', 'player_of_month'], ['Player of the Season', 'player_of_season'],
    ['Most Improved', 'most_improved'], ['Top Scorer', 'top_scorer'],
  ])('gives %s to a player, with why and a note', async (name, type) => {
    await openGiveAward()
    await select('Player', 'Theodoros Zagorakis')
    await select('Award', name)
    await userEvent.type(screen.getByRole('textbox', { name: 'Why it was given' }), 'Three clean sheets in a row')
    await userEvent.type(screen.getByRole('textbox', { name: 'A note to the family' }), 'Keep leading the back line')
    await userEvent.click(screen.getByRole('button', { name: 'Give award' }))
    await waitFor(() => expect(given).toEqual([{ coach_user_id: COACH.id, coach_name_snapshot: 'Otto Rehhagel', squad_player_id: 'sp-4',
      award_type: type, awarded_for: 'Three clean sheets in a row', note: 'Keep leading the back line' }]))
    expect(await screen.findByText('Award given')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('combobox', { name: 'Player' })).toBeNull())
  })

  it('offers every type but Player of the match, and only active players with consent', async () => {
    await openGiveAward()
    await userEvent.click(screen.getByRole('combobox', { name: 'Award' }))
    expect((await screen.findAllByRole('option')).map(o => o.textContent))
      .toEqual(['Player of the Week', 'Player of the Month', 'Player of the Season', 'Most Improved', 'Top Scorer'])
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('combobox', { name: 'Player' }))
    expect((await screen.findAllByRole('option')).map(o => o.textContent)).toEqual(['Angelos Charisteas', 'Theodoros Zagorakis'])
  })

  it('TRAK-767: doesn\'t offer a player whose family hasn\'t said yes to awards', async () => {
    blocked = ['sp-2', 'sp-1']
    await openGiveAward()
    await userEvent.click(screen.getByRole('combobox', { name: 'Player' }))
    expect((await screen.findAllByRole('option')).map(o => o.textContent)).toEqual(['Theodoros Zagorakis'])
  })

  it('TRAK-767: says so when it can\'t check who can get an award, and offers nobody', async () => {
    blocked = null
    await userEvent.click(await within(await openMenu()).findByRole('menuitem', { name: 'Give an award' }))
    expect(await screen.findByText('Couldn\'t connect', {}, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Player' })).toBeNull()
  })

  it('asks for a player first, and leaves why and the note out when empty', async () => {
    await openGiveAward()
    await userEvent.click(screen.getByRole('button', { name: 'Give award' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Select a player.')
    expect(given).toEqual([])
    await select('Player', 'Angelos Charisteas')
    await userEvent.click(screen.getByRole('button', { name: 'Give award' }))
    await waitFor(() => expect(given).toEqual([{ coach_user_id: COACH.id, coach_name_snapshot: 'Otto Rehhagel', squad_player_id: 'sp-1',
      award_type: 'player_of_week', awarded_for: null, note: null }]))
  })

  it('says so when the database refuses, and keeps the form', async () => {
    server.use(http.post(`${SUPABASE_URL}/rest/v1/recognition_awards`, () =>
      HttpResponse.json({ code: '42501', message: 'new row violates row-level security policy' }, { status: 403 })))
    await openGiveAward()
    await select('Player', 'Angelos Charisteas')
    const why = screen.getByRole('textbox', { name: 'Why it was given' })
    await userEvent.type(why, 'Best in training all week')
    await userEvent.click(screen.getByRole('button', { name: 'Give award' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Couldn\'t give the award. Try again.'))
    expect(why).toHaveValue('Best in training all week')
  })

  it.each(['/coach/award', '/coach/recognition'])('the old address %s leads to the coach\'s Home', async path => {
    renderApp(path)
    await waitFor(() => expect(window.location.pathname).toBe('/coach/home'))
  })
})
