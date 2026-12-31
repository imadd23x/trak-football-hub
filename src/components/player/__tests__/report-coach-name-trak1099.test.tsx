/**
 * TRAK-1099: a player's report names their coach. The name is the one the report's own assessment kept when the coach
 * sent it: a player can't read the coach's profile (players get no rule on profiles, TRAK-300), so here, as live, the
 * coach's profile answers nothing. The story's Coach's note and Training, and the Full report, say "Coach <name>" in
 * English and Greek; a parent's copy names the coach the same way; nobody asks for the coach's profile. With no name
 * kept, it stays "Coach" (TRAK-1081's test). Footballers' names, synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, reportCoachName, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { showLanguage } from '@/lib/i18n'
import type { PlayerReport } from '@/lib/player-report'

const COACH = 'coach-1099'
const REPORT: PlayerReport = {
  squad_player_id: 'sq-1099', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-11-05',
  report_day: '2026-12-16', last_report_day: '2026-11-04', before_season: null,
  assessments: [{ id: 'a-dec', day: '2026-12-16', work_rate: 8, tactical: 8, attitude: 8, technical: 8, physical: 8, coachability: 8 }],
  matches: [], trainings: { attended: 11, total: 12 },
  objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track', source: 'coach', player_word: 'on_track' }],
}
const ROW = { evaluation_id: 'ev-dec', sent_at: '2026-12-16T09:00:00Z', note: 'You ran the middle this month.', report: REPORT }

let coachProfileAsked = 0
let n = 0
function common(me: { id: string }, profile: Record<string, unknown>) {
  coachProfileAsked = 0
  signInAs(me)
  server.use(
    // As live: a player's (or here anyone's) read of the coach's profile comes back empty.
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
      if (request.url.includes(COACH)) { coachProfileAsked++; return HttpResponse.json([]) }
      return HttpResponse.json(request.url.includes(me.id) ? profile : [{ user_id: 'child-1099', full_name: 'Pedri González' }])
    }),
    table('squad_players', [{ id: 'sq-1099', coach_user_id: COACH, age_group: 'U16', status: 'active', shirt_number: 8, player_reflections: [{ report_day: null }] }]),
    table('report_for_player', [ROW]), table('report_for_family', [ROW]), rpc('my_locked_reports', () => []),
    reportCoachName(() => 'Xabi Alonso'), table('coach_assessments', []),
    table('player_details', [{ current_club: null, age_group: 'U16' }]), table('matches', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('player_reflections', []), table('profiles_public', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_season_summary', () => []),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, () => new HttpResponse(null, { status: 201 })),
  )
}
afterEach(async () => { cleanup(); localStorage.clear(); await showLanguage('en') })

const LIST = '/player/development/reports'
const coachWord = (name: string) => screen.findByRole('img', { name: new RegExp(`^${name}: Scan before you receive`) }, { timeout: 8000 })

describe('TRAK-1099: the player’s report names the coach', () => {
  beforeEach(() => common({ id: `player-1099-${++n}` }, { id: 'p', user_id: 'me', role: 'player', full_name: 'Pedri González' }))

  for (const [lang, named] of [['en', 'Coach Xabi Alonso'], ['el', 'Προπονητής Xabi Alonso']] as const) {
    it(`${lang}: the story’s Coach’s note is signed, Training and the Full report name the coach`, async () => {
      await showLanguage(lang)
      renderApp(`${LIST}/ev-dec?chapter=coach`)
      const note = await screen.findByText('You ran the middle this month.', {}, { timeout: 8000 })
      expect(within(note.closest('figure')!).getByText(named)).toBeInTheDocument()
      cleanup()
      renderApp(`${LIST}/ev-dec?chapter=training`)
      expect(await coachWord(named)).toBeInTheDocument()
      cleanup()
      renderApp(`${LIST}/ev-dec/full`)
      expect(await coachWord(named)).toBeInTheDocument()
      expect(coachProfileAsked).toBe(0)
    }, 30_000)
  }
})

describe('TRAK-1099: a parent’s copy names the coach the same way', () => {
  beforeEach(() => {
    const me = { id: `parent-1099-${++n}` }
    common(me, { id: 'p', user_id: me.id, role: 'parent', full_name: 'Gabi González', nationality: null })
    server.use(
      table('player_parent_links', [{ player_user_id: 'child-1099' }]), table('parental_consents', []),
      rpcRows('get_children_awaiting_consent', []), rpcRows('get_roster_children_awaiting_consent', []),
      rpcRows('get_my_child_logins', []), rpcRows('get_my_approved_children_awaiting_signup', []),
      rpc('guardian_consent_applies', () => true),
    )
  })

  it('the parents’ copy: "Coach Xabi Alonso" on the objective, from the report’s assessment', async () => {
    renderApp('/parent/report/ev-dec')
    expect(await coachWord('Coach Xabi Alonso')).toBeInTheDocument()
    expect(coachProfileAsked).toBe(0)
  }, 20_000)
})
