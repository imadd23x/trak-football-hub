/**
 * TRAK-832 (IDP 22/27, index TRAK-810): joining a squad. The first Home in a squad opens its welcome and the coach's
 * three questions; Later leaves them on Home and in From your coach until answered; the answers go to send_reflection()
 * with no report day, and then nothing asks again. Test people are footballers (Greece, Euro 2004).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'

const season = (squad: string) => ({
  squad, squad_player_id: 'sq-832', coach_name: 'Otto Rehhagel', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: '2027-01-03', ends_on: '2027-06-27', shared_at: '2026-12-10T09:00:00Z', eval_every: '6w', eval_day: null,
  last_evaluation_on: null, time_zone: 'UTC', objectives: [], season_objectives: [],
})

let n = 0
function backend({ squad = 'U16', shared = true, idp = true, consent = false, tasks = [] as Record<string, unknown>[] } = {}) {
  const me = { id: `player-832-${++n}` }
  signInAs(me)
  const calls: Record<string, unknown>[] = []
  const answers: { report_day: string | null }[] = []
  const reads: string[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Angelos Basinas' }]),
    table('player_details', [{ current_club: null, age_group: squad }]),
    http.get(`${SUPABASE_URL}/rest/v1/squad_players`, ({ request }) => {
      if (new URL(request.url).searchParams.get('select')?.includes('player_reflections')) reads.push('joining')
      return HttpResponse.json([{ id: 'sq-832', coach_user_id: 'coach-832', age_group: squad,
      position: 'Midfielder', status: 'active', created_at: '2026-12-14T08:00:00Z', player_reflections: answers }])
    }),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []), table('report_for_family', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: consent, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'player_look', ...(idp ? ['idp'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => tasks), rpcRows('season_plan_for_player', shared ? [season(squad)] : []),
    http.get(`${SUPABASE_URL}/rest/v1/player_reflections`, () => HttpResponse.json(answers)),
    rpc('send_reflection', args => { calls.push(args); answers.push({ report_day: null }); return 'r-832' }),
  )
  return { me, calls, reads }
}

afterEach(() => { cleanup(); localStorage.clear() })

describe('TRAK-832: joining a squad', () => {
  // TRAK-833 (IDP 23/27): the coach's Remind on joining names the squad row; it rings the bell and opens the questions.
  it('the coach\'s Remind on joining rings the bell and opens the three questions', async () => {
    const user = userEvent.setup()
    backend({ tasks: [{ task_id: 't-833', title: 'About your game', source_type: 'reflection', source_id: 'sq-832', answer_kind: 'done',
      answered: false, outdated: false, updated: false, due_at: null, time_zone: 'UTC', coach_name: 'Otto Rehhagel', sent_at: new Date().toISOString() }] })
    renderApp('/player/home')
    await user.click(await screen.findByRole('button', { name: 'Later' }, { timeout: 8000 }))
    await user.click(await screen.findByRole('button', { name: /^Alerts/ }))
    const panel = await screen.findByRole('dialog', { name: 'Alerts' })
    expect(within(panel).getByText('About your game · 3 questions')).toBeInTheDocument()
    expect(within(panel).queryByText(/Your self-reflection/)).toBeNull()
    await user.click(within(panel).getByRole('button', { name: /^From Coach Otto Rehhagel, .*Show details$/ }))
    await user.click(within(panel).getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(window.location.search).toBe('?joining'))
    expect(await screen.findByRole('heading', { name: 'What are you best at?' })).toBeInTheDocument()
  })

  it('the first Home opens the welcome; Later leaves the questions on Home and in From Coach, and the welcome doesn\'t come back', async () => {
    const user = userEvent.setup()
    backend()
    renderApp('/player/home')
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to Crescent Park U16, Angelos' }, { timeout: 8000 })).toBeInTheDocument()
    expect(window.location.search).toBe('?joining&welcome')
    const questions = screen.getByRole('region', { name: 'Coach Otto Rehhagel wants to know' })
    expect(within(questions).getAllByRole('listitem').map(item => item.textContent))
      .toEqual(['1What are you best at?', '2What do you find hard, or stay away from?', '3What do you want to work on?'])
    await user.click(screen.getByRole('button', { name: 'Later' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))

    const ask = await screen.findByRole('region', { name: 'Tell Coach Otto Rehhagel about your game' })
    expect(ask).toHaveTextContent('3 questions')
    const waiting = await screen.findByRole('region', { name: /^From Coach Otto Rehhagel/ })
    expect(within(waiting).getByText('About your game')).toBeInTheDocument()
    expect(within(waiting).getByText('3 questions')).toBeInTheDocument()
    expect(within(waiting).getByRole('link', { name: 'Start: About your game' })).toHaveAttribute('href', '/player/home/self-reflection?joining')

    // Home again: the welcome was seen for this squad.
    cleanup()
    renderApp('/player/home')
    expect(await screen.findByRole('region', { name: 'Tell Coach Otto Rehhagel about your game' }, { timeout: 8000 })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/player/home')
  })

  it('Start asks the three questions, sends them with no report day, and then nothing asks again', async () => {
    const user = userEvent.setup()
    const { me, calls } = backend()
    localStorage.setItem(`trak:family-news-opened:${me.id}`, JSON.stringify({ [`${me.id}:welcome:sq-832`]: 1 }))
    renderApp('/player/home')
    const ask = await screen.findByRole('region', { name: 'Tell Coach Otto Rehhagel about your game' }, { timeout: 8000 })
    await user.click(within(ask).getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(window.location.search).toBe('?joining'))

    expect(await screen.findByRole('heading', { level: 1, name: 'What are you best at?' })).toBeInTheDocument()
    expect(screen.getByText('1 of 4')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Long passing' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'What do you find hard, or stay away from?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Going up for headers' }))
    await user.type(screen.getByLabelText('Why?'), 'Taller players')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'What do you want to work on?' })).toBeInTheDocument()
    expect(screen.getByText('This season')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Wins their headers/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Send it to Coach Otto Rehhagel' })).toBeInTheDocument()
    expect(screen.getByText('Best at')).toBeInTheDocument()
    expect(screen.queryByText(/reads this before your report/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Send to Coach Otto Rehhagel' }))
    await waitFor(() => expect(calls).toEqual([{ p_squad_player_id: 'sq-832', p_report_day: null, p_answers: {
      objectives: [], best: ['Long passing'], hard: ['Going up for headers'], next: { title: 'Wins their headers', band: 'physical' }, why: 'Taller players',
    } }]))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
    expect(await screen.findByRole('heading', { name: 'Your season' })).toBeInTheDocument()
    expect(screen.queryByText(/about your game/i)).toBeNull()

    // Answered: the questions' link goes Home.
    cleanup()
    renderApp('/player/home/self-reflection?joining')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'), { timeout: 8000 })
  })

  it('before the coach shares the plan, "your coach"; U12 and under answer with a parent and say where to play', async () => {
    const user = userEvent.setup()
    const { calls } = backend({ squad: 'U12', shared: false })
    renderApp('/player/home')
    const questions = await screen.findByRole('region', { name: 'Your coach wants to know' }, { timeout: 8000 })
    expect(within(questions).getAllByRole('listitem').at(-1)).toHaveTextContent('Where do you want to play next?')
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('With a parent · Select up to 3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Scoring goals' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Heading' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('radio', { name: 'Defender' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Send it to your coach' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send to your coach' }))
    await waitFor(() => expect(calls[0]).toEqual({ p_squad_player_id: 'sq-832', p_report_day: null,
      p_answers: { objectives: [], best: ['Scoring goals'], hard: ['Heading'], where: 'Defender' } }))
  })

  it('nothing with the idp switch off, or while consent is still needed', async () => {
    const { reads } = backend({ idp: false })
    renderApp('/player/home')
    expect(await screen.findByRole('heading', { name: 'Your season' }, { timeout: 8000 })).toBeInTheDocument()
    expect(reads).toEqual([])
    expect(window.location.pathname).toBe('/player/home')
    expect(screen.queryByText(/about your game/i)).toBeNull()
    cleanup()
    // The questions' page goes Home only once it knows there's nothing to ask.
    backend({ consent: true })
    renderApp('/player/home/self-reflection?joining')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'), { timeout: 8000 })
    expect(await screen.findByRole('heading', { name: 'Your season' })).toBeInTheDocument()
    expect(screen.queryByText(/about your game/i)).toBeNull()
  })
})
