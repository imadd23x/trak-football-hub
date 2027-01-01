/**
 * TRAK-823 (IDP 13/27, v7): the report screens with idp on. The player's story opens on Your progress (the report
 * period, and since TRAK-843 the coach's report's rating tiles and season chart without the overall), then Your
 * objectives (the coach's word beside the player's own, Your choice), From your coach and Next period's objectives with
 * their dates. A parent reads the same report on the family page, with the player's name in place of "You", and no
 * Then and now. The coach's preview drops what he marks Met from the next period and adds what he adds. Footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL, reportCoachName } from '../../../../tests/msw/supabase'
import { storySteps, withEntry, type PlayerReport, type ReportAssessment } from '@/lib/player-report'

const four = (day: string, technical: number, tactical: number, physical: number, attitude: number): ReportAssessment =>
  ({ id: `a-${day}`, day, technical, tactical, physical, attitude, work_rate: null, coachability: null, scale: 'bands' })
const report = (): PlayerReport => ({
  squad_player_id: 'sq-823', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-12-06', last_report_day: '2026-10-25', before_season: null,
  assessments: [four('2026-10-25', 5, 5, 5, 5), four('2026-12-06', 8, 7, 3, 10)],
  matches: [], trainings: { attended: 5, total: 6 },
  objectives: [
    { id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track', source: 'own', player_word: 'some_progress' },
    { id: 'po-2', title: 'Play forward on the half-turn', at_last_report: null, now: 'not_yet', source: 'player' },
  ],
  scale: 'bands', report_days: ['2026-09-13', '2026-10-25', '2026-12-06', '2027-01-17'],
  next_period: { from: '2026-12-07', to: '2027-01-17' },
  next_objectives: [{ id: 'po-1', title: 'Scan before you receive', source: 'own' }, { id: 'po-3', title: 'Win the first header', source: 'player' }],
})
const ROW = { evaluation_id: 'ev-dec', sent_at: '2026-12-06T18:00:00Z', note: 'Brave on the ball all month.', report: report() }

let n = 0
const FEATURES = ['family_look', 'player_frame', 'idp']
function common(profile: Record<string, unknown> | Record<string, unknown>[]) {
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => HttpResponse.json(request.url.includes('coach-823')
      ? [{ user_id: 'coach-823', full_name: 'Xabi Alonso' }] : profile)),
    table('squad_players', [{ id: 'sq-823', coach_user_id: 'coach-823', age_group: 'U16', status: 'active', player_reflections: [{ report_day: null }] }]),
    table('report_for_player', [ROW]), table('report_for_family', [ROW]), rpc('my_locked_reports', () => []),
    rpc('family_feature_on', ({ p_feature }) => FEATURES.includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
  )
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); document.documentElement.classList.remove('trak-nextgen'); localStorage.clear() })

describe('TRAK-823: the parts', () => {
  it("the story's steps and the coach's preview of the next period", () => {
    // A report sent before TRAK-823: the last report day, this one and the next.
    expect(storySteps('Well done', report())).toEqual(['progress', 'objectives', 'coach', 'next'])
    expect(storySteps(' ', { ...report(), objectives: [], next_period: null })).toEqual(['progress'])
    expect(storySteps('Well done')).toEqual(['level', 'game', 'did', 'coach'])
    const preview = withEntry(report(), four('2026-12-06', 8, 7, 3, 10), { 'po-1': 'met' }, ['Win the first header', 'Hold the line'], 'win the FIRST header')
    expect(preview.next_objectives).toEqual([
      { id: 'po-3', title: 'Win the first header', source: 'player' },
      { id: 'add-0', title: 'Win the first header', source: 'player' }, { id: 'add-1', title: 'Hold the line', source: 'own' },
    ])
  })
})

describe('TRAK-823: the player reads it as a story', () => {
  beforeEach(() => {
    const me = { id: `player-823-${++n}` }
    signInAs(me)
    common([{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }])
    server.use(
      table('player_details', [{ current_club: null, age_group: 'U16' }]),
      table('matches', []), reportCoachName(() => 'Xabi Alonso'), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
      table('game_for_player', []), table('event_absences', []), table('player_reflections', []),
      rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
      rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
      rpc('my_tasks', () => []), rpcRows('season_plan_for_player', []),
    )
  })

  // TRAK-1076: Overview first, then the chapters; Next is named for the chapter it opens.
  it('opens on Overview, then progress, the objectives with both words, the coach, and the next period', async () => {
    renderApp('/player/development/reports/ev-dec')
    const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
    expect(await within(pop).findByRole('list', { name: 'Step 1 of 5' }, { timeout: 8000 })).toBeInTheDocument()
    expect(within(pop).getByRole('heading', { level: 2, name: 'Your game, Pedri.' })).toBeInTheDocument()
    fireEvent.click(within(pop).getByRole('button', { name: 'Start my story' }))
    // TRAK-1078: Progress leads with the area showing; the report period is Overview's.
    expect(await within(pop).findByRole('heading', { level: 2, name: 'Technical' })).toBeInTheDocument()
    // TRAK-843: the coach's report's tiles and chart, without the overall (the story's first step).
    const bands = within(pop).getByRole('tablist', { name: 'Rating bands' })
    expect(within(bands).getAllByRole('tab').map(tab => tab.textContent)).toEqual([
      'TechnicalUp from SteadyGood', 'TacticalUp from SteadyGood', 'PhysicalDown from SteadyDeveloping', 'AttitudeUp from SteadyExceptional',
    ])
    expect(within(pop).getByRole('img', { name: /season so far/ })).toHaveAccessibleName('Technical, season so far: 25 Oct Steady, 6 Dec Good')
    expect(within(pop).queryByText('Then and now')).toBeNull()

    fireEvent.click(within(pop).getByRole('button', { name: 'Training' }))
    const objectives = (await within(pop).findByRole('heading', { level: 3, name: 'Your objectives' })).closest('section')!
    expect(within(objectives).getByRole('img', { name: /^Coach Xabi Alonso: Scan before you receive: On track/ })).toBeInTheDocument()
    expect(within(objectives).getByRole('img', { name: /^You: Scan before you receive: Some progress/ })).toBeInTheDocument()
    // No word of his yet: the coach's path alone, and it was his own choice. TRAK-1080: it opens on a tap.
    fireEvent.click(within(objectives).getByRole('button', { name: /Play forward on the half-turn/ }))
    expect(within(objectives).getByRole('img', { name: /^Coach Xabi Alonso: Play forward on the half-turn: Not yet/ })).toBeInTheDocument()
    expect(within(objectives).getAllByText('Your choice')).toHaveLength(1)

    fireEvent.click(within(pop).getByRole('button', { name: 'Coach’s note' }))
    expect(await within(pop).findByText('Brave on the ball all month.')).toBeInTheDocument()

    fireEvent.click(within(pop).getByRole('button', { name: 'Up next' }))
    // TRAK-1081: Up next is one page: its dates, then the objectives under their own heading, the new one marked.
    const next = (await within(pop).findByRole('heading', { level: 2, name: 'Up next' })).closest('section')!
    expect(within(next).getByText('Next period: 7 Dec to 17 Jan')).toBeInTheDocument()
    const list = within(next).getByRole('list', { name: 'Next period’s objectives' })
    expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Scan before you receive', 'Win the first headerNewYour choice'])
    expect(within(pop).getByRole('button', { name: 'Full report' })).toBeInTheDocument()
  }, 20_000)

  // Live check 15 Dec: with the idp switch still loading, a U12 report opened on the old "Your level —" card.
  it('waits for the idp switch: never the old story first', async () => {
    let release = () => {}
    const answered = new Promise<void>(resolve => { release = resolve })
    server.use(http.post(`${SUPABASE_URL}/rest/v1/rpc/family_feature_on`, async ({ request }) => {
      const { p_feature } = (await request.json()) as { p_feature: string }
      if (p_feature === 'idp') await answered
      return HttpResponse.json(FEATURES.includes(p_feature))
    }))
    renderApp('/player/development/reports/ev-dec')
    const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(within(pop).queryByRole('heading', { name: 'Your level' })).toBeNull()
    release()
    // TRAK-1076: then the story, on Overview.
    expect(await within(pop).findByRole('heading', { level: 2, name: 'Your game, Pedri.' }, { timeout: 8000 })).toBeInTheDocument()
    expect(within(pop).getByRole('list', { name: 'Step 1 of 5' })).toBeInTheDocument()
  }, 20_000)
})

describe('TRAK-827: the story shows the homework', () => {
  beforeEach(() => {
    const me = { id: `player-827-${++n}` }
    signInAs(me)
    common([{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }])
    const given = { ...ROW, report: { ...report(), homework: [{ id: 'hw-1', area: 'physical', drill: 'hop-and-stick', per_week: 2, ends_on: '2027-01-17' }] } }
    server.use(
      table('report_for_player', [given]),
      table('player_details', [{ current_club: null, age_group: 'U16' }]),
      table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
      table('game_for_player', []), table('event_absences', []), table('player_reflections', []),
      rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
      rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
      rpc('my_tasks', () => []), rpcRows('season_plan_for_player', []),
    )
  })

  // TRAK-1076: in Up next, after the coach's note, with the next period's objectives.
  it("after the coach's message: the band, the drill, and how often until the next report day", async () => {
    renderApp('/player/development/reports/ev-dec')
    const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
    expect(await within(pop).findByRole('list', { name: 'Step 1 of 5' }, { timeout: 8000 })).toBeInTheDocument()
    for (let i = 0; i < 3; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(await within(pop).findByText('Brave on the ball all month.')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    // TRAK-1081: under Home practice on the Up next page, then the objectives.
    expect(await within(pop).findByRole('heading', { level: 3, name: 'Home practice' })).toBeInTheDocument()
    expect(within(pop).getByRole('list', { name: 'Homework' })).toHaveTextContent('PhysicalHop and stick2× a week until Sun 17 Jan')
    expect(within(pop).getByRole('heading', { level: 3, name: 'Next period’s objectives' })).toBeInTheDocument()
  }, 20_000)
})

describe('TRAK-823: a parent reads the same report', () => {
  beforeEach(() => {
    const me = { id: `parent-823-${++n}` }
    signInAs(me)
    common({ id: 'p', user_id: me.id, role: 'parent', full_name: 'Fernando González', nationality: null })
    server.use(
      // His own profile, the coach's name, and otherwise his child's.
      http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => HttpResponse.json(request.url.includes(me.id)
        ? { id: 'p', user_id: me.id, role: 'parent', full_name: 'Fernando González', nationality: null }
        : request.url.includes('coach-823') ? [{ user_id: 'coach-823', full_name: 'Xabi Alonso' }]
          : [{ user_id: 'child-823', full_name: 'Pedri González' }])),
      table('player_parent_links', [{ player_user_id: 'child-823' }]), table('parental_consents', []),
      rpcRows('get_children_awaiting_consent', []), rpcRows('get_roster_children_awaiting_consent', []),
      rpcRows('get_my_child_logins', []), rpcRows('get_my_approved_children_awaiting_signup', []),
      rpc('guardian_consent_applies', () => true),
    )
  })

  it("the rating bands over the season so far in place of Then and now, Pedri's word beside the coach's, and the next period", async () => {
    renderApp('/parent/report/ev-dec')
    // TRAK-843: a tile per rating band, and the season so far from the first report day he was rated; the overall is the
    // report's first tile (TRAK-883).
    const ratings = await screen.findByRole('region', { name: 'Ratings' }, { timeout: 8000 })
    expect(within(ratings).getAllByRole('tab')).toHaveLength(4)
    expect(within(ratings).getByRole('img', { name: /, season so far: 25 Oct \w+, 6 Dec \w+$/ })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Overall' })).toHaveTextContent(/^OverallGoodUp from Steady$/)
    expect(screen.queryByRole('region', { name: 'Then and now' })).toBeNull()
    const objectives = screen.getByRole('region', { name: 'Training' })
    expect(within(objectives).getByRole('img', { name: /^Pedri: Scan before you receive: Some progress/ })).toBeInTheDocument()
    expect(within(objectives).getByText('Pedri’s choice')).toBeInTheDocument()
    // TRAK-852 (Imad, 16 Dec; fault F4): a quiet chip, where it was blue. TRAK-967: a Mist fact pill.
    expect(within(objectives).getByText('Pedri’s choice').closest('[data-status]')).toHaveAttribute('data-status', 'fact')
    const next = screen.getByRole('region', { name: 'Up next' })
    expect(within(next).getByText('7 Dec to 17 Jan')).toBeInTheDocument()
    expect(within(next).getByText('Win the first header')).toBeInTheDocument()
  }, 20_000)
})
