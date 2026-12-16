/**
 * TRAK-283 (Games 1/8): Games home lists the coach's own matches of the squad in view, upcoming soonest first, and
 * each opens its game page. The countdown counts to the event's instant whatever the phone's zone. With no match,
 * Add a match opens Schedule's New event with Match picked. With the switch off, Games is parked like any other
 * screen. Test people are named after footballers.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { pickSquad } from '../../../../tests/support/squad-switcher'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, tableError, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { gameWhen } from '@/components/coach/games/useGames'

// The phone is in New York and the academy in Athens, so a time that followed the phone's zone would show.
const phoneTZ = process.env.TZ
beforeAll(() => { process.env.TZ = 'America/New_York' })
afterAll(() => { process.env.TZ = phoneTZ })

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const onTheMinute = (ms: number) => Math.ceil(ms / MINUTE) * MINUTE
const athens = (ms: number) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Athens', year: 'numeric',
  month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(p => [p.type, p.value]))

let n = 0
let COACH = { id: 'coach-283' }
/** An Athens academy's match: the wall clock the coach typed and the instant the database stamps from it. */
function match(id: string, squad: string | null, kickOff: number, over: Record<string, unknown> = {}) {
  const at = athens(kickOff)
  return {
    id, coach_user_id: COACH.id, squad, title: 'Match', event_type: 'match', published: true, status: 'scheduled',
    starts_at: new Date(kickOff).toISOString(), ends_at: new Date(kickOff + 90 * MINUTE).toISOString(),
    event_date: `${at.year}-${at.month}-${at.day}`, start_time: `${at.hour}:${at.minute}:00`,
    opponent: `Opponent ${id}`, home_away: 'home', venue: 'Rehearsal Park', ...over,
  }
}
/** The events read answers with these rows and keeps what each request asked for. */
function eventsRead(rows: Record<string, unknown>[]) {
  const asked: URL[] = []
  server.use(http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, ({ request }) => {
    asked.push(new URL(request.url))
    return HttpResponse.json(rows)
  }))
  return asked
}

beforeEach(() => {
  COACH = { id: `coach-283-${++n}` }
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Fernando Santos', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Giorgos Karagounis', age_group: 'U14', status: 'active' },
      { id: 'sp-2', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active' },
    ]),
    table('coach_sessions', []),
    table('session_attendance', []),
    table('event_absences', []),
    table('game_plans', []),
    rpc('feature_on', () => true),
    // TRAK-288: no evaluation yet.
    table('game_evaluations', []),
    table('game_evaluation_players', []),
    table('game_evaluation_notes', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
  )
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

const cards = () => within(screen.getByRole('region', { name: 'Upcoming matches' })).getAllByRole('link')
  .map(card => card.getAttribute('href'))

