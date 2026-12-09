/**
 * TRAK-698 (Player frame 4/14, index TRAK-690): with the player_frame switch on, Home shows seven parts in this order:
 * today's line, This week, My tasks, This season, My development, Season so far, Latest from your coach. Each links
 * where the issue says. With the switch off, Home is today's. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { localTodayISO } from '@/lib/event-time'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { KIT_COLLECTIONS, snapshotKit } from '@/lib/kit-templates'
import { bandChange, type PlayerReport } from '@/lib/player-report'

const today = localTodayISO()
const inDays = (d: number) => { const day = new Date(`${today}T12:00:00`); day.setDate(day.getDate() + d); return day.toISOString().slice(0, 10) }
const ratings = (n: number) => ({ work_rate: n, technical: n, physical: n, coachability: n, attitude: n, tactical: n })
const report = (over: Partial<PlayerReport> = {}): PlayerReport => ({
  squad_player_id: 'sq-698', player_name: 'Theodoros Zagorakis', squad: 'U18', season_starts_on: '2026-08-01',
  period_from: '2026-10-26', report_day: '2026-11-29', last_report_day: '2026-10-25', before_season: null, matches: [],
  objectives: [], trainings: { attended: 0, total: 0 },
  assessments: [{ id: 'a-oct', day: '2026-10-25', ...ratings(5) }, { id: 'a-nov', day: '2026-11-29', ...ratings(8) }], ...over,
})

let frameOn = true
let n = 0
beforeEach(() => {
  frameOn = true
  const me = { id: `player-698-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Theodoros Zagorakis' }]),
    table('player_details', [{ current_club: null, age_group: 'U18' }]),
    table('squad_players', [{ id: 'sq-698', coach_user_id: 'coach-698', age_group: 'U18', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []),
    table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', report: report(), note: 'Great month. Keep scanning.' }]),
    rpcRows('child_events', [
      { id: 'ev-today', event_type: 'training', title: null, event_date: today, start_time: '17:00:00', status: 'scheduled', sequence: 1, kit: 'Blue kit and water' },
      { id: 'ev-match', event_type: 'match', title: null, event_date: inDays(3), start_time: '15:00:00', status: 'scheduled', sequence: 1, opponent: 'Rehearsal FC', home_away: 'away' },
    ]),
    rpcRows('child_training_attendance', [{ attended: 5, total: 6 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    rpc('my_tasks', () => [{ task_id: 't-1', title: 'Bring your shin pads', source_type: 'manual', source_id: null, answer_kind: 'got_it',
      due_at: `${inDays(2)}T12:00:00Z`, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false }]),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-698', squad: 'U18', coach_name: 'Otto Rehhagel', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Midfielder', also_plays: [], roles: [],
      season_objectives: [],
      objectives: [
        { id: 'po-1', slot: 1, title: 'Scans before receiving', status: 'open', current: 'some_progress', supports: null, history: [] },
        { id: 'po-2', slot: 2, title: 'Screens the back four', status: 'met', current: 'met', supports: null, history: [] },
      ],
      is_new: false, shared_at: '2026-11-01T10:00:00Z',
    }]),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

/** True when `a` comes before `b` on the page. */
const before = (a: Element, b: Element) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('TRAK-698: Home in the player frame', () => {
  it('switch on: the seven parts in order, each linking where it should', async () => {
    renderApp('/player/home')
    const latest = await screen.findByRole('region', { name: 'Latest from your coach' }, { timeout: 8000 })
    const parts = [
      await screen.findByText('Training today at 17:00. Bring: Blue kit and water.'),
      await screen.findByText('This week'),
      await screen.findByRole('region', { name: 'My tasks' }),
      screen.getByRole('region', { name: 'This season' }),
      screen.getByRole('region', { name: 'My development' }),
      screen.getByRole('region', { name: 'Season so far' }),
      latest,
    ]
    for (let i = 1; i < parts.length; i++) expect(before(parts[i - 1], parts[i]), `part ${i} before part ${i + 1}`).toBe(true)

    const season = parts[3] as HTMLElement
    expect(await within(season).findByText('Midfielder, U18')).toBeInTheDocument()
    expect(within(season).getByText('Up from Steady in October')).toBeInTheDocument()
    expect(within(season).getByRole('link', { name: 'Match vs Rehearsal FC (away)' })).toHaveAttribute('href', '/player/events/ev-match')

    const dev = parts[4] as HTMLElement
    expect(await within(dev).findByText('Scans before receiving')).toBeInTheDocument()
    expect(within(dev).queryByText('Screens the back four')).toBeNull()
    expect(within(dev).getByRole('link', { name: /Open my objectives/ })).toHaveAttribute('href', '/player/development/objectives')

    const tiles = within(parts[5] as HTMLElement).getAllByRole('link')
    expect(tiles.map(tile => tile.getAttribute('href'))).toEqual(['/player/stats', '/player/stats', '/player/stats'])

    expect(within(latest).getByText('Great month. Keep scanning.')).toBeInTheDocument()
    expect(within(latest).getByRole('link', { name: /Read your report/ })).toHaveAttribute('href', '/player/development/reports/ev-nov')

    // Today's cards that leave Home with the switch on.
    expect(screen.queryByRole('region', { name: 'My season' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Latest report' })).toBeNull()
  }, 20_000)

  it("switch off: today's Home, none of the frame's parts", async () => {
    frameOn = false
    renderApp('/player/home')
    expect(await screen.findByRole('region', { name: 'My tasks' }, { timeout: 8000 })).toBeInTheDocument()
    for (const part of ['This season', 'My development', 'Latest from your coach']) expect(screen.queryByRole('region', { name: part })).toBeNull()
    expect(screen.queryByText(/today at 17:00/)).toBeNull()
  }, 20_000)
})

describe('TRAK-698: the level against the report before', () => {
  it('says up, down or the same, and nothing at the first report', () => {
    expect(bandChange(report())).toMatchObject({ way: 'up', before: { word: 'Steady' }, month: 'October' })
    expect(bandChange(report({ assessments: [{ id: 'a', day: '2026-10-25', ...ratings(8) }, { id: 'b', day: '2026-11-29', ...ratings(5) }] })))
      .toMatchObject({ way: 'down', before: { word: 'Good' } })
    expect(bandChange(report({ assessments: [{ id: 'a', day: '2026-10-25', ...ratings(8) }, { id: 'b', day: '2026-11-29', ...ratings(8) }] })))
      .toMatchObject({ way: 'same' })
    expect(bandChange(report({ last_report_day: null }))).toBeNull()
  })
})

describe('TRAK-792: today\'s line in Greek', () => {
  afterEach(async () => { await i18n.changeLanguage(SOURCE_LANGUAGE) })

  it('a team kit reads in Greek, though the event keeps it in English', async () => {
    const kits = KIT_COLLECTIONS.find(collection => collection.id === 'red-white')!.kits
    server.use(rpcRows('child_events', [{
      id: 'ev-today', event_type: 'training', title: null, event_date: today, start_time: '17:00:00', status: 'scheduled', sequence: 1,
      kit: 'Home kit: Red shirt with white stripes, white trim, white shorts, red socks', kit_snapshot: snapshotKit(kits, 'home'),
    }]))
    await showLanguage('el')
    renderApp('/player/home')
    expect(await screen.findByText('Προπόνηση σήμερα στις 17:00. Φέρε: Εμφάνιση εντός: Φανέλα σε κόκκινο με ρίγες σε λευκό, '
      + 'τελείωμα σε λευκό, σορτς σε λευκό, κάλτσες σε κόκκινο.', undefined, { timeout: 8000 })).toBeInTheDocument()
  }, 20_000)
})
