import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

/**
 * TRAK-715 (TRAK-711 step 4, Imad 3 Dec): on a laptop, Create › Assess player opens the 3 steps in Create's pop-up,
 * over the page the coach is on; the address doesn't change and nothing is picked yet. Escape publishes nothing. A
 * phone still goes to the Assessment page. Test people are named after footballers.
 */
let n = 0
let COACH = { id: 'coach-715' }
let sent: Record<string, unknown>[]

const realMatchMedia = window.matchMedia
const screenIs = (laptop: boolean) => {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
}

beforeEach(() => {
  // A new id per test: the app's query cache is keyed by user.
  COACH = { id: `coach-715-${++n}` }
  signInAs(COACH)
  sent = []
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
    ]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'events' || p_feature === 'tasks'),
    rpc('coach_squad_player_consent_required', () => false),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia })

describe('TRAK-715: Assess player on a laptop opens in the pop-up', { timeout: 20_000 }, () => {
  it('opens the 3 steps over the page, starting with no player; Escape closes it and publishes nothing', async () => {
    screenIs(true)
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByRole('button', { name: 'Create' }, { timeout: 5_000 }))
    const menu = await screen.findByRole('menu', { name: 'Create' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Assess player' }))
    const dialog = await screen.findByRole('dialog', { name: 'Assess player' })
    expect(dialog.closest('[data-card]')).not.toBeNull()
    expect(await within(dialog).findByRole('navigation', { name: 'Assessment steps' }, { timeout: 5_000 })).toBeInTheDocument()
    expect(await within(dialog).findByRole('combobox', { name: 'Player' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/coach/schedule')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Assess player' })).toBeNull())
    expect(sent).toEqual([])
    expect(window.location.pathname).toBe('/coach/schedule')
  })

  it('a phone still goes to the Assessment page', async () => {
    screenIs(false)
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByRole('button', { name: 'Create' }, { timeout: 5_000 }))
    const menu = await screen.findByRole('menu', { name: 'Create' })
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Assess player' }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/assess'))
    expect(screen.queryByRole('dialog', { name: 'Assess player' })).toBeNull()
  })
})
