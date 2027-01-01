/**
 * TRAK-820 (IDP 10/27, index TRAK-810): a report the coach has sent waits for the player's self-reflection for its
 * report day. Home and Reports show it locked; opened, it shows the lock and Start; Start opens that day's
 * self-reflection, and sending it opens the report. Meanwhile it's left out everywhere else. Parents never wait, and a
 * failed read of the lock opens every report. Test people are footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { addDays, format, parseISO } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcError, rpcRows, reportCoachName } from '../../../../tests/msw/supabase'
import { dayInZone } from '@/lib/evaluation'
import { loadFamilyReports } from '@/lib/player-report'

const today = dayInZone('UTC', new Date())
const shift = (days: number) => format(addDays(parseISO(today), days), 'yyyy-MM-dd')
const sentReport = (id: string, day: string, last: string | null) => ({
  evaluation_id: id, sent_at: `${day}T18:00:00Z`, note: 'Keep scanning before you receive.',
  report: { squad_player_id: 'sq-820', player_name: 'Pedri González', squad: 'U16', season_starts_on: shift(-60),
    period_from: last ? format(addDays(parseISO(last), 1), 'yyyy-MM-dd') : shift(-60), report_day: day, last_report_day: last,
    before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments: [] },
})
const NEW = sentReport('ev-new', shift(-10), shift(-52)), OLD = sentReport('ev-old', shift(-52), null)
const PLAN = {
  squad: 'U16', squad_player_id: 'sq-820', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: shift(-60), ends_on: shift(200), shared_at: `${shift(-58)}T09:00:00Z`, eval_every: '6w', eval_day: null,
  last_evaluation_on: shift(-10), time_zone: 'UTC', objectives: [], season_objectives: [],
}

let n = 0
function backend(locked: string[] | 'fails' = ['ev-new']) {
  const me = { id: `player-820-${++n}` }
  signInAs(me)
  const sends: Record<string, unknown>[] = []
  const sent: { report_day: string; sent_at: string }[] = []
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => HttpResponse.json(request.url.includes('coach-820')
      ? [{ user_id: 'coach-820', full_name: 'Xabi Alonso' }] : [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }])),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-820', coach_user_id: 'coach-820', age_group: 'U16', status: 'active', player_reflections: [{ report_day: null }] }]),
    table('matches', []), reportCoachName(() => 'Xabi Alonso'), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', [NEW, OLD]), table('report_for_family', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpcRows('season_plan_for_player', [PLAN]),
    locked === 'fails' ? rpcError('my_locked_reports', 500, { message: 'down' }) : rpc('my_locked_reports', () => locked),
    http.get(`${SUPABASE_URL}/rest/v1/player_reflections`, () => HttpResponse.json(sent)),
    rpc('send_reflection', args => {
      sends.push(args); sent.push({ report_day: args.p_report_day as string, sent_at: new Date().toISOString() })
      if (locked !== 'fails') locked.splice(0)
      return 'r-1'
    }),
  )
  return { me, sends }
}

afterEach(() => { cleanup(); localStorage.clear() })
const month = (day: string) => format(parseISO(day), 'MMMM')

describe('TRAK-820: the report opens after the self-reflection', () => {
  it('Home shows it locked; opened, the lock and Start; sending the self-reflection for its day opens the story', async () => {
    const user = userEvent.setup()
    const { sends } = backend()
    renderApp('/player/home')
    const card = await screen.findByRole('link', { name: /Coach Xabi Alonso's report is here/ }, { timeout: 8000 })
    expect(card).toHaveTextContent('Self-reflection first')
    expect(card).toHaveTextContent('New')
    await user.click(card)

    expect(await screen.findByRole('heading', { name: 'Self-reflection first' })).toBeInTheDocument()
    expect(screen.getByText(/^How did .+ go\? Then read Coach Xabi Alonso's report\.$/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Your game, Pedri.' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'What went best?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Long passing' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Going up for headers' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('radio', { name: /Wins their headers/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Send to Coach Xabi Alonso' }))

    // TRAK-1076: the story opens on Overview.
    expect(await screen.findByRole('heading', { name: 'Your game, Pedri.' }, { timeout: 8000 })).toBeInTheDocument()
    expect(sends).toHaveLength(1)
    expect(sends[0]).toMatchObject({ p_squad_player_id: 'sq-820', p_report_day: NEW.report.report_day })
    expect(screen.queryByText('Self-reflection first')).not.toBeInTheDocument()
  })

  it('Reports shows it locked above the list, which leaves it out until then', async () => {
    backend()
    renderApp('/player/development/reports')
    expect(await screen.findByRole('link', { name: /Coach Xabi Alonso's report is here/ }, { timeout: 8000 })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Reports' })
    expect(within(list).getAllByRole('link').map(a => a.getAttribute('aria-label'))).toEqual([`${month(OLD.report.report_day)} report`])
  })

  it('nothing locked: no lock anywhere, and the report is in the list', async () => {
    backend([])
    renderApp('/player/development/reports')
    const list = await screen.findByRole('list', { name: 'Reports' }, { timeout: 8000 })
    expect(within(list).getAllByRole('link')).toHaveLength(2)
    expect(screen.queryByText('Self-reflection first')).not.toBeInTheDocument()
  })

  it('a failed read of the lock opens every report; a parent\'s copy never asks', async () => {
    const { me } = backend('fails')
    const signal = new AbortController().signal
    expect((await loadFamilyReports(me.id, true, signal)).map(r => [r.evaluation_id, r.locked])).toEqual([['ev-new', false], ['ev-old', false]])
    let asked = 0
    server.use(table('report_for_family', [NEW, OLD]), rpc('my_locked_reports', () => { asked++; return ['ev-new'] }))
    expect((await loadFamilyReports(me.id, false, signal)).map(r => r.locked)).toEqual([false, false])
    expect(asked).toBe(0)
  })
})
