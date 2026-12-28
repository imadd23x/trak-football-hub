/**
 * TRAK-1002 (Play It Right, new look 7/15, index TRAK-1011): Development › Play It Right on the new topics. This week's
 * topics with the next one to play, all topics an area at a time under their stations, and the safety topics whatever
 * else is known. A topic is done when all its rounds but the practice are played; old moments played count for nothing,
 * and their addresses open this page. A lesson that finishes a topic of the week moves the week's bar. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { loadCurriculum, topicById, type RoundOf } from '@/lib/library/curriculum'

const PLAY_IT_RIGHT = '/player/development/play-it-right'
const born = (age: number) => `${new Date().getUTCFullYear() - age}-01-01`
const c = await loadCurriculum()
const topic = (id: string) => topicById(c, id)!
/** What finishes these topics: every round but the practice. */
const rounds = (...ids: string[]) => ids.flatMap(id => topic(id).rounds.filter(r => r.type !== 'do').map(r => r.id))

let n = 0
interface Who { age?: number; position?: string; played?: string[]; fails?: 'player_details' | 'play_it_right_played' }
/** A player whose account starts now, so they are in week 1: First touch, Look before the ball comes, Warm up properly,
 *  Set a target, and Goalkeeping for a goalkeeper. */
function open(path = '', { age = 15, position = 'Midfielder', played = [], fails }: Who = {}) {
  const me = { id: `player-1002-${++n}` }
  signInAs(me)
  let down = !!fails
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Aitana Bonmatí' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: born(age) }]),
    table('squad_players', [{ id: 'sq-1002', coach_user_id: 'coach-1002', age_group: 'U16', status: 'active', position }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_help_contacts', () => []), rpc('my_tasks', () => []), table('play_it_right_best', []),
    http.get(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => HttpResponse.json(played.map(moment_id => ({ moment_id, played_at: new Date().toISOString() })))),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => new HttpResponse(null, { status: 201 })),
  )
  if (fails) server.use(http.get(`${SUPABASE_URL}/rest/v1/${fails}`, () => down ? HttpResponse.json({ message: 'no' }, { status: 400 }) : undefined))
  renderApp(`${PLAY_IT_RIGHT}${path}`)
  return { back: () => { down = false } }
}
const region = (name: string) => screen.findByRole('region', { name }, { timeout: 8000 })
const names = (el: HTMLElement) => within(el).getAllByRole('link').map(a => a.querySelector('.text-body')!.textContent)
const done = (el: HTMLElement) => within(el).queryAllByText('Done').map(d => d.closest('a')!.querySelector('.text-body')!.textContent)
const area = (name: string) => within(screen.getByRole('group', { name: 'Area' })).getByRole('button', { name })
/** TRAK-1018: an area's stations, on its pitch. */
const stations = (of: string) => within(screen.getByRole('list', { name: `${of} stations` })).getAllByRole('button')

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('TRAK-1002: this week', () => {
  it('a new player: week 1\'s four topics, none played, and Play opens the first one\'s lesson', async () => {
    // Old moments they played before the new topics count for nothing.
    open('', { played: ['c1', 'c4', 'o30'] })
    const week = await region('This week')
    expect(names(week)).toEqual(['First touch', 'Look before the ball comes', 'Warm up properly', 'Set a target'])
    expect(done(week)).toEqual([])
    expect(within(week).getAllByText('0 of 4').length).toBeGreaterThan(0)
    expect(within(week).getByRole('link', { name: /^Look before/ })).toHaveAttribute('href', `${PLAY_IT_RIGHT}/topic/tac01`)
    expect(screen.queryByText(/moment/i)).toBeNull()
    await userEvent.click(within(week).getByRole('button', { name: 'Play: First touch' }))
    expect(await screen.findByRole('heading', { name: (topic('tec05').rounds[0] as RoundOf<'clock'>).title })).toBeInTheDocument()
    expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/tec05/play`)
  }, 30_000)

  it('a topic with all but its practice played is done, a half-played one isn\'t; Play is on the next', async () => {
    open('', { played: [...rounds('tec05', 'phy01'), rounds('tac01')[0]] })
    const week = await region('This week')
    expect(done(week)).toEqual(['First touch', 'Warm up properly'])
    expect(within(week).getAllByText('2 of 4').length).toBeGreaterThan(0)
    expect(within(week).getAllByRole('button')).toEqual([within(week).getByRole('button', { name: 'Play: Look before the ball comes' })])
  }, 30_000)

  it('the whole week played: all ticked, and nothing left to play', async () => {
    open('', { played: rounds('tec05', 'tac01', 'phy01', 'att02') })
    const week = await region('This week')
    expect(done(week)).toHaveLength(4)
    expect(within(week).queryByRole('button')).toBeNull()
  }, 30_000)

  it('a goalkeeper has Goalkeeping as well', async () => {
    open('', { position: 'Goalkeeper' })
    const week = await region('This week')
    expect(names(week)).toHaveLength(5)
    expect(names(week)[0]).toBe('Goalkeeper hands and feet')
  }, 30_000)

  it('the lesson that finishes a topic of the week says how far they are; the last one, Full week', async () => {
    const last = rounds('att02').at(-1)!
    open('/topic/att02/play', { played: [...rounds('tec05', 'tac01', 'phy01', 'att02')].filter(id => id !== last) })
    const round = topic('att02').rounds.find(r => r.id === last)!
    expect(round.type).toBe('call')
    await userEvent.click(await screen.findByRole('button', { name: (round as RoundOf<'call'>).options[0].text }, { timeout: 8000 }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Done' }))
    expect(await screen.findByRole('heading', { name: 'Full week' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByText('4 of 4 this week')).toBeInTheDocument()
  }, 30_000)
})

describe('TRAK-1002: all topics', () => {
  it('every topic this player may see, once, under its station; none they may not, and no empty station', async () => {
    open('', { age: 9 })
    await region('All topics')
    const seen: string[] = []
    for (const name of ['Technical', 'Tactical', 'Physical', 'Attitude']) {
      await userEvent.click(area(name))
      expect(area(name)).toHaveAttribute('aria-pressed', 'true')
      for (const station of stations(name)) {
        await userEvent.click(station)
        const its = names(await region(station.getAttribute('aria-label')!.split(',')[0])) as string[]
        expect(its).not.toEqual([])
        seen.push(...its)
      }
    }
    const may = c.topics.filter(t => t.minAge <= 9 && !t.keepersOnly).map(t => t.name)
    expect([...seen].sort()).toEqual([...may].sort())
    await userEvent.click(area('Technical'))
    expect(stations('Technical').map(b => b.getAttribute('aria-label')))
      .toEqual(['On the ball, 0 of 3 done', 'Shooting, 0 of 1 done', 'Touch, 0 of 3 done', 'Passing, 0 of 1 done'])
  }, 30_000)

  it('opens on the next topic\'s area; the area and the station chosen are in the address, so coming back from a topic keeps them', async () => {
    open('', { played: rounds('tec05') })
    await region('All topics')
    expect(area('Tactical')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(area('Physical'))
    expect(window.location.search).toBe('?area=phy')
    await userEvent.click(screen.getByRole('button', { name: /^Sleep and food,/ }))
    await userEvent.click(within(await region('Sleep and food')).getByRole('link', { name: /^Sleep/ }))
    await screen.findByRole('article', { name: 'Sleep' })
    await userEvent.click(screen.getByRole('link', { name: 'Play It Right' }))
    await region('Sleep and food')
    expect(area('Physical')).toHaveAttribute('aria-pressed', 'true')
  }, 30_000)
})

describe('TRAK-1002: whatever happens', () => {
  it('the safety topics are there, Ask for help first, and never in the week', async () => {
    open()
    expect(within(await region('When you need it')).getAllByRole('link').map(a => a.textContent)).toEqual(['Ask for help', 'Head knocks', 'Heat, sun and storms'])
  }, 30_000)

  it.each(['player_details', 'play_it_right_played'] as const)('%s can\'t be read: it says so, the safety topics stay, and Retry brings the week', async fails => {
    const { back } = open('', { fails })
    const retry = await screen.findByRole('button', { name: 'Retry' }, { timeout: 15_000 })
    expect(screen.queryByRole('region', { name: 'This week' })).toBeNull()
    expect(within(await region('When you need it')).getAllByRole('link')).toHaveLength(3)
    back()
    await userEvent.click(retry)
    expect(names(await region('This week'))).toHaveLength(4)
  }, 40_000)

  it.each(['/c1', '/nope'])('an old moment\'s address (%s) opens this page', async path => {
    open(path)
    await region('This week')
    expect(window.location.pathname).toBe(PLAY_IT_RIGHT)
  }, 30_000)
})
