/**
 * TRAK-1085 (Player reports 12/12, index TRAK-1073): the round trip between the story and the Full report. The Full
 * report opened from the story (its last chapter, or this report's card) comes Back to that chapter, by its own Back or
 * the browser's; opened any other way (the old address), Back goes to Reports. Each of its parts with a chapter in the
 * story explores it there, only where the report has that chapter; a parent's copy has none. Going round never counts
 * another report as opened, and an open names only the report. Footballers' names, synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table, SUPABASE_URL } from '../../../../tests/msw/supabase'
import type { PlayerReport, ReportAssessment } from '@/lib/player-report'

const rated = (day: string, all: number): ReportAssessment => ({ id: `a-${day}`, day,
  work_rate: all, tactical: all, attitude: all, technical: all, physical: all, coachability: all })
const report = (from: string, day: string, before: string | null, matches = true): PlayerReport => ({
  squad_player_id: 'sq-1085', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-09-01', period_from: from,
  report_day: day, last_report_day: before, before_season: null,
  assessments: [...(before ? [rated(before, 5)] : []), rated(day, 8)],
  matches: matches ? [{ event_id: `m-${day}`, day, opponent: 'Palm City', home_away: 'away', our_score: 2, their_score: 1, job: 'Find the pocket', played: true, did_job: 'yes', against_expectation: 'met' }] : [],
  objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' }],
  trainings: { attended: 11, total: 12 },
})
const sent = (id: string, at: string, r: PlayerReport, note = 'You ran the middle this month.') => ({ evaluation_id: id, sent_at: at, note, report: r })
const REPORTS = [
  sent('ev-dec', '2026-12-16T09:00:00Z', report('2026-11-05', '2026-12-16', '2026-11-04')),
  // A shorter report: no matches, no note.
  sent('ev-nov', '2026-11-04T09:00:00Z', report('2026-10-08', '2026-11-04', '2026-10-07', false), ''),
  sent('ev-oct', '2026-10-07T09:00:00Z', report('2026-09-01', '2026-10-07', null)),
]

let kind: 'laptop' | 'phone' = 'laptop'
type Listener = (event: { matches: boolean; media: string }) => void
const listeners = new Map<Listener, string>()
const matchMediaOff = window.matchMedia
const matches = (query: string) => kind === 'laptop' && /min-width: (1024|768)px/.test(query) && !/max-width/.test(query)
function turn(to: typeof kind) { kind = to; act(() => listeners.forEach((query, change) => change({ matches: matches(query), media: query }))) }

let opens: { type: string; metadata: Record<string, unknown> }[] = []
let n = 0
beforeEach(() => {
  kind = 'laptop'
  window.matchMedia = ((query: string) => ({
    get matches() { return matches(query) }, media: query, onchange: null, dispatchEvent: () => true,
    addEventListener: (_: string, l: Listener) => listeners.set(l, query), removeEventListener: (_: string, l: Listener) => listeners.delete(l),
    addListener: (l: Listener) => listeners.set(l, query), removeListener: (l: Listener) => listeners.delete(l),
  })) as unknown as typeof window.matchMedia
  opens = []
  const me = { id: `player-1085-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1085', coach_user_id: 'coach-1085', age_group: 'U16', status: 'active', shirt_number: 8 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1085', squad_player_id: 'sq-1085' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1085', full_name: 'Luis Enrique' }]), table('player_reflections', []),
    table('report_for_player', REPORTS),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_season_summary', () => []),
    // October waits for the self-reflection.
    rpc('my_locked_reports', () => ['ev-oct']),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, async ({ request }) => {
      const event = await request.json() as { event_type: string; metadata: Record<string, unknown> }
      if (['feedback_opened', 'assessment_viewed'].includes(event.event_type)) opens.push({ type: event.event_type, metadata: event.metadata })
      return new HttpResponse(null, { status: 201 })
    }),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); listeners.clear(); window.matchMedia = matchMediaOff })

const LIST = '/player/development/reports'
const here = () => `${window.location.pathname}${window.location.search}`
const at = () => screen.getByTestId('story-body').getAttribute('data-chapter')
const rail = () => screen.findByRole('navigation', { name: 'Chapters' }, { timeout: 8000 })
const full = (month: string) => screen.findByRole('article', { name: `${month} report` }, { timeout: 8000 })
const back = () => screen.findByRole('link', { name: 'Reports' }, { timeout: 8000 })
const explores = () => screen.queryAllByRole('link', { name: /^Explore .* in your story$/ })

describe('TRAK-1085: from the story to the Full report and back', () => {
  it('a laptop: Full report on the last chapter comes Back to it, by its Back link and the browser’s', async () => {
    const user = userEvent.setup()
    renderApp(`${LIST}/ev-dec`)
    await user.click(within(await rail()).getByRole('button', { name: 'Up next' }))
    await user.click(screen.getByRole('button', { name: /Full report/ }))
    await full('December')
    expect(here()).toBe(`${LIST}/ev-dec/full?chapter=next`)
    expect(await back()).toHaveAttribute('href', `${LIST}/ev-dec?chapter=next`)
    // The browser's Back: the story, on the chapter it was left on.
    act(() => window.history.back())
    await rail()
    await waitFor(() => expect(at()).toBe('next'))
    // The page's Back does the same.
    await user.click(screen.getByRole('button', { name: /Full report/ }))
    await full('December')
    await user.click(await back())
    await rail()
    expect(at()).toBe('next')
  }, 30_000)

  it('a phone: the same from the last chapter and from this report’s card', async () => {
    kind = 'phone'
    const user = userEvent.setup()
    renderApp(`${LIST}/ev-dec`)
    await screen.findByTestId('story-body', {}, { timeout: 8000 })
    await waitFor(() => expect(at()).toBe('overview'))
    for (let i = 0; i < 5; i++) await user.keyboard('{ArrowRight}')
    expect(at()).toBe('next')
    await user.click(screen.getByRole('button', { name: /See my card/ }))
    const card = await screen.findByRole('dialog', { name: 'My card' })
    await user.click(within(card).getByRole('button', { name: /Full report/ }))
    await full('December')
    expect(here()).toBe(`${LIST}/ev-dec/full?chapter=next`)
    await user.click(await back())
    await waitFor(() => expect(at()).toBe('next'))
  }, 30_000)

  it('each part explores its chapter in the story, only where the report has one', async () => {
    const user = userEvent.setup()
    renderApp(`${LIST}/ev-dec/full`)
    await full('December')
    // Opened by its address: Back goes to Reports.
    expect(await back()).toHaveAttribute('href', LIST)
    // The links come once the chapters are known (the idp switch has answered).
    await waitFor(() => expect(explores()).toHaveLength(4))
    expect(explores().map(link => link.getAttribute('aria-label')))
      .toEqual(['Explore Progress in your story', 'Explore Matchdays in your story', 'Explore Training in your story', 'Explore Coach’s note in your story'])
    // The word shown is in the name a voice control hears.
    expect(explores()[0]).toHaveTextContent('Explore')
    await user.click(screen.getByRole('link', { name: 'Explore Matchdays in your story' }))
    await rail()
    expect(here()).toBe(`${LIST}/ev-dec?chapter=matchdays`)
    expect(at()).toBe('matchdays')
    cleanup()
    // November has no matches and no note: nothing to explore there.
    renderApp(`${LIST}/ev-nov/full`)
    await full('November')
    await waitFor(() => expect(explores()).toHaveLength(2))
    expect(explores().map(link => link.getAttribute('aria-label'))).toEqual(['Explore Progress in your story', 'Explore Training in your story'])
  }, 30_000)

  it('a chapter the report doesn’t have: the story opens on Overview, the Full report’s Back on Reports', async () => {
    renderApp(`${LIST}/ev-nov?chapter=matchdays`)
    await rail()
    await waitFor(() => expect(screen.getByRole('heading', { name: /Your game, Pedri/ })).toBeInTheDocument())
    expect(at()).toBe('overview')
    cleanup()
    renderApp(`${LIST}/ev-nov/full?chapter=matchdays`)
    await full('November')
    expect(await back()).toHaveAttribute('href', LIST)
    cleanup()
    renderApp(`${LIST}/ev-dec/full?chapter=anything`)
    await full('December')
    expect(await back()).toHaveAttribute('href', LIST)
  }, 30_000)

  it('the old /player/report/<id> opens the same Full report, Back to Reports', async () => {
    renderApp('/player/report/ev-dec')
    await full('December')
    expect(here()).toBe(`${LIST}/ev-dec/full`)
    expect(await back()).toHaveAttribute('href', LIST)
  }, 20_000)

  it('going round counts no other report: chapters, the card, a turned screen and a locked report add no open', async () => {
    const user = userEvent.setup()
    renderApp(`${LIST}/ev-dec`)
    const chapters = await rail()
    await waitFor(() => expect(opens).toHaveLength(1))
    await user.click(within(chapters).getByRole('button', { name: 'Matchdays' }))
    await user.click(within(chapters).getByRole('button', { name: 'Up next' }))
    await user.click(screen.getByRole('button', { name: /See my card/ }))
    await user.keyboard('{Escape}')
    turn('phone')
    turn('laptop')
    expect(opens).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: /Full report/ }))
    await full('December')
    await user.click(screen.getByRole('link', { name: 'Explore Matchdays in your story' }))
    await rail()
    await waitFor(() => expect(opens).toHaveLength(3))
    // A report waiting for the self-reflection is never counted.
    act(() => window.history.pushState({}, '', `${LIST}/ev-oct`))
    act(() => window.dispatchEvent(new PopStateEvent('popstate')))
    expect((await screen.findAllByText('Self-reflection first', {}, { timeout: 8000 })).length).toBeGreaterThan(0)
    expect(opens.map(o => o.metadata.evaluation_id)).toEqual(['ev-dec', 'ev-dec', 'ev-dec'])
    // An open says which report and its assessment, nothing of the note, the names or a selection.
    for (const o of opens) {
      expect(o.type).toBe('feedback_opened')
      expect(Object.keys(o.metadata).sort()).toEqual(['assessment_id', 'evaluation_id'])
    }
  }, 30_000)
})

describe('TRAK-1085: a parent stays on the family’s pages', () => {
  it('the parents’ copy explores nothing and links to no player page', async () => {
    const parent = { id: `parent-1085-${++n}` }
    const child = 'child-1085'
    signInAs(parent)
    const { job: _job, did_job: _did, ...match } = REPORTS[0]!.report.matches[0]!
    server.use(
      http.get(`${SUPABASE_URL}/rest/v1/profiles`, ({ request }) => {
        const asked = new URL(request.url).searchParams.get('user_id') ?? ''
        if (asked.includes(parent.id)) return HttpResponse.json({ id: 'p', user_id: parent.id, role: 'parent', full_name: 'Gabi González', nationality: null })
        return HttpResponse.json([{ user_id: child, full_name: 'Pedri González' }])
      }),
      table('player_parent_links', [{ player_user_id: child }]), table('parental_consents', []),
      rpcRows('get_children_awaiting_consent', []), rpcRows('get_roster_children_awaiting_consent', []),
      rpcRows('get_my_child_logins', []), rpcRows('get_my_approved_children_awaiting_signup', []),
      rpc('guardian_consent_applies', () => true),
      table('report_for_family', [{ ...REPORTS[0]!, report: { ...REPORTS[0]!.report, matches: [match] } }]),
    )
    renderApp('/parent/report/ev-dec')
    const page = await screen.findByRole('heading', { name: 'December report', level: 1 }, { timeout: 8000 })
    expect(screen.getByRole('region', { name: 'Matchdays' })).toBeInTheDocument()
    expect(explores()).toEqual([])
    expect(screen.queryByText('Explore')).toBeNull()
    const main = page.closest('article') ?? document.body
    expect([...main.querySelectorAll('a')].filter(a => a.getAttribute('href')?.startsWith('/player'))).toEqual([])
    await waitFor(() => expect(opens.map(o => [o.type, o.metadata.evaluation_id])).toEqual([['assessment_viewed', 'ev-dec']]))
  }, 20_000)
})
