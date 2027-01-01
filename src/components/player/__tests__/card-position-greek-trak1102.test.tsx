/**
 * TRAK-1102 (found in TRAK-1083's live check): with the app in Greek, My card, a report's card and the frame's card line
 * in More showed the season plan's position as saved, in English ("Midfielder"). They show it in the language showing;
 * the saved position stays English. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { ShirtCard } from '@/components/player/ShirtCard'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'

const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const REPORT = { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-1102', player_name: 'Paul Scholes', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-08-01',
  report_day: '2026-11-29', last_report_day: null, before_season: null, assessments: [rated('2026-11-29', 8)], matches: [], objectives: [],
  trainings: { attended: 0, total: 0 } } }

let me = { id: '' }
let n = 0
function backend() {
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Paul Scholes' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1102', coach_user_id: 'coach-1102', age_group: 'U16', status: 'active', shirt_number: 18 }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', [REPORT]),
    rpcRows('matches_for_player', []), rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 5, total: 6 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || p_feature === 'player_frame'),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-1102', squad: 'U16', coach_name: 'Alex Ferguson', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Midfielder', also_plays: [], roles: [],
      season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
    }]),
  )
}

beforeEach(() => { me = { id: `player-1102-${++n}` }; signInAs(me) })
afterEach(async () => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); await i18n.changeLanguage(SOURCE_LANGUAGE) })

describe('TRAK-1102: the position on the card is in the language showing', () => {
  it('My card and a report’s card (ShirtCard): Midfielder in English, Μέσος in Greek', async () => {
    const { unmount } = render(<ShirtCard name="Paul Scholes" position="Midfielder" level={8} />)
    expect(screen.getByText('Midfielder')).toBeInTheDocument()
    unmount()
    await showLanguage('el', { remember: false })
    render(<ShirtCard name="Paul Scholes" position="Midfielder" level={8} />)
    expect(screen.getByText('Μέσος')).toBeInTheDocument()
    expect(screen.queryByText('Midfielder')).toBeNull()
  })

  it('the frame’s card line in More, in Greek: the level, then the position in lower case', async () => {
    await showLanguage('el')
    backend()
    renderApp('/player/home')
    await screen.findByRole('link', { name: i18n.t('nav:myCard') }, { timeout: 8000 })
    await userEvent.click(screen.getByRole('tab', { name: i18n.t('nav:more') }))
    const rows = await within(await screen.findByRole('dialog', { name: i18n.t('nav:more') })).findAllByRole('link')
    await vi.waitFor(() => expect(rows[0]).toHaveTextContent(/, μέσος$/))
    expect(rows[0]).not.toHaveTextContent(/midfielder/i)
  }, 20_000)
})
