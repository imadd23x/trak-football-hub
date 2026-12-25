/**
 * TRAK-998 (Play It Right, new content 3/12, index TRAK-995): a topic's own page plays it from Start to Done, one round
 * at a time, with the first six kinds: make the call, answer back, beat the clock, finish the line, know this, now try
 * it. A finished round is saved once (its id only: never the answer, never a time), Ask for help never. Coming back
 * opens the first round not played yet. Nothing links to it yet. Footballers.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { loadCurriculum, topicById, type Curriculum, type RoundOf } from '@/lib/library/curriculum'

let n = 0
function backend(played: string[] = []) {
  const me = { id: `player-998-${++n}` }
  signInAs(me)
  const saved: unknown[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bukayo Saka' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-998', coach_user_id: 'coach-998', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
    table('play_it_right_best', []), rpc('save_play_it_right_best', body => (body as { p_best: number }).p_best),
    table('play_it_right_played', played.map(moment_id => ({ moment_id }))),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, async ({ request }) => {
      saved.push(await request.json())
      return new HttpResponse(null, { status: 201 })
    }),
  )
  return saved
}

// TRAK-999's and TRAK-1000's kinds have their own tests; here they are only played through.
const KINDS = ['call', 'reply', 'clock', 'fill', 'know', 'do', 'swipe', 'order', 'pitch', 'guess']
const path = (id: string) => `/player/development/play-it-right/topic/${id}`
const open = async (id: string) => {
  const c: Curriculum = await loadCurriculum()
  const topic = topicById(c, id)!
  renderApp(path(id))
  return { c, topic, rounds: topic.rounds.filter(r => KINDS.includes(r.type)) }
}
const heading = (name: string) => screen.findByRole('heading', { name, level: 2 }, { timeout: 8000 })
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

afterEach(() => { vi.useRealTimers(); cleanup(); localStorage.clear() })

describe('TRAK-998: a topic, from Start to Done', () => {
  it('First touch: Start, each round in turn, the idea again, Done; every round saved once by its id, and nothing else', async () => {
    const saved = backend()
    const { topic, rounds } = await open('tec05')
    expect(rounds.map(r => r.type)).toEqual(['clock', 'swipe', 'call', 'fill', 'call', 'do'])
    await heading('First touch')
    expect(screen.getByText(topic.idea)).toBeInTheDocument()
    expect(screen.getByText(topic.why)).toBeInTheDocument()
    await press('Start')

    // Beat the clock: the question and the answers wait for Ready.
    const clock = rounds[0] as RoundOf<'clock'>
    await heading(clock.title)
    expect(screen.getByRole('progressbar', { name: 'First touch' })).toHaveAttribute('aria-valuetext', 'Round 1 of 6')
    expect(screen.queryByText(clock.ask)).toBeNull()
    expect(screen.queryByRole('button', { name: clock.options[0].text })).toBeNull()
    await press('Ready')
    expect(screen.getByRole('heading', { name: clock.ask })).toBeInTheDocument()
    expect(screen.getByRole('timer')).toHaveTextContent(String(clock.seconds))
    await press(clock.options[0].text)
    expect(screen.getByText('Your call was the best call')).toBeInTheDocument()
    expect(screen.queryByRole('timer')).toBeNull()
    await press('Next')

    const cards = rounds[1] as RoundOf<'swipe'>
    await heading(cards.ask)
    for (const card of cards.cards) await press(cards.labels[card.right ? 1 : 0])
    await press('Next')

    // Make the call: their own answer and the best one say what happens; the third stays quiet.
    const call = rounds[2] as RoundOf<'call'>
    await heading(call.title)
    await press(call.options[1].text)
    const answers = within(screen.getByRole('list', { name: call.ask })).getAllByRole('listitem')
    const of = (i: number) => answers.find(a => a.textContent?.includes(call.options[i].text))!
    expect(of(1)).toHaveTextContent('Your call')
    expect(of(1)).toHaveTextContent(call.options[1].why)
    expect(of(0)).toHaveTextContent('The best call')
    expect(of(0)).toHaveTextContent(call.options[0].why)
    expect(of(2)).not.toHaveTextContent(call.options[2].why)
    // Spoken: their own first, then the best.
    expect(screen.getByRole('status').textContent).toMatch(/^Your call.*The best call/)
    expect(screen.queryByText(/follow your coach/)).toBeNull()
    await press('Next')

    // Finish the line: a wrong word can't be selected again, the right one fills the gap.
    const fill = rounds[3] as RoundOf<'fill'>
    await screen.findByText('Finish the line')
    await press(fill.words[1])
    expect(screen.getByRole('status')).toHaveTextContent('Not that one. Try another.')
    expect(screen.getByRole('button', { name: fill.words[1] })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
    await press(fill.words[0])
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(fill.line.replace('___', fill.words[0]))
    expect(screen.getByRole('status')).toHaveTextContent(fill.why)
    await press('Next')

    const last = rounds[4] as RoundOf<'call'>
    await heading(last.title)
    await press(last.options[0].text)
    await press('Next')

    // Now try it: the practice, as steps.
    const practice = rounds[5] as RoundOf<'do'>
    await heading('Now try it')
    expect(screen.getAllByRole('listitem').map(li => li.textContent)).toEqual(practice.steps.map((s, i) => `${i + 1}${s}`))
    // Something to count (play-it-right-spot-guess-best-trak1000).
    await press('I counted already')
    await press('Save')
    await press('Done')

    expect(await screen.findByRole('heading', { name: 'Done' })).toBeInTheDocument()
    expect(screen.getByText(topic.idea)).toBeInTheDocument()
    await waitFor(() => expect(saved).toHaveLength(6))
    expect(saved).toEqual(rounds.map(r => ({ moment_id: r.id })))
    await press('Done')
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/play-it-right'))
  }, 40_000)

  it('coming back opens the first round not played yet; a round played before saves nothing again', async () => {
    const saved = backend(['tec051', 'tec055', 'tec058'])
    const { rounds } = await open('tec05')
    await heading((rounds[2] as RoundOf<'call'>).title)
    // Back goes to the round before, which plays again.
    await press('Back')
    await heading((rounds[1] as RoundOf<'swipe'>).ask)
    await press('Back')
    const clock = rounds[0] as RoundOf<'clock'>
    await heading(clock.title)
    await press('Ready')
    await press(clock.options[2].text)
    expect(screen.getByText('Your call')).toBeInTheDocument()
    expect(saved).toEqual([])
  }, 30_000)

  it('played to the end before: opens on the start again', async () => {
    const c = await loadCurriculum()
    backend(topicById(c, 'tec05')!.rounds.map(r => r.id))
    await open('tec05')
    await heading('First touch')
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
  }, 30_000)

  it('the answers keep their places once one is selected', async () => {
    backend(['att031', 'att035'])
    const { rounds } = await open('att03')
    const call = rounds[2] as RoundOf<'call'>
    await heading(call.title)
    const order = () => within(screen.getByRole('list', { name: call.ask })).getAllByRole('listitem')
      .map(li => call.options.findIndex(o => li.textContent?.includes(o.text)))
    const before = order()
    await press(call.options[2].text)
    expect(order()).toEqual(before)
  }, 30_000)

  it('answer back: the answers are chat messages', async () => {
    backend(['att031', 'att035', 'att032'])
    const { rounds } = await open('att03')
    const reply = rounds[3] as RoundOf<'reply'>
    await heading(reply.title)
    expect(screen.getByRole('list', { name: reply.ask })).toHaveAttribute('data-chat')
    await press(reply.options[1].text)
    expect(screen.getByText(reply.options[1].why)).toBeInTheDocument()
    expect(screen.getByText(reply.options[0].why)).toBeInTheDocument()
  }, 30_000)

  it('a tactical answer ends on "follow your coach"', async () => {
    backend()
    const { c, rounds } = await open('tac01')
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }))
    const clock = rounds[0] as RoundOf<'clock'>
    await heading(clock.title)
    await press('Ready')
    expect(screen.queryByText(c.tacticalNote)).toBeNull()
    await press(clock.options[1].text)
    expect(screen.getByText(c.tacticalNote)).toBeInTheDocument()
  }, 30_000)

  it('time runs out: they still answer, and nothing is lost', async () => {
    const saved = backend()
    const { rounds } = await open('tec05')
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }, { timeout: 8000 }))
    const clock = rounds[0] as RoundOf<'clock'>
    await heading(clock.title)
    const start = Date.now()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: start })
    act(() => screen.getByRole('button', { name: 'Ready' }).click())
    act(() => { vi.advanceTimersByTime(clock.seconds * 1000 - 500) })
    expect(screen.getByRole('timer')).toHaveTextContent('1')
    act(() => { vi.advanceTimersByTime(1000) })
    vi.useRealTimers()
    expect(screen.getByRole('heading', { name: 'Time’s up. What would you do?' })).toBeInTheDocument()
    expect(saved).toEqual([])
    await press(clock.options[0].text)
    expect(screen.getByText('Your call was the best call')).toBeInTheDocument()
    await waitFor(() => expect(saved).toEqual([{ moment_id: clock.id }]))
  }, 30_000)
})

describe('TRAK-998: safety', () => {
  it('know this: what to do, what to be careful of, and no answer to get wrong', async () => {
    const saved = backend(['phy141'])
    const { topic, rounds } = await open('phy14')
    const know = rounds[1] as RoundOf<'know'>
    await heading(know.title)
    expect(screen.getByText(know.action)).toBeInTheDocument()
    expect(screen.getByText(know.why)).toBeInTheDocument()
    expect(screen.getByText(topic.care!)).toBeInTheDocument()
    await press('I know this')
    await heading((rounds[2] as RoundOf<'know'>).title)
    await waitFor(() => expect(saved).toEqual([{ moment_id: know.id }]))
  }, 30_000)

  it('Ask for help is never saved', async () => {
    const saved = backend()
    const { rounds } = await open('att17')
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }, { timeout: 8000 }))
    for (const round of rounds.slice(0, 3)) {
      await heading((round as RoundOf<'know'>).title)
      await press('I know this')
    }
    await heading('Now try it')
    await press('Done')
    await screen.findByRole('heading', { name: 'Done' })
    expect(saved).toEqual([])
  }, 30_000)

  it('a topic that isn\'t there says so', async () => {
    backend()
    renderApp(path('tec99'))
    expect(await screen.findByText('This moment isn’t here.', {}, { timeout: 8000 })).toBeInTheDocument()
  }, 30_000)
})
