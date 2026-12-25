/**
 * TRAK-990: a parent's page never shows its old look first. Whether the academy has the family look (family_look) is
 * known before anything of the page shows, on a phone as on a laptop. Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

const CHILD = 'child-990'
const realMatchMedia = window.matchMedia
function screenIs(laptop: boolean) {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: laptop && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(laptop ? 1440 : 390)
}

let n = 0
let answer: () => void
beforeEach(() => {
  localStorage.clear()
  const me = { id: `parent-990-${++n}` }
  const held = new Promise<void>(resolve => { answer = resolve })
  signInAs(me)
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => (new URL(request.url).searchParams.get('user_id') ?? '').includes(me.id)
      ? HttpResponse.json({ id: 'p', user_id: me.id, role: 'parent', full_name: 'Cesare Maldini', nationality: null })
      : HttpResponse.json([{ user_id: CHILD, full_name: 'Paolo Maldini' }])),
    table('player_parent_links', [{ player_user_id: CHILD }]), table('player_details', []), table('parental_consents', []),
    table('squad_players', [{ id: 'sq-990', coach_user_id: 'coach-990' }]), table('recognition_awards', []), table('coach_assessments', []),
    table('matches', []), table('game_for_family', []), table('game_review_for_family', []),
    rpcRows('child_events', []), rpcRows('family_training_history', []), rpcRows('get_children_awaiting_consent', []),
    rpcRows('get_roster_children_awaiting_consent', []), rpcRows('get_my_child_logins', []), rpcRows('get_my_approved_children_awaiting_signup', []),
    rpcRows('season_plan_for_player', []), rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpc('guardian_consent_applies', () => false),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/family_feature_on`, async ({ request }) => {
      const { p_feature } = await request.json() as { p_feature: string }
      await held
      return HttpResponse.json(p_feature === 'family_look')
    }),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; vi.restoreAllMocks(); delete document.documentElement.dataset.layout })

describe("TRAK-990: a parent's page waits for its look", () => {
  it.each([['a phone', false], ['a laptop', true]])('%s: nothing of Home until the switch has answered, then the family look', async (_, laptop) => {
    screenIs(laptop)
    renderApp('/parent/home')
    await new Promise(resolve => setTimeout(resolve, 600))
    expect(screen.queryAllByRole('heading', { hidden: true })).toEqual([])
    expect(screen.queryByText(/Maldini/)).toBeNull()
    answer()
    expect(await screen.findByRole('heading', { name: 'This week', level: 2 }, { timeout: 5000 })).toBeInTheDocument()
  }, 15_000)
})
