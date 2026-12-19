/**
 * TRAK-640 (Club drills 4/7, parent TRAK-636): a club drill's own page, in a Library drill's layout. The staff's
 * picture (Picture 1 / Picture 2 when there are two), their facts (time, players, pitches, area) and their own name for
 * it, Why / How / Watch for, and Used in: the coach's trainings that used it. No Players today, Easier or Harder. Add
 * to training adds it as a new part at the end, for its own minutes, and the saved plan keeps the club drill and its
 * time wording. The drills here are invented. Test people are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { gameWhen } from '@/components/coach/games/useGames'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const onTheMinute = (ms: number) => Math.ceil(ms / MINUTE) * MINUTE
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const hm = (ms: number) => new Date(ms).toISOString().slice(11, 16)
const ORG = 'org-640'

let n = 0
let COACH = { id: 'coach-640' }
function training(id: string, start: number, title: string) {
  return {
    id, coach_user_id: COACH.id, squad: 'U23', title, event_type: 'training', published: true, status: 'scheduled',
    starts_at: new Date(start).toISOString(), ends_at: new Date(start + 90 * MINUTE).toISOString(),
    event_date: ymd(start), start_time: `${hm(start)}:00`, venue: 'Synthetic pitch', family_note: null,
  }
}
const PRESS = {
  id: 'club-1', organization_id: ORG, name: 'Press the receiver', their_name: 'Pressão ao recetor', kind: 'skill', club_group: 'defending',
  time_label: '4×2′', minutes: 8, players: '20 players', pitches: '3', area: '', why: 'Press fast, then stay on your feet.',
  how: ['The coach starts each go.', 'Each pair attacks twice and defends twice.'], watch: ['Stay on your feet.', 'Feet set before the duel.'],
  pictures: [`${ORG}/club-1/1.jpg`, `${ORG}/club-1/2.jpg`], position: 1, created_at: '2026-11-29T00:00:00Z', updated_at: '2026-11-29T00:00:00Z',
}

/** Trainings, plans and saves as the database keeps them. */
function database(events: Record<string, unknown>[], start: Record<string, Record<string, unknown>[]> = {}) {
  const plans = new Map(Object.entries(start))
  const saves: Record<string, unknown>[] = []
  const eq = (url: URL, key: string) => url.searchParams.get(key)?.match(/^eq\.(.*)$/)?.[1]
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
      const id = eq(new URL(request.url), 'id')
      return HttpResponse.json(id ? events.filter(e => e.id === id) : events)
    }),
    http.get(`${SUPABASE_URL}/rest/v1/training_plans`, ({ request }) => {
      const id = eq(new URL(request.url), 'event_id')
      const rows = [...plans.keys()].map(event_id => ({ event_id, updated_at: '2026-11-01T10:00:00Z', note: '' }))
      return HttpResponse.json(id ? rows.filter(r => r.event_id === id) : rows)
    }),
    http.get(`${SUPABASE_URL}/rest/v1/training_plan_practices`, ({ request }) => {
      const id = eq(new URL(request.url), 'event_id')
      if (id) return HttpResponse.json(plans.get(id) ?? [])
      return HttpResponse.json([...plans].flatMap(([event_id, rows]) => rows.map(row => ({ event_id, ...row }))))
    }),
    http.get(`${SUPABASE_URL}/rest/v1/training_plan_drafts`, () => HttpResponse.json([])),
    rpc('save_training_plan', args => {
      saves.push(args)
      plans.set(String(args.p_event_id), (args.p_practices as Record<string, unknown>[]).map((p, i) => ({ ...p, position: i + 1 })))
      return null
    }),
  )
  return { saves }
}
const practice = (position: number, name: string, over: Record<string, unknown> = {}) => ({
  position, name, minutes: 15, how: '', tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '',
  source: 'own', drill_id: null, library_session: null, part: name, part_type: 'own', trak_drill: null, players_kind: null,
  group_size: null, trak_level: null, club_drill: null, time_label: null, ...over,
})

