/**
 * TRAK-641 (Club drills 5/7, parent TRAK-636): Plan session with club drills (Kostas, 28 Nov). In an academy with club
 * drills, a part's three choices are its club drills that fit the part, each tagged "Club drill"; a part with none that
 * fit keeps the Library's. Find another drill opens on a Club drills choice (the part's club drills first, then the
 * club's others), with All (the Library) one tap away. Picking a club drill sets the part to the drill's own minutes,
 * and How long? reads it in the staff's wording, "4×6′ · 24 min". The drills here are invented. Test people are named
 * after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { localParts } from '@/lib/event-time'
import { minuteLabel } from '@/lib/training/parts'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const onTheMinute = (ms: number) => Math.ceil(ms / MINUTE) * MINUTE
const ymd = (ms: number) => localParts(new Date(ms).toISOString()).date
const hm = (ms: number) => localParts(new Date(ms).toISOString()).time
const ORG = 'org-641'

let n = 0
let COACH = { id: 'coach-641' }
function training(id: string, start: number) {
  return {
    id, coach_user_id: COACH.id, squad: 'U23', title: 'Small habits', event_type: 'training', published: true, status: 'scheduled',
    starts_at: new Date(start).toISOString(), ends_at: new Date(start + 90 * MINUTE).toISOString(),
    event_date: ymd(start), start_time: `${hm(start)}:00`, venue: 'Synthetic pitch', family_note: null,
  }
}
const club = (i: number, name: string, kind: string, time_label: string, minutes: number, extra: Record<string, unknown> = {}) => ({
  id: `club-${i}`, organization_id: ORG, name, their_name: '', kind, club_group: 'attacking', time_label, minutes, players: '20 + 2 GK',
  pitches: '1', area: '', why: 'Why.', how: ['How.'], watch: ['Watch.'], pictures: [`${ORG}/club-${i}/1.jpg`], position: i,
  created_at: '2026-11-29T00:00:00Z', updated_at: '2026-11-29T00:00:00Z', ...extra,
})
const CLUB = [
  club(1, 'Attacking patterns', 'technical', '15′', 15),
  club(2, 'Wing crossing', 'technical', '2×10′', 20),
  club(3, 'Combination play', 'technical', '3×5′', 15),
  club(4, 'Back-line shift', 'technical', '4×4′', 16),
  club(5, 'Build-up v creation', 'game', '4×6′', 24),
]

function database(events: Record<string, unknown>[]) {
  const saves: Record<string, unknown>[] = []
  const eq = (url: URL, key: string) => url.searchParams.get(key)?.match(/^eq\.(.*)$/)?.[1]
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
      const id = eq(new URL(request.url), 'id')
      return HttpResponse.json(id ? events.filter(e => e.id === id) : events)
    }),
    table('training_plans', []), table('training_plan_practices', []), table('training_plan_drafts', []),
    http.post(`${SUPABASE_URL}/rest/v1/training_plan_drafts`, () => new HttpResponse(null, { status: 201 })),
    rpc('save_training_plan', args => { saves.push(args); return null }),
  )
  return { saves }
}

beforeEach(() => {
  COACH = { id: `coach-641-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Luís Figo', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U23', organization_id: ORG }]),
    table('organizations', [{ id: ORG, name: 'Lisbon Athletic', logo_url: null }]),
    table('squad_players', Array.from({ length: 20 }, (_, i) => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `P ${i}`, age_group: 'U23', status: 'active' }))),
    table('squad_player_profiles', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('training_notes', []), table('coach_drills', []), table('coach_drill_bookmarks', []),
    table('club_drills', CLUB),
    rpc('feature_on', () => true),
    http.post(`${SUPABASE_URL}/storage/v1/object/sign/club-drills`, async ({ request }) => {
      const { paths } = await request.json() as { paths: string[] }
      return HttpResponse.json(paths.map(path => ({ path, signedURL: `/object/sign/club-drills/${path}?token=t`, error: null })))
    }),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

const part = (name: string) => screen.findByRole('region', { name })
const next = (to: string) => userEvent.click(screen.getByRole('button', { name: new RegExp(`^Next: ${to}`) }))
// TRAK-877: How long? is Arc's Select; it shows the length picked.
const howLong = (region: HTMLElement) => within(region).getByRole('combobox', { name: 'How long?' })

describe('TRAK-641: Plan session suggests the club\'s own drills', { timeout: 30_000 }, () => {
  it('a part\'s three choices are its club drills, tagged; its length is the drill\'s own, in the staff\'s wording', async () => {
    database([training('soon', onTheMinute(Date.now() + DAY))])
    renderApp('/coach/training/soon/plan')
    // Get ready: no club drill fits, so the Library's, as before.
    const warmup = await part('Dry warm-up')
    expect(within(warmup).getByRole('button', { name: /^Moving warm-up/, pressed: true })).toBeInTheDocument()
    await next('Passing & movement')
    const passing = await part('Passing & movement')
    const choices = within(within(passing).getByRole('list', { name: /^Drills for/ })).getAllByRole('button').filter(b => b.hasAttribute('aria-pressed'))
    expect(choices.map(b => b.textContent?.replace('Club drill', '').trim())).toEqual(['Attacking patterns', 'Wing crossing', 'Combination play'])
    for (const c of choices) expect(c).toHaveTextContent('Club drill')
    expect(within(passing).getByRole('button', { name: /^Attacking patterns/, pressed: true })).toBeInTheDocument()
    expect(howLong(passing)).toHaveTextContent('15′ · 15 min')
    // View drill opens the club drill's own page.
    expect(within(passing).getByRole('link', { name: 'View drill: Wing crossing' })).toHaveAttribute('href', '/coach/training/drills/club/club-2')

    await userEvent.click(within(passing).getByRole('button', { name: /^Wing crossing/ }))
    await waitFor(() => expect(howLong(passing)).toHaveTextContent('2×10′ · 20 min'))
  })

  it('Find another drill opens on Club drills: the part\'s first, then the club\'s others; one picked sets its minutes', async () => {
    const user = userEvent.setup()
    const { saves } = database([training('soon', onTheMinute(Date.now() + DAY))])
    renderApp('/coach/training/soon/plan')
    await part('Dry warm-up')
    await next('Passing & movement')
    const passing = await part('Passing & movement')
    await user.click(within(passing).getByRole('button', { name: /^Find another drill/ }))
    const sheet = await screen.findByRole('dialog', { name: 'Find another drill for Passing & movement' })
    expect(within(sheet).getByRole('button', { name: 'Club drills', pressed: true })).toBeInTheDocument()
    expect(within(sheet).getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Club drills for Passing & movement', 'Other club drills'])
    const others = within(sheet).getByRole('list', { name: 'Other club drills' })
    expect(within(others).getByText('20 + 2 GK · 4×6′')).toBeInTheDocument()
    expect(within(sheet).getByRole('button', { name: 'Select Wing crossing' })).toBeInTheDocument()
    expect(within(sheet).getByText('Selected')).toBeInTheDocument()
    await user.click(within(others).getByRole('button', { name: 'Select Build-up v creation' }))
    await waitFor(() => expect(within(passing).getByRole('button', { name: /^Build-up v creation/, pressed: true })).toBeInTheDocument())
    expect(howLong(passing)).toHaveTextContent('4×6′ · 24 min')

    // All is the Trak Library, as before.
    await user.click(within(passing).getByRole('button', { name: /^Find another drill/ }))
    const again = await screen.findByRole('dialog', { name: 'Find another drill for Passing & movement' })
    await user.click(within(again).getByRole('button', { name: 'All' }))
    expect(await within(again).findByRole('button', { name: 'Select Pass and follow' })).toBeInTheDocument()
    expect(saves).toHaveLength(0)
  })
})

describe('TRAK-641: How long? in the staff\'s wording', () => {
  const drill = { source: 'club', time_label: '4×6′', minutes: 24 } as never
  it('the club drill\'s own length reads as the staff write it; every other choice as minutes', () => {
    expect(minuteLabel(24, { minutes: 24, drill })).toBe('4×6′ · 24 min')
    expect(minuteLabel(25, { minutes: 24, drill })).toBe('25 min')
    expect(minuteLabel(15, { minutes: 15, drill: null })).toBe('15 min')
    // A plan read back keeps no drill minutes: the part's length is the drill's.
    expect(minuteLabel(8, { minutes: 8, drill: { source: 'club', time_label: '4×2′', minutes: 0 } as never })).toBe('4×2′ · 8 min')
  })
})