describe('TRAK-283: Games home', { timeout: 20_000 }, () => {
  it("lists the squad in view's matches to come, soonest first, each opening its game page; the played ones are behind Past matches (TRAK-592)", async () => {
    const user = userEvent.setup()
    const now = Date.now()
    const asked = eventsRead([
      match('past-old', 'U16', onTheMinute(now - 20 * DAY)),
      match('later', 'U14', onTheMinute(now + 10 * DAY)),
      match('past-new', null, onTheMinute(now - 3 * DAY)),
      match('soon', 'U16', onTheMinute(now + 3 * DAY), { opponent: 'Parkview Athletic' }),
    ])
    renderApp('/coach/matches')
    await screen.findByRole('region', { name: 'Upcoming matches' })
    // TRAK-446: no helper line under Drafts.
    expect(screen.queryByText(/Only you see a draft/)).toBeNull()
    // All squads (TRAK-266): every match to come, soonest first. TRAK-592: the two played are counted on Past matches.
    expect(cards()).toEqual(['/coach/matches/soon', '/coach/matches/later'])
    expect(screen.getByRole('button', { name: /^Past matches/ })).toHaveTextContent('2')
    const next = screen.getByRole('region', { name: 'Next match' })
    expect(within(next).getByText('vs Parkview Athletic')).toBeInTheDocument()
    expect(within(next).getByText('Plan not written')).toBeInTheDocument()
    // TRAK-333 (Imad, 2 Nov): the action is a split button with the match's other pages behind it, and no loop stepper.
    expect(within(next).getAllByRole('button', { name: 'Write plan' })).toHaveLength(1)
    await user.click(within(next).getByRole('button', { name: 'Write plan more actions' }))
    expect((await screen.findAllByRole('menuitem')).map(item => item.textContent)).toEqual(['Logistics'])
    await user.keyboard('{Escape}')
    expect(within(next).queryByLabelText('Where this match is')).toBeNull()

    // Only the coach's own matches, never a cancelled one, are asked for.
    const read = asked.find(url => url.searchParams.get('event_type') === 'eq.match')!
    expect(read.searchParams.get('coach_user_id')).toBe(`eq.${COACH.id}`)
    expect(read.searchParams.get('status')).toBe('neq.cancelled')

    // U14: its own match and the whole roster's; the next game follows.
    await pickSquad('U14')
    await waitFor(() => expect(cards()).toEqual(['/coach/matches/later']))
    expect(within(screen.getByRole('region', { name: 'Next match' })).getByText('vs Opponent later')).toBeInTheDocument()

    await user.click(within(screen.getByRole('region', { name: 'Upcoming matches' })).getByRole('link', { name: /vs Opponent later/ }))
    await waitFor(() => expect(window.location.pathname).toBe('/coach/matches/later'))
  })

  it("counts down to the event's instant whatever the phone's zone, and shows the academy's own time", async () => {
    // jsdom never scrolls anything into view; this countdown is on screen.
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) { this.callback([{ target, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], this as unknown as IntersectionObserver) }
      unobserve() {}
      disconnect() {}
      takeRecords() { return [] }
    })
    const kickOff = onTheMinute(Date.now() + 3 * DAY + 2 * HOUR + 5 * MINUTE)
    eventsRead([match('soon', 'U16', kickOff, { opponent: 'Parkview Athletic', published: false })])
    renderApp('/coach/matches')
    const next = await screen.findByRole('region', { name: 'Next match' })
    expect(within(next).getByText('Logistics not shared')).toBeInTheDocument()
    expect(within(next).getByRole('button', { name: 'Share logistics' })).toBeInTheDocument()
    await waitFor(() => expect(within(next).getByRole('timer', { name: 'Kick-off in' })).toHaveTextContent(/3 days, 2 hours, [45] minutes/))
    const at = athens(kickOff)
    expect(within(next).getByText(new RegExp(`${at.hour}:${at.minute} Athens time$`))).toBeInTheDocument()

    await userEvent.click(within(next).getByRole('button', { name: 'Share logistics' }))
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/coach/matches/soon?tab=logistics'))
  })

  // TRAK-689: the frame's "+" opens, on New event, with Match selected; the coach stays on Matches.
  it('with no match, Add a match opens New event with Match selected', async () => {
    eventsRead([])
    renderApp('/coach/matches')
    await userEvent.click(await screen.findByRole('button', { name: 'Add a match' }))
    const sheet = await screen.findByRole('dialog', { name: 'New event' }, { timeout: 5000 })
    expect(window.location.pathname).toBe('/coach/matches')
    expect(within(sheet).getByLabelText('Opponent')).toBeInTheDocument()
  })

  it('a failed read says so with Retry, never "No matches yet"', async () => {
    server.use(tableError('coach_calendar_events', 500, { message: 'unavailable' }))
    renderApp('/coach/matches')
    const failure = await screen.findByRole('alert', {}, { timeout: 5000 })
    expect(within(failure).getByRole('button', { name: /Retry/ })).toBeInTheDocument()
    expect(screen.queryByText('No matches yet')).toBeNull()
  })

  it('with the switch off, Games is parked like any other screen', async () => {
    server.use(rpc('feature_on', ({ p_feature }) => p_feature === 'events'))
    eventsRead([])
    renderApp('/coach/matches')
    expect(await screen.findByRole('note', { name: 'This screen is coming soon' })).toBeInTheDocument()
  })

