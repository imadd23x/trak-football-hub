/**
 * TRAK-748 (Awards 5/5, index TRAK-743), through the app: the player's bell lists a new award where the academy's
 * awards switch and the player frame are on, and never reads awards where awards are off. The parents' bell rings too,
 * opening Home's Recognition; with awards or the player frame off, it is as today. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, rpc, rpcRows, table } from '../../../../tests/msw/supabase'

const openBell = async (name = /^Alerts/) => {
  await userEvent.click(await screen.findByRole('button', { name }, { timeout: 8000 }))
  return screen.findByRole('dialog', { name: 'Alerts' })
}
const titles = (panel: HTMLElement) => within(panel).queryAllByRole('button', { name: /Show details$/ }).map(b => b.getAttribute('aria-label'))

let n = 0
let switches: string[]
let asked: string[]
let awardReads: number
beforeEach(() => { localStorage.clear(); asked = []; awardReads = 0 })
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const LAKESIDE = { id: 'ev-lak', event_type: 'match', title: 'Match', event_date: '2026-11-28', start_time: '15:00',
  starts_at: '2026-11-28T11:00:00Z', opponent: 'Lakeside Athletic', home_away: 'home', status: 'scheduled' }

describe("TRAK-748: the player's bell follows the switches", { timeout: 20_000 }, () => {
  beforeEach(() => {
    const me = { id: `player-748-${++n}` }
    signInAs(me)
    switches = ['family_look', 'player_frame', 'awards']
    server.use(
      table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
      table('player_details', [{ shirt_number: null, age_group: 'U16' }]),
      table('squad_players', [{ id: 'sq-748', coach_user_id: 'coach-748', age_group: 'U16', status: 'active', shirt_number: 10 }]),
      table('matches', []), table('coach_assessments', []), table('report_for_player', []), table('squad_player_profiles', []),
      table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('user_seen_marks', []),
      rpcRows('matches_for_player', []), rpcRows('child_events', [LAKESIDE]), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
      rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
      rpc('family_feature_on', ({ p_feature }) => { asked.push(p_feature as string); return switches.includes(p_feature as string) }),
      rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
      rpc('season_plan_for_player', () => []),
      http.get(`${SUPABASE_URL}/rest/v1/recognition_awards`, () => {
        awardReads++
        return HttpResponse.json([{ id: 'aw-9', award_type: 'player_of_match', awarded_for: null, created_at: '2026-11-29T19:00:00Z',
          event_id: 'ev-lak', coach_name_snapshot: 'Xabi Alonso' }])
      }),
    )
  })

  // In the look, the bell is on Home's top bar.
  it('with awards and the frame on, the award rings it, naming its match', async () => {
    renderApp('/player/home')
    const panel = await openBell(/^Alerts, 1 unread$/)
    expect(titles(panel)).toContain('New award: Player of the match, unread. Show details')
    expect(within(panel).getByText('From Coach Xabi Alonso · vs Lakeside Athletic, 28 Nov')).toBeInTheDocument()
  })

  it("with the academy's awards switch off, it doesn't, and never reads them", async () => {
    switches = ['family_look', 'player_frame']
    renderApp('/player/home')
    await waitFor(() => expect(asked).toContain('awards'), { timeout: 8000 })
    const panel = await openBell()
    expect(titles(panel).filter(t => /New award/.test(t ?? ''))).toEqual([])
    expect(awardReads).toBe(0)
  })
})

const CHILD = 'child-lamine-748'
describe("TRAK-748: the parents' bell", { timeout: 20_000 }, () => {
  beforeEach(() => {
    const parent = { id: `parent-748-${++n}` }
    signInAs(parent)
    switches = ['awards', 'player_frame']
    server.use(
      http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
        const who = new URL(request.url).searchParams.get('user_id') ?? ''
        if (who.includes(parent.id)) return HttpResponse.json({ id: 'p', user_id: parent.id, role: 'parent', full_name: 'Sheila Ebana', nationality: null })
        return HttpResponse.json([{ user_id: CHILD, full_name: 'Lamine Yamal' }, { user_id: 'coach-748', full_name: 'Xabi Alonso' }])
      }),
      table('player_parent_links', [{ player_user_id: CHILD }]),
      table('player_details', [{ position: 'Winger', current_club: 'Rehearsal FC', age_group: 'U16' }]),
      table('parental_consents', []), table('squad_players', [{ id: 'sq-748', coach_user_id: 'coach-748' }]),
      table('recognition_awards', [{ id: 'aw-9', created_at: '2026-11-29T19:00:00Z', coach_user_id: 'coach-748',
        award_type: 'player_of_week', awarded_for: 'Best in training all week', note: null }]),
      table('coach_assessments', []), table('matches', []), table('game_for_family', []), table('game_review_for_family', []),
      table('report_for_family', []), table('user_seen_marks', []), table('squad_player_profiles', []),
      rpcRows('child_events', []), rpcRows('family_training_history', []), rpcRows('get_children_awaiting_consent', []),
      rpcRows('get_roster_children_awaiting_consent', []), rpcRows('get_my_child_logins', []), rpcRows('get_my_approved_children_awaiting_signup', []),
      rpcRows('season_plan_for_player', []), rpcRows('family_academy', [{ name: 'Rehearsal FC', logo_url: null }]),
      rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
      rpc('guardian_consent_applies', () => true),
      rpc('family_feature_on', ({ p_feature }) => switches.includes(p_feature as string)),
    )
  })

  it("rings it, and opens Home's Recognition", async () => {
    const scrolled = vi.fn()
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scrolled
    onTestFinished(() => { Element.prototype.scrollIntoView = original })
    renderApp('/parent/home')
    const panel = await openBell(/^Alerts, 1 unread$/)
    await userEvent.click(within(panel).getByRole('button', { name: /^New award: Player of the Week.*Show details$/ }))
    expect(within(panel).getByText('From Coach Xabi Alonso · Best in training all week')).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: 'See the award' }))
    await waitFor(() => expect(window.location.hash).toBe('#recognition'))
    await waitFor(() => expect(scrolled.mock.contexts.some(el => (el as Element).id === 'recognition')).toBe(true))
  })

  it.each([['awards', ['player_frame']], ['the player frame', ['awards']]])('with %s off, no award', async (_off, on) => {
    switches = on
    renderApp('/parent/home')
    expect(await screen.findByRole('region', { name: 'Recognition' }, { timeout: 8000 })).toBeInTheDocument()
    const panel = await openBell()
    expect(titles(panel).filter(t => /New award/.test(t ?? ''))).toEqual([])
  })
})
