/** TRAK-1066: award records appear as collectible pins in the player's badge collection. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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
  { id: 'aw-4', award_type: 'player_of_match', awarded_for: null, created_at: '2026-11-22T18:00:00Z', event_id: 'ev-north' },
  { id: 'aw-2', award_type: 'player_of_the_week', awarded_for: 'Best in training all week', created_at: '2026-11-20T18:00:00Z', event_id: null },
  { id: 'aw-1', award_type: 'effort', awarded_for: null, created_at: '2026-10-02T18:00:00Z', event_id: null },
]
const LAKESIDE = { id: 'ev-lak', event_type: 'match', title: 'Match', event_date: '2026-11-28', start_time: '15:00',
  starts_at: '2026-11-28T11:00:00Z', opponent: 'Lakeside Athletic', home_away: 'home', status: 'scheduled' }

const NORTHBANK = { ...LAKESIDE, id: 'ev-north', event_date: '2026-11-21', starts_at: '2026-11-21T11:00:00Z', opponent: 'Northbank', home_away: 'away' }

let me = { id: '' }
let n = 0
let awardsUrl = ''
function backend({ awards = AWARDS, failed = false, awardsOn = true, badgesOn = false }: { awards?: Record<string, unknown>[]; failed?: boolean; awardsOn?: boolean; badgesOn?: boolean } = {}) {
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bukayo Saka' }]),
    table('player_details', [{ shirt_number: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-747', coach_user_id: 'coach-747', age_group: 'U18', status: 'active', shirt_number: 7 }]),
    table('matches', []), table('coach_assessments', []), table('report_for_player', [REPORT]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []),
    rpcRows('matches_for_player', []), rpcRows('child_events', [LAKESIDE, NORTHBANK]), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]),
    rpc('family_training_history', () => []), rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(awardsOn ? ['awards'] : []), ...(badgesOn ? ['badges'] : [])]
      .includes(p_feature as string)),
    rpc('my_badge_counts', () => ({ met_objectives: [], apps: 0 })),
    rpc('my_month_challenges', () => ({})), rpc('my_locked_reports', () => []),
    table('play_it_right_played', []), table('play_it_right_best', []),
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

describe('TRAK-1066: award badges on My card', () => {
  it('renders distinct match wins and a legacy award inside Badges, and opens the right detail', async () => {
    backend()
    renderApp('/player/card')
    const region = await awardsRegion()
    const items = await within(region).findAllByRole('listitem')
    expect(screen.getByRole('region', { name: 'Badges' })).toContainElement(region)
    expect(items).toHaveLength(4)
    expect(items[0]).toHaveTextContent('vs Lakeside Athletic')
    expect(items[1]).toHaveTextContent('at Northbank')
    expect(within(items[2]).getByRole('button', { name: /^Player of the Week/ })).toBeInTheDocument()
    expect(within(items[3]).getByRole('button', { name: /^Award/ })).toBeInTheDocument()
    await userEvent.click(within(items[0]).getByRole('button'))
    const detail = await screen.findByRole('dialog', { name: 'Awards' })
    expect(within(detail).getByText('28 November 2026')).toBeInTheDocument()
    expect(within(detail).getByText('Two assists and never stopped pressing')).toBeInTheDocument()
    expect(within(detail).getByRole('link', { name: 'Open match' })).toHaveAttribute('href', '/player/events/ev-lak')

    const url = new URL(awardsUrl)
    expect(url.searchParams.get('order')).toBe('created_at.desc,id.desc')
    expect(url.searchParams.get('squad_players.linked_player_id')).toBe(`eq.${me.id}`)
    expect(url.searchParams.get('select')).not.toContain(',note')
  }, 20_000)

  it('shows a monthly award’s supplied performance and grant date', async () => {
    backend({ awards: [{ id: 'aw-month', award_type: 'player_of_month', awarded_for: '7 goals and 2 assists',
      created_at: '2026-12-04T12:00:00Z', event_id: null }] })
    renderApp('/player/card#awards')
    const region = await awardsRegion()
    await userEvent.click(await within(region).findByRole('button', { name: /Player of the Month/ }))
    const detail = await screen.findByRole('dialog', { name: 'Awards' })
    expect(within(detail).getByText('7 goals and 2 assists')).toBeInTheDocument()
    expect(within(detail).getByText('Awarded 4 December 2026')).toBeInTheDocument()
    expect(within(detail).queryByRole('link', { name: 'Open match' })).toBeNull()
  }, 20_000)

  it('none: "Your first award is waiting for you."', async () => {
    backend({ awards: [] })
    renderApp('/player/card')
    const region = await awardsRegion()
    expect(await within(region).findByText('Your first award is waiting for you.')).toBeInTheDocument()
    expect(within(region).queryByRole('list')).toBeNull()
  }, 20_000)

  it('a failed read: Retry for your awards, and the card still shows', async () => {
    backend({ failed: true, badgesOn: true })
    renderApp('/player/card')
    const region = await awardsRegion()
    expect(await within(region).findByRole('button', { name: /Retry/ }, { timeout: 8000 })).toBeInTheDocument()
    expect(region).toHaveTextContent(/your awards/)
    expect(screen.getByRole('region', { name: 'My card' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Getting started' })).toBeInTheDocument()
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