describe('TRAK-592: Past matches', { timeout: 20_000 }, () => {
  it('a button at the bottom opens every played match, newest first: its result once published, else where it stands; search finds one', async () => {
    const user = userEvent.setup()
    const now = Date.now()
    eventsRead([
      match('soon', 'U16', onTheMinute(now + 3 * DAY)),
      match('won', 'U16', onTheMinute(now - 14 * DAY), { opponent: 'Mirdif Rangers', competition: 'league' }),
      match('lost', 'U16', onTheMinute(now - 7 * DAY), { opponent: 'Dubai City FC', competition: 'tournament' }),
      match('owed', 'U16', onTheMinute(now - 2 * DAY)),
    ])
    server.use(table('game_evaluations', [
      { event_id: 'won', saved_at: '2026-10-01T18:00:00Z', published_at: '2026-10-01T19:00:00Z', our_score: 3, their_score: 1 },
      { event_id: 'lost', saved_at: '2026-10-08T18:00:00Z', published_at: '2026-10-08T19:00:00Z', our_score: 0, their_score: 2 },
      { event_id: 'owed', saved_at: '2026-10-28T18:00:00Z', published_at: null, our_score: 1, their_score: 1 },
    ]))
    renderApp('/coach/matches')
    await screen.findByRole('region', { name: 'Upcoming matches' })
    // Only the match to come is on Matches; Previous matches is gone from it.
    expect(cards()).toEqual(['/coach/matches/soon'])
    expect(screen.queryByRole('region', { name: 'Previous matches' })).toBeNull()
    const button = screen.getByRole('button', { name: /^Past matches/ })
    expect(button).toHaveTextContent('3')
    await user.click(button)
    await waitFor(() => expect(window.location.pathname).toBe('/coach/matches/past'))

    const list = await screen.findByRole('list', { name: 'Past matches' })
    const links = within(list).getAllByRole('link')
    expect(links.map(link => link.getAttribute('href'))).toEqual(['/coach/matches/owed', '/coach/matches/lost?tab=evaluation', '/coach/matches/won?tab=evaluation'])
    // The evaluation still owed says so (Home's Needs you asks for it).
    expect(links[0]).toHaveTextContent('Evaluation draft')
    expect(links[1]).toHaveTextContent('vs Dubai City FC')
    expect(links[1]).toHaveTextContent('Tournament')
    expect(links[1]).toHaveTextContent('Lost 0–2')
    expect(links[2]).toHaveTextContent('League')
    expect(links[2]).toHaveTextContent('Won 3–1')

    await user.type(screen.getByRole('searchbox', { name: 'Search past matches' }), 'mirdif')
    await waitFor(() => expect(within(list).getAllByRole('link')).toHaveLength(1))
    await user.click(within(list).getByRole('link', { name: /Mirdif Rangers/ }))
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/coach/matches/won?tab=evaluation'))
  })

  it('with none yet, says so', async () => {
    eventsRead([match('soon', 'U16', onTheMinute(Date.now() + 3 * DAY))])
    renderApp('/coach/matches/past')
    expect(await screen.findByText('No past matches yet')).toBeInTheDocument()
  })
})

