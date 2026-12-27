/**
 * TRAK-1000 (Play It Right, new content 5/12, index TRAK-995): the last three kinds of round. Find the spot: one of three
 * places on a small pitch, the run or the pass drawn, then why. Take a guess: a slider, locked in, then the real answer.
 * Beat your best: a minute counted from when it started, and their own best, never a loss. Footballers.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { loadCurriculum, topicById, type RoundOf } from '@/lib/library/curriculum'
import { numberPlaces } from '@/components/player/play-it-right/pitch'

let n = 0
function backend(played: string[] = [], best: Record<string, number> = {}) {
  const me = { id: `player-1000-${++n}` }
  signInAs(me)
  const saved: unknown[] = []
  const sent: { p_round_id: string; p_best: number }[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Bukayo Saka' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: '2009-06-22' }]),
    table('squad_players', [{ id: 'sq-1000', coach_user_id: 'coach-1000', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []),
    table('play_it_right_best', Object.entries(best).map(([round_id, b]) => ({ round_id, best: b }))),
    // As the database: the number is kept only when it beats the best; the best comes back.
    rpc('save_play_it_right_best', body => {
      const { p_round_id: id, p_best } = body as { p_round_id: string; p_best: number }
      sent.push({ p_round_id: id, p_best })
      return best[id] = Math.max(best[id] ?? 0, p_best)
    }),
    table('play_it_right_played', played.map(moment_id => ({ moment_id }))),
    http.post(`${SUPABASE_URL}/rest/v1/play_it_right_played`, async ({ request }) => {
      saved.push(await request.json())
      return new HttpResponse(null, { status: 201 })
    }),
  )
  return { saved, sent }
}

/** Opens a topic on a round: every round before it is played already. With only its practice left a topic is done and
 *  opens from the start again (TRAK-1017), so the round before a practice is answered here, on the way to it. */
async function openAt<T extends 'pitch' | 'guess' | 'do'>(id: string, type: T, best: Record<string, number> = {}) {
  const c = await loadCurriculum()
  const topic = topicById(c, id)!
  const at = topic.rounds.findIndex(r => r.type === type)
  const sent = backend(topic.rounds.slice(0, type === 'do' ? at - 1 : at).map(r => r.id), best)
  const path = `/player/development/play-it-right/topic/${id}/play`
  renderApp(path)
  if (type === 'do') {
    const before = topic.rounds[at - 1] as RoundOf<'call'>
    await heading(before.title)
    await press(before.options[0].text)
    await press('Next')
    await waitFor(() => expect(sent.saved).toHaveLength(1))
    sent.saved.length = 0
  }
  return { c, topic, path, ...sent, round: topic.rounds[at] as RoundOf<T> }
}
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const heading = (name: string) => screen.findByRole('heading', { name, level: 2 }, { timeout: 8000 })

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); cleanup(); localStorage.clear(); sessionStorage.clear() })

/** The run starts at `from`, points at the place and stops outside its ring, so the number in it stays readable. */
const expectRun = (from: readonly number[], spot: readonly number[]) => {
  const [x, y, toX, toY] = document.querySelector('[data-run]')!.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number)
  expect([x, y]).toEqual([...from])
  const left = Math.hypot(spot[0] - toX, spot[1] - toY), whole = Math.hypot(spot[0] - x, spot[1] - y)
  expect(left).toBeGreaterThan(6.4)
  expect(left).toBeLessThan(9)
  expect(Math.hypot(toX - x, toY - y) + left).toBeCloseTo(whole, 1)
}

