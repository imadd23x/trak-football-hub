/**
 * TRAK-974 (Imad, 22 Dec, on TRAK-946): a standalone assessment (published, not sent in a report) shows on the
 * player's Home as a dated "Your new assessment" in From your coach. It opens My card at Latest assessment: its day,
 * its bands and the coach's message. Shown on My card, it leaves Home. A later report replaces it on both; the report
 * row is unchanged. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, rpc, rpcRows, table } from '../../../../tests/msw/supabase'

const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: null, tactical: score, attitude: score, technical: score, physical: score, coachability: null })
const report = (sentAt: string) => ({ evaluation_id: 'ev-nov', sent_at: sentAt, note: '', report: {
  squad_player_id: 'sq-974', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-08-01',
  report_day: sentAt.slice(0, 10), last_report_day: null, before_season: null, assessments: [rated(sentAt.slice(0, 10), 5)], matches: [],
  objectives: [], trainings: { attended: 0, total: 0 } } })
// Four rating bands, as the pilot's U16 squad is rated.
const ASSESSMENT = { id: 'as-974', work_rate: null, coachability: null, technical: 7, tactical: 7, physical: 5, attitude: 7,
  scale: 'bands', published_at: '2026-12-20T14:46:00Z', coach_name_snapshot: 'Xavi Hernández' }

let me = { id: '' }
let n = 0
let assessmentUrl = ''
function backend({ sentAt = '2026-11-29T18:00:00Z', assessment = ASSESSMENT as typeof ASSESSMENT | null, failed = false } = {}) {
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-974', coach_user_id: 'coach-974', age_group: 'U16', status: 'active', shirt_number: 8 }]),
    table('matches', []), table('report_for_player', [report(sentAt)]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    table('game_lineup_for_players', []), table('event_absences', []),
    rpcRows('matches_for_player', []), rpc('child_events', () => []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpcRows('child_training_plan', []), rpc('get_player_invites_for_current_user', () => []), rpc('my_tasks', () => []),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(String(p_feature))),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('season_plan_for_player', () => []),
    rpc('my_locked_reports', () => []),
    table('coach_shared_feedback', [{ body: 'Great first touch today. Keep scanning before you receive.' }]),
    // The standalone read asks for no report's rows; any other read of assessments gets none.
    http.get(`${SUPABASE_URL}/rest/v1/coach_assessments`, ({ request }) => {
      if (new URL(request.url).searchParams.get('evaluation_id') !== 'is.null') return HttpResponse.json([])
      assessmentUrl = request.url
      if (failed) return HttpResponse.json({ message: 'down' }, { status: 500 })
      return HttpResponse.json(assessment ? [assessment] : [])
    }),
  )
}

beforeEach(() => { me = { id: `player-974-${++n}` }; signInAs(me); assessmentUrl = '' })
afterEach(() => { cleanup(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const fromCoach = () => screen.findByRole('region', { name: /^From / }, { timeout: 8000 })
const latestAssessment = () => screen.findByRole('region', { name: 'Latest assessment' }, { timeout: 8000 })

describe('TRAK-974: a standalone assessment on Home and My card', () => {
  it("Home: a dated Your new assessment, from its coach, opening My card at it; the report row as before", async () => {
    backend()
    renderApp('/player/home')
    const from = await fromCoach()
    const row = (await within(from).findByText('Your new assessment')).closest('li')!
    expect(row).toHaveTextContent('Sun 20 Dec')
    expect(within(row).getByRole('link', { name: /Open/ })).toHaveAttribute('href', '/player/card#assessment')
    // The newest first: the assessment, then the report it came after.
    const items = within(from).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toBe(row)
    expect(within(items[1]).getByRole('link', { name: /Open/ })).toHaveAttribute('href', '/player/development/reports/ev-nov')
    // The player's own published rows that no report sent, newest first; never the private note.
    const url = new URL(assessmentUrl)
    expect(url.searchParams.get('squad_players.linked_player_id')).toBe(`eq.${me.id}`)
    expect(url.searchParams.get('published_at')).toBe('not.is.null')
    expect(url.searchParams.get('order')).toBe('published_at.desc,id.desc')
    expect(url.searchParams.get('select')).not.toContain('private_note')
  }, 20_000)

  it('My card: Latest assessment under Your game, with its day, bands and the message; once shown, it leaves Home', async () => {
    backend()
    renderApp('/player/card#assessment')
    const region = await latestAssessment()
    expect(region).toHaveTextContent('20 Dec')
    expect(within(region).getAllByText('Good').length).toBeGreaterThan(0)
    expect(within(region).getByText('Steady')).toBeInTheDocument()
    expect(within(region).getByText('From Coach Xavi Hernández')).toBeInTheDocument()
    expect(region).toHaveTextContent('Great first touch today. Keep scanning before you receive.')
    const game = screen.getByRole('region', { name: 'Your game' })
    expect(game.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    cleanup()
    renderApp('/player/home')
    const from = await fromCoach()
    expect(within(from).getByText('Your new report')).toBeInTheDocument()
    expect(within(from).queryByText('Your new assessment')).toBeNull()
  }, 20_000)

  it('a player who never opens My card still sees it on Home', async () => {
    backend()
    renderApp('/player/home')
    expect(await within(await fromCoach()).findByText('Your new assessment')).toBeInTheDocument()
    cleanup()
    renderApp('/player/home')
    expect(await within(await fromCoach()).findByText('Your new assessment')).toBeInTheDocument()
  }, 20_000)

  it('a report sent after it replaces it: no row on Home, no Latest assessment on My card', async () => {
    backend({ sentAt: '2026-12-21T18:00:00Z' })
    renderApp('/player/home')
    const from = await fromCoach()
    expect(within(from).getByText('Your new report')).toBeInTheDocument()
    expect(within(from).queryByText('Your new assessment')).toBeNull()
    cleanup()
    renderApp('/player/card')
    await screen.findByRole('region', { name: 'Your game' }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: 'Latest assessment' })).toBeNull()
  }, 20_000)

  it('a failed read: Retry under Latest assessment, and the card still shows', async () => {
    backend({ failed: true })
    renderApp('/player/card')
    const region = await latestAssessment()
    expect(await within(region).findByRole('button', { name: /Retry/ }, { timeout: 8000 })).toBeInTheDocument()
    expect(region).toHaveTextContent(/your latest assessment/)
    expect(screen.getByRole('region', { name: 'My card' })).toBeInTheDocument()
  }, 20_000)
})
