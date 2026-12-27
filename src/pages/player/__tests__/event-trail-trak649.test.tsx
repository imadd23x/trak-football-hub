/**
 * TRAK-649: opened from a direct link (no app screen before it), every event's trail read "Matches ›" and went to
 * Matches (live check, 29 Nov). Now the trail follows TRAK-645's tab rule: a training says Trainings, a match or a
 * tournament Matches, any other event Home. Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table } from '../../../../tests/msw/supabase'
import { asUprightTablet } from '@/test/upright-tablet'

// TRAK-982: a phone shows only the way back; these checks read the whole trail, as an upright tablet shows it.
asUprightTablet()

const PLAYER = { id: 'trail-player' }
const today = new Date().toLocaleDateString('en-CA')
const event = (id: string, event_type: string) => ({ id, event_type, title: `A ${event_type}`, event_date: today,
  start_time: '23:30:00', status: 'scheduled', sequence: 1, updated_at: '2026-11-26T09:00:00Z', opponent: null })

beforeEach(() => {
  signInAs(PLAYER)
  server.use(
    table('profiles', [{ user_id: PLAYER.id, role: 'player', full_name: 'Paolo Maldini' }]),
    table('player_details', [{ position: 'Defender', current_club: 'Rehearsal FC', age_group: 'U18' }]),
    table('squad_players', [{ id: 'squad-1', coach_user_id: 'coach-1' }]), table('coach_assessments', []),
    table('coach_shared_feedback', []), table('game_for_family', []), table('game_for_player', []),
    table('game_review_for_family', []), table('game_review_for_player', []), table('game_lineup_for_players', []),
    table('matches', []), table('event_absences', []),
    rpcRows('season_plan_for_player', []), rpcRows('family_academy', [{ name: 'Rehearsal FC', logo_url: null }]),
    rpcRows('child_training_attendance', []), rpcRows('child_training_plan', []),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look'),
    rpc('my_tasks', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('TRAK-649: opened from a direct link, the trail names the event\'s own tab', { timeout: 20_000 }, () => {
  for (const [type, label, href] of [['training', 'Trainings', '/player/trainings'], ['match', 'Matches', '/player/matches'],
    ['tournament', 'Matches', '/player/matches'], ['other', 'Home', '/player/home']] as const) {
    it(`a ${type}: "${label} ›", to ${href}`, async () => {
      server.use(rpcRows('child_events', [event(`ev-${type}`, type)]))
      renderApp(`/player/event/ev-${type}`)
      const trail = await screen.findByRole('navigation', { name: 'Breadcrumb' }, { timeout: 5000 })
      expect(within(trail).getByRole('link', { name: label })).toHaveAttribute('href', href)
    })
  }
})
