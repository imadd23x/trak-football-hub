/**
 * TRAK-1020 (Play It Right, new look 10/15, index TRAK-1011): Home has this week's next topic. Its count and its topic are
 * Play It Right's own; it sits under the match, or under From Coach while homework waits there; nothing of it is asked for
 * before the rest of Home shows; and Home keeps one main button. Footballers.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { addDays, format } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { loadCurriculum, type Topic } from '@/lib/library/curriculum'
import { weekTopics } from '@/lib/play-it-right-player'

const PLAY_IT_RIGHT = '/player/development/play-it-right'
const born = `${new Date().getUTCFullYear() - 14}-01-01`
const day = (days: number) => format(addDays(new Date(), days), 'yyyy-MM-dd')
/** What finishes a topic: every round but the practice. */
const rounds = (topic: Topic) => topic.rounds.filter(r => r.type !== 'do').map(r => r.id)
const task = (source_type: string) => ({ task_id: 't-1020', title: 'Technical', source_type, source_id: null, answer_kind: 'done', coach_name: 'Xabi Alonso',
  sent_at: new Date(Date.now() - 3600_000).toISOString(), due_at: `${day(4)}T12:00:00Z`, time_zone: 'UTC', answered: false, outdated: false, updated: false })

let n = 0
interface Who { position?: string; done?: number; tasks?: unknown[]; fails?: boolean; events?: Promise<void> }
async function home({ position = 'Midfielder', done = 0, tasks = [], fails = false, events }: Who = {}) {
  const started = new Date().toISOString()
  const me = { id: `player-1020-${++n}`, created_at: started }
  signInAs(me)
  const week = weekTopics(await loadCurriculum(), new Date(started), { born, position }, new Map())
  const asked: string[] = [], read = { fails }
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Aitana Bonmatí' }]),
    http.get(`${SUPABASE_URL}/rest/v1/player_details`, () => read.fails ? HttpResponse.json({ message: 'no' }, { status: 400 })
      : HttpResponse.json([{ current_club: null, age_group: 'U16', date_of_birth: born }])),
    table('squad_players', [{ id: 'sq-1020', coach_user_id: 'coach-1020', age_group: 'U16', status: 'active', position, player_reflections: [{ report_day: null }] }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []), table('user_seen_marks', []),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/child_events`, async () => {
      await events
      return HttpResponse.json([{ id: 'ev-match', event_type: 'match', title: null, event_date: day(4), start_time: '16:00:00', status: 'scheduled', sequence: 1, opponent: 'Palm City', home_away: 'away', venue: 'Pitch 1' }])
    }),
    rpcRows('matches_for_player', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['events', 'family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => tasks), rpc('season_plan_for_player', () => []), rpc('my_help_contacts', () => []),
    table('play_it_right_best', []),
    http.get(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => { asked.push('played'); return HttpResponse.json(week.slice(0, done).flatMap(rounds).map(moment_id => ({ moment_id, played_at: new Date().toISOString() }))) }),
  )
  renderApp('/player/home')
  return { week, asked, read }
}
const card = () => screen.findByRole('region', { name: 'Play It Right' }, { timeout: 8000 })
const above = (a: HTMLElement, b: HTMLElement) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('TRAK-1020: Play It Right on Home', () => {
  it('the next topic, how far the week is, and Play, which starts it; the art opens its page', async () => {
    const { week } = await home({ done: 2 })
    const part = within(await card())
    expect(await part.findByRole('heading', { name: week[2].name }, { timeout: 8000 })).toBeInTheDocument()
    expect(part.getByText('This week, 2 of 4')).toBeInTheDocument()
    expect(part.getByRole('progressbar', { name: 'Topics this week' })).toHaveAttribute('aria-valuetext', '2 of 4')
    expect(part.getByRole('link', { name: 'All topics' })).toHaveAttribute('href', PLAY_IT_RIGHT)
    expect(part.getByRole('link', { name: week[2].name })).toHaveAttribute('href', `${PLAY_IT_RIGHT}/topic/${week[2].id}`)
    await userEvent.click(part.getByRole('button', { name: `Play: ${week[2].name}` }))
    await waitFor(() => expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/${week[2].id}/play`))
  }, 30_000)

  it('says the same as Play It Right\'s This week, for a goalkeeper too', async () => {
    const { week } = await home({ position: 'Goalkeeper', done: 1 })
    const part = within(await card())
    await part.findByRole('heading', { name: week[1].name }, { timeout: 8000 })
    expect(part.getByText(`This week, 1 of ${week.length}`)).toBeInTheDocument()
    await userEvent.click(part.getByRole('link', { name: 'All topics' }))
    const page = within(await screen.findByRole('region', { name: 'This week' }, { timeout: 8000 }))
    expect(page.getByText(`1 of ${week.length}`)).toBeInTheDocument()
    expect(page.getByRole('button', { name: `Play: ${week[1].name}` })).toBeInTheDocument()
  }, 30_000)

  it('the week finished: the cheer, all done, the full bar, and the way to the pitch', async () => {
    await home({ done: 4 })
    const part = within(await card())
    expect(await part.findByRole('heading', { name: 'All 4 topics done' }, { timeout: 8000 })).toBeInTheDocument()
    expect(part.getByRole('img', { name: 'Two players cheering' })).toBeInTheDocument()
    expect(part.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '4')
    expect(part.queryByRole('button', { name: /^Play/ })).toBeNull()
    await userEvent.click(part.getByRole('button', { name: 'Open the pitch' }))
    await waitFor(() => expect(window.location.pathname).toBe(PLAY_IT_RIGHT))
  }, 30_000)

  it('it sits under the match; under From Coach while homework waits there, and not for another task', async () => {
    await home({ tasks: [task('manual')] })
    const play = await card(), match = screen.getByRole('region', { name: 'Next match' }), coach = screen.getByRole('region', { name: /From Coach/ })
    expect(above(match, play) && above(play, coach)).toBe(true)
    cleanup()
    await home({ tasks: [task('play_it_right')] })
    const under = await card()
    expect(above(screen.getByRole('region', { name: /From Coach/ }), under)).toBe(true)
    expect(screen.getAllByRole('region', { name: 'Play It Right' })).toHaveLength(1)
  }, 30_000)

  it('nothing of it is asked for until the rest of Home is in', async () => {
    let answer = () => {}
    const { asked, week } = await home({ events: new Promise<void>(done => { answer = done }) })
    await screen.findByRole('status', { name: 'Loading…' }, { timeout: 8000 })
    await new Promise(done => setTimeout(done, 400))
    expect(asked).toEqual([])
    answer()
    expect(await within(await card()).findByRole('heading', { name: week[0].name }, { timeout: 8000 })).toBeInTheDocument()
    expect(asked.length).toBeGreaterThan(0)
  }, 30_000)

  it('it can\'t be read: it says so and tries again, and the rest of Home is there', async () => {
    const { read, week } = await home({ fails: true })
    const part = within(await card())
    const again = await part.findByRole('button', { name: 'Retry' }, { timeout: 8000 })
    expect(screen.getByRole('region', { name: 'Next match' })).toBeInTheDocument()
    read.fails = false
    await userEvent.click(again)
    expect(await part.findByRole('heading', { name: week[0].name }, { timeout: 8000 })).toBeInTheDocument()
  }, 30_000)

  it('one main button on Home: Play is pine while a card above asks something, or From Coach does', () => {
    const rule = readFileSync('src/index.css', 'utf8').split('\n').find(line => line.includes('[data-home-play]'))
    expect(rule).toContain('[data-home]:has([data-lead], [data-from-coach] li:not(.pine-buttons)) [data-home-play]')
    expect(rule).toContain('--button-main: initial')
  })
})
