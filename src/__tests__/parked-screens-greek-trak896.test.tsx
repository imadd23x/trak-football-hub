import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../tests/support/render-app'
import { signInAs } from '../../tests/support/session'
import { server } from '../../tests/msw/server'
import { rpc, SUPABASE_URL } from '../../tests/msw/supabase'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { parentAlerts } from '@/lib/parent-data'

/* TRAK-896: the parked "Coming soon" screens read in Greek on a Greek page: coach Assistant, parent Alerts and every
   academy screen, with the pill. Each screen's Greek proves it was translated; the English the issue found must be gone. */

let sequence = 0
let role = 'coach'
const endpoint = (name: string) => `${SUPABASE_URL}/rest/v1/${name}`
const TABS = ['Overview', 'Squads', 'Radar', 'Coaches', 'Profile']
const screens: [string, string, string, string[]][] = [
  ['coach', '/coach/assistant', 'ΔΟΚΙΜΑΣΤΕ ΝΑ ΡΩΤΗΣΕΤΕ', ['TRY ASKING', 'Warm-up ideas', 'About these recommendations', 'Plan a training session']],
  ['parent', '/parent/alerts', 'Ειδοποιήσεις', ['Alerts']],
  ['club', '/club/home', 'Σύνολο παικτών', ['Pilot Active', 'Total Players', 'Assessments this week', 'Read-only view', ...TABS]],
  ['club', '/club/squads', 'Φίλτρο ανά ηλικιακή κατηγορία', ['Filter by age group', 'Players', 'No players found', ...TABS]],
  ['club', '/club/coaches', 'Συνδεδεμένοι προπονητές', ['Connected Coaches', 'Players join', ...TABS]],
  ['club', '/club/profile', 'Διαχειριστής', ['Administrator', 'Account, password', ...TABS]],
  ['club', '/club/radar', 'Ραντάρ εξέλιξης', ['Movement Radar', 'Players to Watch', 'No players above', ...TABS]],
]

beforeEach(async () => {
  vi.stubEnv('DEV', false)
  const account = `parked-greek-${++sequence}`
  signInAs({ id: account })
  Element.prototype.scrollTo = () => {}
  server.use(
    http.get(endpoint('profiles'), () => HttpResponse.json([{ id: account, user_id: account, role, full_name: 'Synthetic Actor', invite_code: 'SYN896', language: 'el' }])),
    rpc('get_children_awaiting_consent', () => []),
    rpc('get_roster_children_awaiting_consent', () => []),
    rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('coach_squad_player_consent_required', () => false),
    rpc('feature_on', () => false),
    http.post(endpoint('telemetry_events'), () => HttpResponse.json(null, { status: 201 })),
    http.get(endpoint(':other'), () => HttpResponse.json([])),
  )
  await showLanguage('el')
})
afterEach(async () => { cleanup(); vi.unstubAllEnvs(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

describe('TRAK-896: parked screens in Greek', () => {
  it.each(screens)('%s at %s reads in Greek, the "Coming soon" pill too', async (actor, path, greek, english) => {
    role = actor
    renderApp(path)
    expect((await screen.findAllByText(greek, {}, { timeout: 4000 })).length).toBeGreaterThan(0)
    expect(screen.getByRole('note', { name: 'Αυτή η οθόνη έρχεται σύντομα' })).toHaveTextContent('Σύντομα')
    // Each piece of text on its own: the page's text run together has no spaces between a tab's word and the next.
    for (const text of english) expect(screen.queryAllByText(new RegExp(`\\b${text}\\b`)), `"${text}" is still in English`).toHaveLength(0)
  })

  it('names a logged match and an award on the parent Alerts in Greek', () => {
    const alerts = parentAlerts(
      [{ id: 'm1', opponent: 'Rivals FC', team_score: 2, opponent_score: 1, created_at: '2026-12-20T10:00:00Z' }] as never,
      { assessments: [], awards: [{ id: 'a1', award_type: 'player_of_match', awarded_for: null, coach_user_id: null, created_at: '2026-12-21T10:00:00Z' }], coachNames: {} } as never)
    expect(alerts.map(alert => [alert.title, alert.description])).toEqual([
      ['Παίκτης του αγώνα', 'από τον προπονητή'],
      ['Καταγράφηκε αγώνας', 'με Rivals FC, 2–1'],
    ])
  })
})
