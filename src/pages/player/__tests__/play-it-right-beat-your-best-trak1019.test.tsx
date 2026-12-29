/**
 * TRAK-1019 (Play It Right, new look 9/15, index TRAK-1011): Beat your best. A tile for every practice with a number the
 * player may see, the ones with a best first; a card on the topic's page. Either plays the practice alone and goes straight
 * back. A higher number shows at once and a lower one changes nothing. Bests that can't be read are not called none.
 * Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { TopicOutline } from '@/components/player/PlayerOutlines'
import { loadCurriculum, topicById } from '@/lib/library/curriculum'

const PLAY_IT_RIGHT = '/player/development/play-it-right'
/** Born on 1 January, so the age holds all year. */
const born = (age: number) => `${new Date().getUTCFullYear() - age}-01-01`

let n = 0
interface Who { age?: number; position?: string; best?: Record<string, number>; fails?: boolean; saves?: boolean }
function open(path: string, { age = 14, position = 'Midfielder', best = {}, fails = false, saves = true }: Who = {}) {
  const me = { id: `player-1019-${++n}` }
  signInAs(me)
  const read = { fails }, played: unknown[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Alexia Putellas' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: born(age) }]),
    table('squad_players', [{ id: 'sq-1019', coach_user_id: 'coach-1019', age_group: 'U16', status: 'active', position }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_help_contacts', () => []), rpc('my_tasks', () => []),
    http.get(`${SUPABASE_URL}/rest/v1/play_it_right_best`, () => read.fails ? HttpResponse.json({ message: 'no' }, { status: 400 })
      : HttpResponse.json(Object.entries(best).map(([round_id, b]) => ({ round_id, best: b })))),
    // As the database: the number is kept only when it beats the best; the best comes back.
    http.post(`${SUPABASE_URL}/rest/v1/rpc/save_play_it_right_best`, async ({ request }) => {
      if (!saves) return HttpResponse.json({ message: 'no' }, { status: 400 })
      const { p_round_id: id, p_best } = await request.json() as { p_round_id: string; p_best: number }
      return HttpResponse.json(best[id] = Math.max(best[id] ?? 0, p_best))
    }),
    table('play_it_right_played', []),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, async ({ request }) => { played.push(await request.json()); return new HttpResponse(null, { status: 201 }) }),
  )
  renderApp(path)
  return { read, played }
}
const part = () => screen.findByRole('region', { name: 'Beat your best' }, { timeout: 8000 })
const tiles = async () => { const section = await part(); await within(section).findAllByRole('link'); return within(section).getAllByRole('link').map(a => a.getAttribute('aria-label')) }
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))
/** The practice, from its steps to its number saved. */
async function count(number: number) {
  await press('I counted already')
  const field = await screen.findByRole('spinbutton', { name: 'Your number' })
  fireEvent.change(field, { target: { value: String(number) } })
  fireEvent.blur(field)
  await press('Save')
}

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('TRAK-1019: Beat your best', () => {
  it('a tile for every practice with a number, the ones with a best first; the goalkeeper\'s is not there', async () => {
    open(PLAY_IT_RIGHT, { best: { tec049: 41, tec059: 18 } })
    expect(await tiles()).toEqual(['Passing: your best is 41 clean passes', 'First touch: your best is 18 clean gates', 'Ball control: no number yet',
      'Running with the ball: no number yet', 'Beating a player: no number yet', 'Turning: no number yet', 'Receive and turn: no number yet', 'Combine and switch: no number yet'])
  }, 30_000)

  it('a goalkeeper has theirs too; a player of 9 has none above their age', async () => {
    open(PLAY_IT_RIGHT, { position: 'Goalkeeper', age: 9 })
    const names = (await tiles()).map(label => label!.split(':')[0])
    expect(names).toEqual(['Ball control', 'Running with the ball', 'Beating a player', 'Passing', 'First touch', 'Turning', 'Goalkeeper hands and feet'])
  }, 30_000)

  it('a tile plays only its practice; the new best is on it, first, back on Play It Right with no end screen', async () => {
    const { played } = open(PLAY_IT_RIGHT, { best: { tec049: 41 } })
    await userEvent.click(await within(await part()).findByRole('link', { name: 'Turning: no number yet' }))
    expect(await screen.findByRole('heading', { name: 'Now try it' })).toBeInTheDocument()
    await count(12)
    expect(await screen.findByRole('heading', { name: 'That’s your mark' })).toBeInTheDocument()
    await press('Done')
    await waitFor(() => expect(window.location.pathname).toBe(PLAY_IT_RIGHT), { timeout: 8000 })
    expect((await tiles()).slice(0, 3)).toEqual(['Passing: your best is 41 clean passes', 'Turning: your best is 12 clean turns', 'Ball control: no number yet'])
    expect(played).toEqual([{ moment_id: 'tec069' }])
  }, 30_000)

  it('the topic\'s card: Start, then the number and Beat it; a lower number changes nothing', async () => {
    open(`${PLAY_IT_RIGHT}/topic/tec05`)
    const card = within(await part())
    expect(await card.findByText('–')).toBeInTheDocument()
    expect(card.getByText('clean gates in one minute')).toBeInTheDocument()
    await press('Start')
    await count(18)
    await press('Done')
    expect(await within(await part()).findByText('18')).toBeInTheDocument()
    await press('Beat it')
    await count(7)
    expect(await screen.findByRole('heading', { name: 'Your best is still 18' })).toBeInTheDocument()
    await press('Done')
    await waitFor(() => expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/tec05`), { timeout: 8000 })
    expect(await within(await part()).findByText('18')).toBeInTheDocument()
  }, 30_000)

  it('a number that isn\'t saved says so, and the card keeps the old one', async () => {
    open(`${PLAY_IT_RIGHT}/topic/tec05`, { best: { tec059: 18 }, saves: false })
    await press('Beat it')
    await count(30)
    expect(await screen.findByText('Your number wasn’t saved.')).toBeInTheDocument()
    await press('Done')
    expect(await within(await part()).findByText('18')).toBeInTheDocument()
  }, 30_000)

  it('bests that can\'t be read: it says so and never "no number yet", and the rest of the page is there', async () => {
    const { read } = open(PLAY_IT_RIGHT, { best: { tec049: 41 }, fails: true })
    const section = within(await part())
    const again = await section.findByRole('button', { name: 'Retry' }, { timeout: 8000 })
    expect(section.queryByRole('link')).toBeNull()
    expect(screen.getByRole('region', { name: 'All topics' })).toBeInTheDocument()
    read.fails = false
    await userEvent.click(again)
    expect((await tiles())[0]).toBe('Passing: your best is 41 clean passes')
  }, 30_000)

  it('a topic with no number to beat has no card', async () => {
    open(`${PLAY_IT_RIGHT}/topic/tac01`)
    await screen.findByRole('region', { name: 'What good looks like' }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: 'Beat your best' })).toBeNull()
  }, 30_000)

  it('TRAK-1042: while a topic loads, its outline has a place for the card only where there is a number to beat', async () => {
    const curriculum = await loadCurriculum()
    const parts = (id?: string) => {
      const { unmount } = render(<TopicOutline topic={topicById(curriculum, id)} />)
      const count = screen.getByRole('status').children.length
      unmount()
      return count
    }
    // The topic's card and what good looks like; then Beat your best; Running with the ball says what to be careful of too.
    expect([parts(), parts('tac01'), parts('tec03'), parts('tec02')]).toEqual([2, 2, 3, 4])
  })
})