describe('TRAK-593: Upcoming matches show 4, then Show all', { timeout: 20_000 }, () => {
  it('six to come: four, then Show all 6 shows them all, and Show fewer folds them back', async () => {
    const user = userEvent.setup()
    const now = Date.now()
    eventsRead([1, 2, 3, 4, 5, 6].map(n => match(`m${n}`, 'U16', onTheMinute(now + n * DAY))))
    renderApp('/coach/matches')
    await screen.findByRole('region', { name: 'Upcoming matches' })
    expect(cards()).toHaveLength(4)
    await user.click(screen.getByRole('button', { name: 'Show all 6' }))
    expect(cards()).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(cards()).toHaveLength(4)
  })

  it('four or fewer: no button', async () => {
    const now = Date.now()
    eventsRead([1, 2, 3].map(n => match(`m${n}`, 'U16', onTheMinute(now + n * DAY))))
    renderApp('/coach/matches')
    await screen.findByRole('region', { name: 'Upcoming matches' })
    expect(cards()).toHaveLength(3)
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull()
  })
})

// TRAK-863 (Pen): a match to come shows its day, small, over its kick-off in kit lettering (a shirt number's lettering),
// in a column of its own; the line under its name no longer repeats them. A played match keeps its one line.
describe('TRAK-863: kick-off times in kit lettering', { timeout: 20_000 }, () => {
  it('a match to come: its day over its kick-off in kit lettering, said once; no time yet is a dash; a played match keeps one line', async () => {
    const user = userEvent.setup()
    const now = Date.now()
    const soonRow = match('soon', 'U16', onTheMinute(now + 3 * DAY))
    // The list shows the phone's own day and time, as it did on the line under the name.
    const { day, time } = gameWhen(soonRow)
    eventsRead([
      soonRow,
      match('unset', 'U16', onTheMinute(now + 5 * DAY), { start_time: null }),
      match('played', 'U16', onTheMinute(now - 3 * DAY)),
    ])
    renderApp('/coach/matches')
    const list = await screen.findByRole('region', { name: 'Upcoming matches' })
    const [soon, unset] = within(list).getAllByRole('link')
    expect(within(soon).getByText(time!).className).toMatch(/\bfont-kit\b/)
    expect(within(soon).getAllByText(new RegExp(time!))).toHaveLength(1)
    expect(within(soon).getAllByText(new RegExp(day))).toHaveLength(1)
    expect(within(unset).getByText('–').className).toMatch(/\bfont-kit\b/)

    await user.click(screen.getByRole('button', { name: /^Past matches/ }))
    const past = await screen.findByRole('list', { name: 'Past matches' })
    expect(within(past).getByRole('link').querySelector('.font-kit')).toBeNull()
  })
})

describe("TRAK-576: one column in the season plan's look", { timeout: 20_000 }, () => {
  it('shows the next match first (no month strip, no Open drafts) and no top scorers or assists', async () => {
    const now = Date.now()
    const soon = onTheMinute(now + 3 * DAY)
    eventsRead([
      match('soon', 'U16', soon, { opponent: 'Parkview Athletic' }),
      match('won', 'U16', onTheMinute(now - 7 * DAY), { competition: 'league' }),
    ])
    server.use(table('game_evaluations', [
      { event_id: 'won', saved_at: '2026-10-01T18:00:00Z', published_at: '2026-10-01T19:00:00Z', our_score: 2, their_score: 0,
        goals: [{ scorer: 'sp-2', assist: 'sp-1' }] },
    ]))
    renderApp('/coach/matches')
    const next = await screen.findByRole('region', { name: 'Next match' })
    // TRAK-590 (Kostas, 26 Nov): no month strip; Home and Events show the month.
    expect(screen.queryByRole('region', { name: 'Match calendar' })).toBeNull()
    expect(screen.queryByText('Draft open')).toBeNull()
    // TRAK-588: no Open drafts box.
    expect(screen.queryByRole('heading', { name: 'Open drafts' })).toBeNull()
    expect(screen.queryByText('No drafts open.')).toBeNull()
    // One column: the next match, the matches to come, then the Past matches button (TRAK-592).
    const order = [next, screen.getByRole('region', { name: 'Upcoming matches' }), screen.getByRole('button', { name: /^Past matches/ })]
    order.slice(1).forEach((region, i) => expect(order[i].compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy())
    // TRAK-321's table is gone from this page.
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText(/Top scorers/)).toBeNull()
  })
})
})
