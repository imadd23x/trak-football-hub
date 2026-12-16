/**
 * TRAK-747 (Awards 4/5, index TRAK-743): My card has an Awards section under Your game: newest first, each with its icon,
 * its name and why it was given; Player of the match also names its match. With none: "Your first award is waiting for
 * you." A failed read is the frame's Section (Retry), and the card still shows. With the academy's awards switch off,
 * none of it (Tarek, 5 Dec). Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, rpc, rpcRows, table, tableError } from '../../../../tests/msw/supabase'

const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const REPORT = { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-747', player_name: 'Bukayo Saka', squad: 'U18', season_starts_on: '2026-08-01', period_from: '2026-08-01',
  report_day: '2026-11-29', last_report_day: null, before_season: null, assessments: [rated('2026-11-29', 5)], matches: [],
  objectives: [], trainings: { attended: 0, total: 0 } } }
// As the read returns them: newest first.
const AWARDS = [
  { id: 'aw-3', award_type: 'player_of_match', awarded_for: 'Two assists and never stopped pressing', created_at: '2026-11-29T19:00:00Z', event_id: 'ev-lak' },
  { id: 'aw-2', award_type: 'player_of_week', awarded_for: 'Best in training all week', created_at: '2026-11-20T18:00:00Z', event_id: null },
  { id: 'aw-1', award_type: 'effort', awarded_for: null, created_at: '2026-10-02T18:00:00Z', event_id: null },
]
const LAKESIDE = { id: 'ev-lak', event_type: 'match', title: 'Match', event_date: '2026-11-28', start_time: '15:00',
  starts_at: '2026-11-28T11:00:00Z', opponent: 'Lakeside Athletic', home_away: 'home', status: 'scheduled' }

let me = { id: '' }
let n = 0
let awardsUrl = ''
function backend({ awards = AWARDS, failed = false, awardsOn = true }: { awards?: Record<string, unknown>[]; failed?: boolean; awardsOn?: boolean } = {}) {
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bukayo Saka' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-747', coach_user_id: 'coach-747', age_group: 'U18', status: 'active', shirt_number: 7 }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', [REPORT]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    rpcRows('matches_for_player', []), rpcRows('child_events', [LAKESIDE]), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(awardsOn ? ['awards'] : [])]
      .includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('season_plan_for_player', () => []),
    // First, so it sees the read and passes it on to the next handler.
    http.get(`${SUPABASE_URL}/rest/v1/recognition_awards`, ({ request }) => { awardsUrl = request.url }),
    failed ? tableError('recognition_awards', 500, { message: 'down' }) : table('recognition_awards', awards),
  )
}

beforeEach(() => { me = { id: `player-747-${++n}` }; signInAs(me); awardsUrl = '' })
afterEach(() => { cleanup(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

const awardsRegion = () => screen.findByRole('region', { name: 'Awards' }, { timeout: 8000 })

describe('TRAK-747: Awards on My card', () => {
  it('newest first, each with its name and why; Player of the match names its match; under Your game', async () => {
    backend()
    renderApp('/player/card')
    const region = await awardsRegion()
    const items = await within(region).findAllByRole('listitem')
    expect(items.map(item => item.querySelector('p')?.textContent)).toEqual(['Player of the match', 'Player of the Week', 'Award'])
    expect(items[0]).toHaveTextContent('vs Lakeside Athletic, 28 Nov')
    expect(items[0]).toHaveTextContent('Two assists and never stopped pressing')
    expect(items[1]).toHaveTextContent('Best in training all week')
    expect(items[1]).not.toHaveTextContent('Nov,')
    // Each has its icon, drawn for the eye only.
    for (const item of items) expect(item.querySelector('[aria-hidden="true"] svg')).not.toBeNull()
    // The read asks for the player's own awards, newest first.
    const url = new URL(awardsUrl)
    expect(url.searchParams.get('order')).toBe('created_at.desc,id.desc')
    expect(url.searchParams.get('squad_players.linked_player_id')).toBe(`eq.${me.id}`)
    expect(url.searchParams.get('select')).not.toContain('note')
    // Under Your game, before Best match (the 4 Dec picture).
    const game = screen.getByRole('region', { name: 'Your game' })
    expect(game.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  }, 20_000)

  it('none: "Your first award is waiting for you."', async () => {
    backend({ awards: [] })
    renderApp('/player/card')
    const region = await awardsRegion()
    expect(await within(region).findByText('Your first award is waiting for you.')).toBeInTheDocument()
    expect(within(region).queryByRole('list')).toBeNull()
  }, 20_000)

  it('a failed read: Retry for your awards, and the card still shows', async () => {
    backend({ failed: true })
    renderApp('/player/card')
    const region = await awardsRegion()
    expect(await within(region).findByRole('button', { name: /Retry/ }, { timeout: 8000 })).toBeInTheDocument()
    expect(region).toHaveTextContent(/your awards/)
    expect(screen.getByRole('region', { name: 'My card' })).toBeInTheDocument()
  }, 20_000)

  // Tarek, 5 Dec: only where the academy's awards switch is on.
  it("the academy's awards switch off: no Awards, no read", async () => {
    backend({ awardsOn: false })
    renderApp('/player/card')
    expect(await screen.findByRole('region', { name: 'My card' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Awards' })).toBeNull()
    expect(awardsUrl).toBe('')
  }, 20_000)
})