describe('TRAK-1000: find the spot', () => {
  it('three places on the pitch; theirs and the best one say why, and the run is drawn from "you"', async () => {
    const { c, round, saved } = await openAt('tac05', 'pitch')
    await heading(round.title)
    const places = screen.getAllByRole('button', { name: /^[123]\. / })
    expect(places.map(b => b.getAttribute('aria-label')!.slice(3)).sort()).toEqual(round.options.map(o => o.text).sort())
    expect(document.querySelector('[data-run]')).toBeNull()
    expect(screen.queryByText(c.tacticalNote)).toBeNull()
    const number = places.find(b => b.getAttribute('aria-label')!.endsWith(round.options[1].text))!.getAttribute('aria-label')!.slice(0, 2)
    await press(new RegExp(round.options[1].text))
    const answers = within(screen.getByRole('list', { name: round.ask })).getAllByRole('listitem')
    expect(answers).toHaveLength(2)
    expect(answers[0]).toHaveTextContent('Your call')
    // The number ties the words to the place.
    expect(answers[0]).toHaveTextContent(`${number} ${round.options[1].text}`)
    expect(answers[0]).toHaveTextContent(round.options[1].why)
    expect(answers[1]).toHaveTextContent('The best call')
    expect(answers[1]).toHaveTextContent(round.options[0].why)
    expectRun(round.pitch.me, round.pitch.spots[1])
    expect(screen.queryByRole('button', { name: /^[123]\. / })).toBeNull()
    expect(screen.getByText(c.tacticalNote)).toBeInTheDocument()
    await waitFor(() => expect(saved).toEqual([{ moment_id: round.id }]))
    await press('Next')
  }, 30_000)

  it('where the ball goes is drawn from the ball', async () => {
    const { round } = await openAt('tac02', 'pitch')
    await heading(round.title)
    await press(new RegExp(round.options[0].text))
    expect(screen.getByText('Your call was the best call')).toBeInTheDocument()
    expectRun(round.pitch.ball, round.pitch.spots[0])
  }, 30_000)

  it('staying where you are draws no run', async () => {
    const { round } = await openAt('tac06', 'pitch')
    await heading(round.title)
    expect(round.pitch.spots[1]).toEqual(round.pitch.me)
    await press(new RegExp(round.options[1].text))
    expect(screen.getByRole('list', { name: round.ask })).toBeInTheDocument()
    expect(document.querySelector('[data-run]')).toBeNull()
  }, 30_000)

  it('no place\'s number covers a player, an opponent, "you", the ball or another number, on any of the 16 pitches', async () => {
    const c = await loadCurriculum()
    const rounds = c.topics.flatMap(t => t.rounds).filter((r): r is RoundOf<'pitch'> => r.type === 'pitch')
    expect(rounds).toHaveLength(16)
    const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
    for (const { id, pitch } of rounds) {
      const numbers = numberPlaces(pitch)
      numbers.forEach((n, i) => {
        for (const mark of [...pitch.opponents, ...pitch.mates, pitch.me]) expect(apart(n, mark), id).toBeGreaterThanOrEqual(5.4)
        expect(apart(n, pitch.ball), id).toBeGreaterThanOrEqual(4.3)
        for (const other of numbers.slice(i + 1)) expect(apart(n, other), id).toBeGreaterThanOrEqual(6)
        expect(n.every(v => v >= 3), id).toBe(true)
        expect(n[0] <= 97 && n[1] <= 77, id).toBe(true)
      })
    }
  })
})

describe('TRAK-1000: take a guess', () => {
  const slide = async (keys: string) => { screen.getByRole('slider').focus(); await userEvent.keyboard(keys) }

  // Lock it in goes, and the focus moves to the answer: a screen reader reads it there.
  it('a guess outside: the real answer, theirs, and why', async () => {
    const { round, saved } = await openAt('phy08', 'guess')
    await heading(round.title)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuenow', '4')
    await slide('{ArrowRight}{ArrowRight}')
    // The big number says it; a bubble as well would cover the slider's own words.
    expect(screen.queryByText(new RegExp(`^\\d+ ${round.unit}$`))).toBeNull()
    expect(screen.queryByText(/It is/)).toBeNull()
    await press('Lock it in')
    expect(document.activeElement).toHaveTextContent(`It is 8 to 10. ${round.why}`)
    expect(screen.getByText('Your guess: 6')).toBeInTheDocument()
    expect(screen.queryByRole('slider')).toBeNull()
    await waitFor(() => expect(saved).toEqual([{ moment_id: round.id }]))
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument()
  }, 30_000)

  it('any number of the answer is spot on; an answer of one number is said as one; the slider never opens on it', async () => {
    const c = await loadCurriculum()
    for (const r of c.topics.flatMap(t => t.rounds)) if (r.type === 'guess') expect(r.min < r.answer[0], r.id).toBe(true)
    await openAt('phy08', 'guess')
    await heading('How much?')
    await slide('{ArrowRight>5/}')
    await press('Lock it in')
    expect(document.activeElement).toHaveTextContent('Spot on.')
    cleanup()
    await openAt('phy11', 'guess')
    await heading('Days off')
    await press('Lock it in')
    expect(document.activeElement).toHaveTextContent('It is 1.')
  }, 40_000)
})

