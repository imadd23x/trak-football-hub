/**
 * TRAK-1017 (Play It Right, new look 6/15, index TRAK-1011): a topic has its own page before it's played: its area, its
 * name, the idea, why it matters without the idea again, Play, what good looks like, what to be careful of. Finished, it
 * says Done and Play again, which starts at the first round and un-saves nothing. A topic above the player's age,
 * Goalkeeping for an outfield player, and one that isn't there open Play It Right. Footballers.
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
/** Born on 1 January, so the age holds all year. */
const born = (age: number) => `${new Date().getUTCFullYear() - age}-01-01`

let n = 0
interface Who { age?: number | null; position?: string; played?: string[]; details?: 'fails' }
async function open(id: string, { age = 14, position = 'Midfielder', played = [], details }: Who = {}) {
  const me = { id: `player-1017-${++n}` }
  signInAs(me)
  const saved: unknown[] = [], asked: string[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Aitana Bonmatí' }]),
    details === 'fails'
      ? http.get(`${SUPABASE_URL}/rest/v1/player_details`, () => HttpResponse.json({ message: 'no' }, { status: 400 }))
      : table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: age === null ? null : born(age) }]),
    table('squad_players', [{ id: 'sq-1017', coach_user_id: 'coach-1017', age_group: 'U16', status: 'active', position }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_help_contacts', () => [{ contact_name: null, contact_phone: null, helpline_name: null, helpline_phone: null, emergency_phone: '112', ambulance_phone: '112' }]),
    rpc('my_tasks', () => []), table('play_it_right_best', []),
    http.get(`${SUPABASE_URL}/rest/v1/play_it_right_played`, () => { asked.push('GET'); return HttpResponse.json(played.map(moment_id => ({ moment_id }))) }),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, async ({ request }) => {
      saved.push(await request.json())
      return new HttpResponse(null, { status: 201 })
    }),
  )
  renderApp(`${PLAY_IT_RIGHT}/topic/${id}`)
  return { saved, asked, topic: topicById(await loadCurriculum(), id) }
}
const page = (name: string) => screen.findByRole('article', { name }, { timeout: 8000 })
const button = (name: string) => screen.getByRole('button', { name })
const onPlayItRight = () => waitFor(() => expect(window.location.pathname).toBe(PLAY_IT_RIGHT), { timeout: 8000 })

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('TRAK-1017: a topic has its own page', () => {
  it('says its area, its name, the idea, why it matters, what good looks like; Play opens the lesson', async () => {
    const { topic } = await open('tec05')
    const card = within(await page('First touch'))
    expect(card.getByText('Technical')).toBeInTheDocument()
    expect(card.getByText(topic!.idea)).toBeInTheDocument()
    expect(card.getByText(topic!.why)).toBeInTheDocument()
    expect(card.queryByText('Done')).toBeNull()
    expect(within(screen.getByRole('region', { name: 'What good looks like' })).getAllByRole('listitem').map(li => li.textContent))
      .toEqual(['Looks before the ball arrives', 'Opens the body', 'Touch goes into space, away from pressure'])
    // The way back is to Play It Right, and the page is the topic's alone: no tabs over it.
    expect(screen.getByRole('link', { name: 'Play It Right' })).toHaveAttribute('href', `${PLAY_IT_RIGHT}?area=tec&station=touch`)
    expect(screen.queryByRole('tab', { name: 'Objectives' })).toBeNull()
    await userEvent.click(button('Play'))
    expect(await screen.findByRole('heading', { name: (topic!.rounds[0] as RoundOf<'clock'>).title })).toBeInTheDocument()
  }, 30_000)

  it('says what to be careful of, where a topic has it', async () => {
    const { topic } = await open('tec13', { position: 'Goalkeeper' })
    await page('Goalkeeper hands and feet')
    expect(topic!.care).toBe('No diving on hard ground.')
    expect(screen.getByText(topic!.care!)).toBeInTheDocument()
  }, 30_000)

  it('half played: Play opens the first round not played yet', async () => {
    const { topic } = await open('tec05', { played: ['tec051', 'tec055', 'tec058'] })
    await page('First touch')
    expect(screen.queryByText('Done')).toBeNull()
    await userEvent.click(button('Play'))
    expect(await screen.findByRole('heading', { name: (topic!.rounds[2] as RoundOf<'call'>).title })).toBeInTheDocument()
  }, 30_000)

  it.each([['every round', true], ['every round but the practice', false]])('finished (%s): Done, and Play again starts at the first round and un-saves nothing', async (_, practice) => {
    const rounds = topicById(await loadCurriculum(), 'tec05')!.rounds
    const { topic, saved } = await open('tec05', { played: rounds.filter(r => practice || r.type !== 'do').map(r => r.id) })
    expect(within(await page('First touch')).getByText('Done')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull()
    await userEvent.click(button('Play again'))
    const clock = topic!.rounds[0] as RoundOf<'clock'>
    expect(await screen.findByRole('heading', { name: clock.title })).toBeInTheDocument()
    await userEvent.click(button('Ready'))
    await userEvent.click(button(clock.options[0].text))
    await userEvent.click(button('Close'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByText('Done')).toBeInTheDocument()
    expect(saved).toEqual([])
  }, 30_000)
})

describe('TRAK-1017: only a topic this player may see', () => {
  it('Headers is from 12: at 12 it opens', async () => {
    const { topic } = await open('tec11', { age: 12 })
    await page(topic!.name)
  }, 30_000)

  it('at 11 it opens Play It Right instead, and so does its lesson', async () => {
    await open('tec11', { age: 11 })
    await onPlayItRight()
    cleanup()
    await open('tec11/play', { age: 11 })
    await onPlayItRight()
    expect(screen.queryByRole('dialog')).toBeNull()
  }, 30_000)

  it('Goalkeeping opens for a goalkeeper, and Play It Right for anyone else', async () => {
    await open('tec13', { position: 'Goalkeeper' })
    await page('Goalkeeper hands and feet')
    cleanup()
    await open('tec13', { position: 'Defender' })
    await onPlayItRight()
  }, 30_000)

  it('a topic that isn’t there opens Play It Right', async () => {
    await open('tec99')
    await onPlayItRight()
  }, 30_000)

  it('their age can’t be read: a topic for everyone still opens, one for older players says it didn’t load', async () => {
    await open('tec05', { details: 'fails' })
    await page('First touch')
    cleanup()
    const { topic } = await open('tec11', { details: 'fails' })
    expect(await screen.findByRole('button', { name: 'Retry' }, { timeout: 15_000 })).toBeInTheDocument()
    expect(screen.queryByText(topic!.name)).toBeNull()
    expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/tec11`)
  }, 40_000)
})

describe('TRAK-1017: the safety topics', () => {
  it('Ask for help says who to call on this page, never says Done, and asks for nothing that was played', async () => {
    const { topic, asked } = await open('att17', { age: null, played: ['att171', 'att172', 'att173', 'att174'] })
    await page('Ask for help')
    expect(screen.getByRole('region', { name: 'Who to call' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /112/ })).toHaveAttribute('href', 'tel:112')
    expect(screen.getByText(topic!.care!)).toBeInTheDocument()
    expect(screen.queryByText('Done')).toBeNull()
    expect(button('Play')).toBeInTheDocument()
    expect(asked).toEqual([])
  }, 30_000)
})
