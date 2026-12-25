/**
 * TRAK-990: the coach's Season plan and Reports ask for one squad only once they know which squads the coach has. Until
 * then they show their outline (they said "Select one squad in the menu" to a coach with one squad on a slow line), and
 * a squad list that can't be read says so. With All picked they still ask, and nothing keeps shimmering. Synthetic people.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, table } from '../../../../tests/msw/supabase'

let n = 0
const player = (coach: string, id: string, age_group: string) => ({ id, coach_user_id: coach, player_name: `Synthetic ${id}`, position: 'Midfielder', age_group, status: 'active' })

function backend(squads: 'one' | 'two' | 'fails', held: Promise<void> = Promise.resolve()) {
  const COACH = { id: `coach-990-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Synthetic Coach', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U14', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    http.get('*/rest/v1/squad_players', async () => {
      await held
      return squads === 'fails' ? HttpResponse.json({ message: 'synthetic' }, { status: 400 })
        : HttpResponse.json([player(COACH.id, 'sp-1', 'U14'), ...(squads === 'two' ? [player(COACH.id, 'sp-2', 'U16')] : [])])
    }),
    rpc('feature_on', () => true),
    rpc('coach_squad_player_consent_required', () => false),
    ...['season_plans', 'season_objectives', 'coach_calendar_events', 'coach_sessions', 'coach_assessments', 'squad_evaluations'].map(name => table(name, [])),
  )
}

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const PAGES: [path: string, title: string, ask: string][] = [
  ['/coach/season-plan', 'Season plan', 'Select one squad in the menu to plan its season.'],
  ['/coach/evaluation', 'Reports', 'Select one squad in the menu to send its reports.'],
]

describe.each(PAGES)('TRAK-990 %s', (path, title, ask) => {
  it('shows its outline until the squads are known, never the line that asks for one', async () => {
    let release!: () => void
    backend('one', new Promise(resolve => { release = resolve }))
    renderApp(path)
    await screen.findByRole('heading', { name: title })
    expect(document.querySelectorAll('[role=status] .bone').length).toBeGreaterThan(5)
    expect(screen.queryByText(ask)).toBeNull()
    release()
    await waitFor(() => expect(document.querySelector('.bone')).toBeNull())
    expect(screen.queryByText(ask)).toBeNull()
  })

  it('asks for one with All picked, with nothing left shimmering', async () => {
    backend('two')
    renderApp(path)
    expect(await screen.findByText(ask)).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('.bone')).toBeNull())
  })

  it('says so when the squads can\'t be read', async () => {
    backend('fails')
    renderApp(path)
    expect(await screen.findByRole('button', { name: /^(Retry|Try again)$/ }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.queryByText(ask)).toBeNull()
  })
})

it("TRAK-990: a season plan that can't be read says so, and never that it isn't started", async () => {
  backend('one')
  server.use(http.get('*/rest/v1/season_plans', () => HttpResponse.json({ message: 'synthetic' }, { status: 400 })))
  renderApp('/coach/season-plan')
  expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent("Couldn't load your season plan.")
  expect(screen.queryByText(/Not started/)).toBeNull()
})