beforeEach(() => {
  COACH = { id: `coach-640-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Eusébio', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U23', organization_id: ORG }]),
    table('organizations', [{ id: ORG, name: 'Lisbon Athletic', logo_url: null }]),
    table('squad_players', Array.from({ length: 20 }, (_, i) => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `P ${i}`, age_group: 'U23', status: 'active' }))),
    table('squad_player_profiles', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('training_notes', []), table('coach_drills', []), table('coach_drill_bookmarks', []),
    table('club_drills', [PRESS]),
    rpc('feature_on', () => true),
    http.post(`${SUPABASE_URL}/storage/v1/object/sign/club-drills`, async ({ request }) => {
      const { paths } = await request.json() as { paths: string[] }
      return HttpResponse.json(paths.map(path => ({ path, signedURL: `/object/sign/club-drills/${path}?token=t`, error: null })))
    }),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

const rows = () => within(screen.getByRole('list', { name: 'The plan' })).getAllByRole('listitem').slice(1)
  .map(item => item.textContent?.replace(/\s+/g, ' ').trim() ?? '')

describe('TRAK-640: a club drill\'s page', { timeout: 30_000 }, () => {
  it('the staff\'s picture, facts and words, and the trainings that used it; nothing that refits it', async () => {
    const user = userEvent.setup()
    const used = onTheMinute(Date.now() - 5 * DAY)
    database([training('ev-1', used, 'Small habits')], { 'ev-1': [practice(1, 'Press the receiver', { source: 'club', club_drill: 'club-1', time_label: '4×2′' })] })
    renderApp('/coach/training/drills/club/club-1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Press the receiver' })).toBeInTheDocument()
    for (const chip of ['Skill', 'Defending', 'Club drill']) expect(screen.getByText(chip, { selector: 'span' })).toBeInTheDocument()

    const picture = await screen.findByRole('img', { name: 'Press the receiver: your staff’s picture' })
    await waitFor(() => expect(picture).toHaveAttribute('src', expect.stringContaining('/club-1/1.jpg')))
    await user.click(screen.getByRole('button', { name: 'Picture 2' }))
    await waitFor(() => expect(screen.getByRole('img', { name: /your staff’s picture/ })).toHaveAttribute('src', expect.stringContaining('/club-1/2.jpg')))

    const facts = Object.fromEntries([...document.querySelectorAll('dl > div')].map(d => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.textContent]))
    expect(facts).toEqual({ Time: '4×2′', Players: '20 players', Pitches: '3', Area: '—' })
    expect(screen.getByText('From your staff’s plans. Their name for it: “Pressão ao recetor”.')).toBeInTheDocument()
    expect(screen.getByText('Press fast, then stay on your feet.')).toBeInTheDocument()
    expect(screen.getByText('Each pair attacks twice and defends twice.')).toBeInTheDocument()
    expect(screen.getByText('Feet set before the duel.')).toBeInTheDocument()

    const usedIn = screen.getByRole('region', { name: 'Used in' })
    const link = await within(usedIn).findByRole('link', { name: gameWhen(training('ev-1', used, '')).day })
    expect(link).toHaveAttribute('href', '/coach/training/ev-1/view')
    expect(usedIn).toHaveTextContent('Small habits')

    expect(screen.queryByRole('group', { name: 'Players today' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Easier|Harder|Another drill/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save drill' })).toBeInTheDocument()
  })

  it('not used yet says so; a drill the coach can\'t read goes back to Club drills', async () => {
    database([])
    renderApp('/coach/training/drills/club/club-1')
    expect(await screen.findByText('Not in any training yet.')).toBeInTheDocument()
    cleanup()
    renderApp('/coach/training/drills/club/not-ours')
    await waitFor(() => expect(window.location.pathname).toBe('/coach/training/drills/club'))
  })

  it('Add to training: a new part at the end, for its own minutes; the plan saves the club drill and the staff\'s time', async () => {
    const user = userEvent.setup()
    const soon = onTheMinute(Date.now() + DAY)
    // TRAK-641: a new plan would start with the club drill in its Rondo part already, so this training has a plan.
    const { saves } = database([training('soon', soon, 'Pressing')], { soon: [practice(1, 'Warm-up'), practice(2, 'Small-sided game')] })
    renderApp('/coach/training/drills/club/club-1')
    const add = await screen.findByRole('button', { name: 'Add to training' })
    await waitFor(() => expect(add).toBeEnabled())
    await user.click(add)
    expect(screen.getByRole('heading', { name: 'Add Press the receiver to which training?' })).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'Trainings coming up' })
    await user.click(within(list).getByRole('button', { name: `Add to Pressing, ${gameWhen(training('soon', soon, '')).day}` }))

    expect(await screen.findByText('Press the receiver is added at the end. Check the plan, then save it.')).toBeInTheDocument()
    const parts = rows()
    expect(parts.at(-1)).toContain('Press the receiver')
    expect(parts.at(-1)).toContain('8 min')
    await user.click(screen.getByRole('button', { name: 'Save the plan' }))
    await waitFor(() => expect(saves).toHaveLength(1))
    expect((saves[0].p_practices as Record<string, unknown>[]).at(-1)).toMatchObject({
      name: 'Press the receiver', part_type: 'rondo', minutes: 8, source: 'club', club_drill: 'club-1', time_label: '4×2′',
      numbers: '20 players', how: 'The coach starts each go.\nEach pair attacks twice and defends twice.',
      tell: 'Stay on your feet.\nFeet set before the duel.', trak_drill: null,
    })
  })

  it('once a training coming up holds it, the button says so', async () => {
    const soon = onTheMinute(Date.now() + DAY)
    database([training('soon', soon, 'Pressing')], { soon: [practice(1, 'Press the receiver', { source: 'club', club_drill: 'club-1', time_label: '4×2′' })] })
    renderApp('/coach/training/drills/club/club-1')
    expect(await screen.findByRole('link', { name: `Added to ${gameWhen(training('soon', soon, '')).day}` })).toBeInTheDocument()
  })
})
