/**
 * TRAK-999 (Play It Right, new content 4/12, index TRAK-995): two more kinds of round on a topic's page. Swipe cards:
 * a situation, a question and its two answers (TRAK-1012); each card says its answer and why straight away, and one
 * sorted wrong comes back until it is right. Put it in order: Check, one more
 * go with the ones in place marked, then the right order shows. A round is saved once, by its id. Footballers.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { loadCurriculum, topicById, type RoundOf } from '@/lib/library/curriculum'

let n = 0
function backend(played: string[] = []) {
  const me = { id: `player-999-${++n}` }
  signInAs(me)
  const saved: unknown[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bukayo Saka' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: '2009-06-22' }]),
    table('squad_players', [{ id: 'sq-999', coach_user_id: 'coach-999', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
    table('play_it_right_played', played.map(moment_id => ({ moment_id }))),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, async ({ request }) => {
      saved.push(await request.json())
      return new HttpResponse(null, { status: 201 })
    }),
  )
  return saved
}

/** Opens a topic on the round of this kind: every round before it is played already. */
async function openAt<T extends 'swipe' | 'order'>(id: string, type: T) {
  const c = await loadCurriculum()
  const topic = topicById(c, id)!
  const at = topic.rounds.findIndex(r => r.type === type)
  const saved = backend(topic.rounds.slice(0, at).map(r => r.id))
  renderApp(`/player/development/play-it-right/topic/${id}/play`)
  return { c, topic, saved, round: topic.rounds[at] as RoundOf<T> }
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const heading = (name: string) => screen.findByRole('heading', { name, level: 2 }, { timeout: 8000 })
const pile = () => screen.getByRole('group', { name: /^Swipe right for/ })

afterEach(() => { vi.restoreAllMocks(); cleanup(); localStorage.clear() })

describe('TRAK-999: swipe cards', () => {
  it('each card says why; a wrong one comes back until it is right; the count is of the first tries', async () => {
    const { round, saved } = await openAt('tec05', 'swipe')
    const [left, right] = round.labels
    await heading(round.ask)
    // The situation is there before the first card, and the question is read with it.
    expect(screen.getByText(round.scene[0] as string)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: round.ask })).toHaveAccessibleDescription(round.scene[0] as string)
    const top = () => within(pile()).getByRole('group')
    const sort = (card: { right: boolean }, correct: boolean) => press(card.right === correct ? right : left)

    expect(top()).toHaveTextContent(round.cards[0].text)
    // The cards behind are there to be seen only: they don't say what comes next.
    expect(screen.queryByText(round.cards[1].text)).toBeNull()
    await sort(round.cards[0], false)
    // Wrong: the card's words, its answer, and why.
    const said = (card: typeof round.cards[number]) => `${card.text} ${card.right ? right : left}. ${card.why}`
    expect(screen.getByRole('status')).toHaveTextContent(`Not this time. ${said(round.cards[0])}`)
    for (const card of round.cards.slice(1)) {
      expect(top()).toHaveTextContent(card.text)
      await sort(card, true)
      expect(screen.getByRole('status')).toHaveTextContent(`You were right. ${said(card)}`)
    }
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    expect(saved).toEqual([])
    // Back at the bottom of the pile, and wrong again: it comes back again.
    expect(top()).toHaveTextContent(round.cards[0].text)
    await sort(round.cards[0], false)
    expect(top()).toHaveTextContent(round.cards[0].text)
    await sort(round.cards[0], true)

    expect(await screen.findByText('4 of 5')).toBeInTheDocument()
    expect(screen.getByText('right first time')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: right })).toBeNull()
    await waitFor(() => expect(saved).toEqual([{ moment_id: round.id }]))
    await press('Next')
    await waitFor(() => expect(screen.queryByText('right first time')).toBeNull())
  }, 40_000)

  it('the left and right arrow keys sort a card, and the pile keeps the focus', async () => {
    const { round } = await openAt('tec05', 'swipe')
    await heading(round.ask)
    // The page's outline, a status too, has gone (TRAK-990).
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Loading…' })).toBeNull())
    pile().focus()
    for (const card of round.cards) {
      await userEvent.keyboard(card.right ? '{ArrowRight}' : '{ArrowLeft}')
      expect(screen.getByRole('status')).toHaveTextContent(card.why)
    }
    expect(await screen.findByText('5 of 5')).toBeInTheDocument()
  }, 30_000)

  it('each pile asks its own question; a tactical one ends on "follow your coach"', async () => {
    const other = await openAt('phy08', 'swipe')
    await heading(other.round.ask)
    for (const answer of other.round.labels) expect(screen.getByRole('button', { name: answer })).toBeInTheDocument()
    cleanup()
    const { c, round } = await openAt('tac01', 'swipe')
    expect(round.ask).not.toBe(other.round.ask)
    await heading(round.ask)
    expect(screen.queryByText(c.tacticalNote)).toBeNull()
    for (const card of round.cards) await press(round.labels[card.right ? 1 : 0])
    expect(await screen.findByText(c.tacticalNote)).toBeInTheDocument()
  }, 40_000)
})