describe('TRAK-1000: beat your best', () => {
  const type = async (n: number) => {
    const box = screen.getByRole('spinbutton')
    await userEvent.clear(box); await userEvent.type(box, String(n)); fireEvent.blur(box)
  }

  it('the first number is theirs to beat; more is a new best; less is never a loss', async () => {
    const { round, saved, sent } = await openAt('tec05', 'do')
    await heading('Now try it')
    expect(screen.queryByText(/Your best/)).toBeNull()
    await press('I counted already')
    await heading('How many clean gates?')
    await type(20)
    expect(saved).toEqual([])
    await press('Save')
    expect(await screen.findByText('That’s your mark')).toBeInTheDocument()
    await waitFor(() => expect(saved).toEqual([{ moment_id: round.id }]))
    for (const [number, words] of [[24, 'New best'], [24, 'Level with your best'], [19, 'Your best is still 24']] as const) {
      await press('Go again')
      expect(await screen.findByText(/^Your best: 2[04]$/)).toBeInTheDocument()
      await press('I counted already')
      await type(number)
      await press('Save')
      expect(await screen.findByText(words)).toBeInTheDocument()
    }
    expect(sent.map(s => s.p_best)).toEqual([20, 24, 24, 19])
    expect(sent.every(s => s.p_round_id === round.id)).toBe(true)
    expect(saved).toHaveLength(1)
    await press('Done')
    await heading('Done')
  }, 40_000)

  it('the best comes from the account, as on another phone', async () => {
    await openAt('tec05', 'do', { tec059: 24, tec019: 60 })
    expect(await screen.findByText('Your best: 24', {}, { timeout: 8000 })).toBeInTheDocument()
  }, 30_000)

  it('a number that isn\'t saved says so, and tries again', async () => {
    const { sent } = await openAt('tec05', 'do')
    await heading('Now try it')
    server.use(http.post(`${SUPABASE_URL}/rest/v1/rpc/save_play_it_right_best`, () => new HttpResponse('{}', { status: 500 }), { once: true }))
    await press('I counted already')
    await type(12)
    await press('Save')
    expect(await screen.findByText('Your number wasn’t saved.')).toBeInTheDocument()
    await press('Try again')
    await waitFor(() => expect(screen.queryByText('Your number wasn’t saved.')).toBeNull())
    expect(sent).toEqual([{ p_round_id: 'tec059', p_best: 12 }])
  }, 30_000)

  it('the minute goes by the time it started: opened again half way, and over while the phone was locked', async () => {
    const { path } = await openAt('tec05', 'do')
    await heading('Now try it')
    const start = Date.now()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: start })
    act(() => screen.getByRole('button', { name: 'Start one minute' }).click())
    expect(screen.getByRole('timer')).toHaveTextContent('60')
    act(() => { vi.advanceTimersByTime(20_000) })
    expect(screen.getByRole('timer')).toHaveTextContent('40')
    // The page is loaded again, on another five seconds.
    cleanup()
    vi.setSystemTime(start + 25_000)
    renderApp(path)
    expect(await screen.findByRole('timer', {}, { timeout: 8000 })).toHaveTextContent('35')
    // Locked: no tick runs, the time does.
    vi.setSystemTime(start + 90_000)
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByRole('heading', { name: 'How many clean gates?', level: 2 })).toBeInTheDocument()
  }, 30_000)

  it('Stop ends the minute early, and an old minute is forgotten', async () => {
    const { path, topic } = await openAt('tec05', 'do')
    await heading('Now try it')
    await press('Start one minute')
    expect(screen.getByText('Count your clean gates')).toBeInTheDocument()
    await press('Stop')
    await heading('How many clean gates?')
    cleanup()
    // No minute to go back to, and all but the practice played: it opens from the start.
    renderApp(path)
    await heading((topic.rounds[0] as RoundOf<'clock'>).title)
  }, 30_000)

  it('a practice with nothing to count ends on Done, as before', async () => {
    await openAt('att03', 'do')
    await heading('Now try it')
    expect(screen.queryByRole('button', { name: 'Start one minute' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument()
  }, 30_000)
})