describe('TRAK-999: put it in order', () => {
  const rows = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem')
  const orderOf = (round: RoundOf<'order'>) => rows(round.title).map(li => round.steps.findIndex(s => li.textContent?.includes(s)))
  /** Moves the steps with the arrow keys until they read `want`. */
  async function arrange(round: RoundOf<'order'>, want: number[]) {
    for (const [place, step] of want.entries()) {
      while (orderOf(round).indexOf(step) > place) {
        screen.getByRole('button', { name: new RegExp(`^Move ${round.steps[step]}`) }).focus()
        await userEvent.keyboard('{ArrowUp}')
      }
    }
    expect(orderOf(round)).toEqual(want)
  }

  it('the steps are there when the round opens, never already in order', async () => {
    // The shuffle that changes nothing.
    vi.spyOn(Math, 'random').mockReturnValue(0.999)
    const { round } = await openAt('att05', 'order')
    await heading(round.title)
    expect(orderOf(round)).toHaveLength(round.steps.length)
    expect(orderOf(round)).not.toEqual([0, 1, 2, 3])
    expect([...orderOf(round)].sort()).toEqual([0, 1, 2, 3])
  }, 30_000)

  it('right first time: the reason, and Next', async () => {
    const { round, saved } = await openAt('att05', 'order')
    await heading(round.title)
    await arrange(round, [0, 1, 2, 3])
    await press('Check')
    expect(screen.getByRole('status')).toHaveTextContent(round.why)
    expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull()
    await waitFor(() => expect(saved).toEqual([{ moment_id: round.id }]))
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument()
  }, 30_000)

  it('not right: the ones in place are marked, they go once more, then the right order shows', async () => {
    const { round, saved } = await openAt('att05', 'order')
    await heading(round.title)
    await arrange(round, [0, 1, 3, 2])
    await press('Check')
    expect(screen.getByRole('status')).toHaveTextContent('2 are in the right place. Have one more go.')
    expect(rows(round.title).map(li => /In the right place/.test(li.textContent!))).toEqual([true, true, false, false])
    expect(saved).toEqual([])
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    // A step moved: the marks are of the order before, so they go.
    await arrange(round, [0, 3, 1, 2])
    expect(screen.queryByText(/In the right place/)).toBeNull()
    await press('Check')
    expect(orderOf(round)).toEqual([0, 1, 2, 3])
    expect(screen.getByRole('status')).toHaveTextContent('This is the right order.')
    expect(screen.getByRole('status')).toHaveTextContent(round.why)
    await waitFor(() => expect(saved).toEqual([{ moment_id: round.id }]))
  }, 30_000)

  it('none in place says so', async () => {
    const { round } = await openAt('att05', 'order')
    await heading(round.title)
    await arrange(round, [3, 2, 1, 0])
    await press('Check')
    expect(screen.getByRole('status')).toHaveTextContent('Not yet. Have one more go.')
  }, 30_000)
})
