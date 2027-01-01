/**
 * TRAK-832 (IDP 22/27, index TRAK-810): joining a squad. The first Home in a squad opens its welcome and the coach's
 * three questions; Later leaves them on Home until answered (TRAK-1049); the answers go to send_reflection()
 * with no report day, and then nothing asks again. Test people are footballers (Greece, Euro 2004).
 */
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { format } from 'date-fns'
import { delay, http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { focusTrainings } from '@/lib/check-in'
import { forgetJoining, keepTried, keptTried } from '@/lib/joining-kept'
import { ANSWERS, nextChoices } from '@/lib/self-reflection'
import { MORE_SKILLS } from '@/lib/skill-search'
import { objectiveKey } from '@/lib/objective-words'
import { momentOf } from '@/lib/match-moments'
import { showLanguage } from '@/lib/i18n'
import { POSITIONS } from '@/lib/positions'
import en from '@/locales/en/reflection.json'
import el from '@/locales/el/reflection.json'
import elMoments from '@/locales/el/moments.json'
import elObjectives from '@/locales/el/objectives.json'
import enObjectives from '@/locales/en/objectives.json'
import elSeasonPlan from '@/locales/el/seasonPlan.json'

vi.mock('@/lib/match-moments', async original => {
  const real = await original<typeof import('@/lib/match-moments')>()
  return { ...real, momentOf: vi.fn(real.momentOf) }
})

const season = (squad: string, objectives: Record<string, unknown>[] = []) => ({
  squad, squad_player_id: 'sq-832', coach_name: 'Otto Rehhagel', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: '2027-01-03', ends_on: '2027-06-27', shared_at: '2026-12-10T09:00:00Z', eval_every: '6w', eval_day: null,
  last_evaluation_on: null, time_zone: 'UTC', objectives, season_objectives: [],
})

let n = 0
function backend({ squad = 'U16', shared = true, idp = true, consent = false, position = 'Midfielder' as string | null, tasks = [] as Record<string, unknown>[],
  badges = false, slowTasks = false, events = [] as Record<string, unknown>[], sent = undefined as { next_title: string | null; sent_at?: string } | undefined,
  objectives = [] as Record<string, unknown>[] } = {}) {
  const me = { id: `player-832-${++n}` }
  signInAs(me)
  const calls: Record<string, unknown>[] = []
  // `sent`: they answered on joining before this visit.
  const answers: { report_day: string | null; next_title?: string | null; sent_at?: string }[] = sent ? [{ report_day: null, sent_at: '2026-12-14T09:00:00Z', ...sent }] : []
  const reads: string[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Angelos Basinas' }]),
    table('player_details', [{ current_club: null, age_group: squad }]),
    http.get(`${SUPABASE_URL}/rest/v1/squad_players`, ({ request }) => {
      if (new URL(request.url).searchParams.get('select')?.includes('player_reflections')) reads.push('joining')
      return HttpResponse.json([{ id: 'sq-832', coach_user_id: 'coach-832', age_group: squad,
      position, status: 'active', created_at: '2026-12-14T08:00:00Z', player_reflections: answers }])
    }),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('play_it_right_played', []), table('play_it_right_best', []),
    // Unanswered, these are asked again for seven seconds, and Home waits for them.
    table('player_homework', []), table('game_lineup_for_players', []), rpc('my_locked_reports', () => []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []), table('report_for_family', []),
    rpcRows('child_events', events), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: consent, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(idp ? ['idp'] : []), ...(badges ? ['badges'] : [])].includes(p_feature as string)),
    // First match was earned before they joined; "In your words" comes with their answers (TRAK-1047).
    rpc('my_badge_counts', () => ({ about: answers.length, task1: 0, apps: 1, starts: 0, goals: 0, assists: 0, hat: 0, above: 0, homeaway: 0, tr: 0,
      fullmonth: 0, ever: 0, met: 0, hw: 0, hwweek: 0, hwall: 0, looks: 0, early: 0, picks: 0, always: 0, bday: 0, opener: 0, moved: 0, pos: 0,
      moct: 0, mnov: 0, mdec: 0, met_objectives: [] })),
    rpc('my_month_challenges', () => ({})),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/my_tasks`, async () => { if (slowTasks && answers.length) await delay(400); return HttpResponse.json(tasks) }), rpcRows('season_plan_for_player', shared ? [season(squad, objectives)] : []),
    http.get(`${SUPABASE_URL}/rest/v1/player_reflections`, () => HttpResponse.json(answers)),
    // As the database does it: one set on joining, any other is refused (player_reflections_once).
    http.post(`${SUPABASE_URL}/rest/v1/rpc/send_reflection`, async ({ request }) => {
      if (answers.length) return HttpResponse.json({ code: '23505', message: 'duplicate key value violates unique constraint "player_reflections_once"' }, { status: 409 })
      const answer: (typeof answers)[number] = { report_day: null, sent_at: new Date().toISOString() }
      answers.push(answer)
      const call = await request.json() as { p_answers: { next?: { title: string } } }
      answer.next_title = call.p_answers.next?.title ?? null
      calls.push(call)
      return HttpResponse.json('r-832')
    }),
  )
  return { me, calls, reads, saved: answers }
}

afterEach(() => { cleanup(); localStorage.clear() })

const question = (name: string) => screen.getByRole('heading', { name })
const reasonBox = (name: string) => within(screen.getByRole('group', { name: 'What makes it tricky? (optional)' })).getByRole('checkbox', { name })
const continueButton = () => screen.getByRole('button', { name: 'Continue' })
/** The answers on "Ready to share?", as "My strengths: Long passing". */
const answers = () => screen.getAllByRole('button', { name: /^Edit: / }).map(pencil => [...pencil.closest('li')!.querySelectorAll('p')].map(p => p.textContent).join(': '))

describe('TRAK-832: joining a squad', () => {
  // TRAK-833 (IDP 23/27): the coach's Remind on joining names the squad row; it rings the bell and opens the questions.
  it('the coach\'s Remind on joining rings the bell and opens the three questions', async () => {
    const user = userEvent.setup()
    backend({ tasks: [{ task_id: 't-833', title: 'About your game', source_type: 'reflection', source_id: 'sq-832', answer_kind: 'done',
      answered: false, outdated: false, updated: false, due_at: null, time_zone: 'UTC', coach_name: 'Otto Rehhagel', sent_at: new Date().toISOString() }] })
    renderApp('/player/home')
    await user.click(await screen.findByRole('button', { name: 'Maybe later' }, { timeout: 8000 }))
    await user.click(await screen.findByRole('button', { name: /^Alerts/ }))
    const panel = await screen.findByRole('dialog', { name: 'Alerts' })
    expect(within(panel).getByText('About your game, 3 questions')).toBeInTheDocument()
    expect(within(panel).queryByText(/Your self-reflection/)).toBeNull()
    await user.click(within(panel).getByRole('button', { name: /^From Coach Otto Rehhagel, .*Show details$/ }))
    await user.click(within(panel).getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(window.location.search).toBe('?joining'))
    expect(await screen.findByRole('heading', { name: 'What are you best at?' })).toBeInTheDocument()
  })

  it('the first Home opens the welcome; Maybe later leaves the questions on Home, asked once, and the welcome doesn\'t come back', async () => {
    const user = userEvent.setup()
    backend()
    renderApp('/player/home')
    expect(await screen.findByRole('heading', { name: 'Welcome to the squad, Angelos.' }, { timeout: 8000 })).toHaveFocus()
    expect(window.location.search).toBe('?joining&welcome')
    // TRAK-1050: what Trak is for, and not the questions.
    expect(await screen.findByText('Crescent Park, U16')).toBeInTheDocument()
    expect(screen.getByText(/^Answer three questions/)).toHaveTextContent('Answer three questions for Coach Otto Rehhagel. Get one move to try at your next training.')
    expect(screen.queryByText('What are you best at?')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Maybe later' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))

    const ask = await screen.findByRole('region', { name: 'Finish setting up' })
    expect(ask).toHaveTextContent(/^Finish setting upFind my focus$/)
    expect(screen.getByText('Nothing sent to Coach Otto Rehhagel yet.')).toBeInTheDocument()
    // TRAK-1049: once. No row of it under From Coach, which has nothing else to show.
    expect(await screen.findByRole('heading', { name: 'Your season' })).toBeInTheDocument()
    expect(screen.queryByText('About your game')).toBeNull()
    expect(screen.queryByRole('region', { name: /^From Coach/ })).toBeNull()

    // Home again: the welcome was seen for this squad.
    cleanup()
    renderApp('/player/home')
    expect(await screen.findByRole('region', { name: 'Finish setting up' }, { timeout: 8000 })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/player/home')
  })

  it('Find my focus asks the three questions, sends them with no report day, and then nothing asks again', async () => {
    const user = userEvent.setup()
    const { me, calls } = backend()
    localStorage.setItem(`trak:family-news-opened:${me.id}`, JSON.stringify({ [`${me.id}:welcome:sq-832`]: 1 }))
    renderApp('/player/home')
    const ask = await screen.findByRole('region', { name: 'Finish setting up' }, { timeout: 8000 })
    await user.click(within(ask).getByRole('button', { name: 'Find my focus' }))
    await waitFor(() => expect(window.location.search).toBe('?joining'))

    expect(await screen.findByRole('heading', { name: 'What are you best at?' })).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Question 1 of 3')
    expect(continueButton()).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Long passing' }))
    await user.click(continueButton())
    expect(question('What feels tricky?')).toHaveFocus()
    expect(screen.getByText('Only you and Coach Otto Rehhagel will see your answers.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /What makes it tricky/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'More skills' }))
    await user.click(screen.getByRole('radio', { name: 'Going up for headers' }))
    await user.click(reasonBox('My timing'))
    await user.click(continueButton())
    expect(question('What do you want to work on?')).toBeInTheDocument()
    // The mockup's words for an idea; what is sent is the ready-made objective's own title.
    await user.click(screen.getByRole('radio', { name: 'Read the flight of a cross' }))
    await user.click(continueButton())
    await user.click(continueButton()) // its match moment, left unanswered

    expect(question('Ready to share?')).toHaveFocus()
    expect(screen.getByText('My strengths')).toBeInTheDocument()
    expect(screen.queryByText(/reads this before your report/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Send to Coach Otto Rehhagel' }))
    await waitFor(() => expect(calls).toEqual([{ p_squad_player_id: 'sq-832', p_report_day: null, p_answers: {
      objectives: [], best: ['Long passing'], hard: ['Going up for headers'], next: { title: 'Wins their headers', band: 'physical' }, why: 'My timing',
    } }]))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
    expect(await screen.findByRole('heading', { name: 'Your season' })).toBeInTheDocument()
    expect(screen.queryByText('Finish setting up')).toBeNull()

    // Answered: the questions' link goes Home.
    cleanup()
    renderApp('/player/home/self-reflection?joining')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'), { timeout: 8000 })
  })

  it('before the coach shares the plan, "your coach"; U12 and under answer with a parent and say where to play', async () => {
    const user = userEvent.setup()
    const { calls } = backend({ squad: 'U12', shared: false })
    renderApp('/player/home')
    // TRAK-1050: they choose a position and not a move, so the welcome promises none.
    expect(await screen.findByText(/^Answer three questions/, {}, { timeout: 8000 })).toHaveTextContent(/^Answer three questions for your coach\.$/)
    await user.click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('With a parent, question 1 of 3')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Scoring goals' }))
    await user.click(continueButton())
    // A parent answers with them, so the screen doesn't say that only the coach sees it; and no why.
    expect(screen.queryByText(/will see your answers/)).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Heading' }))
    expect(screen.queryByRole('group', { name: /What makes it tricky/ })).toBeNull()
    await user.click(continueButton())
    expect(question('Where do you want to play next?')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Defender' }))
    await user.click(continueButton())
    expect(question('Ready to share?')).toBeInTheDocument()
    expect(screen.getByText('Edit anything before you send.')).toBeInTheDocument()
    expect(answers()).toEqual(['My strengths: Scoring goals', 'What feels tricky: Heading', 'Next time: Defender'])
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
    expect(screen.queryByText('Finish setting up')).toBeNull()
    cleanup()
    // The questions' page goes Home only once it knows there's nothing to ask.
    backend({ consent: true })
    renderApp('/player/home/self-reflection?joining')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'), { timeout: 8000 })
    expect(await screen.findByRole('heading', { name: 'Your season' })).toBeInTheDocument()
    expect(screen.queryByText('Finish setting up')).toBeNull()
  })
})

describe('TRAK-1045: the three questions in the new look', () => {
  const open = async (setup: Parameters<typeof backend>[0] = {}) => {
    const user = userEvent.setup()
    const { calls, saved } = backend(setup)
    renderApp('/player/home/self-reflection?joining')
    await screen.findByRole('heading', { name: 'What are you best at?' }, { timeout: 8000 })
    return { user, calls, saved }
  }
  const picks = (role: 'checkbox' | 'radio') => screen.getAllByRole(role).map(pick => pick.closest('label')!.textContent)

  it('six answers first and the rest behind More skills; a picked one stays when they fold', async () => {
    const { user } = await open()
    expect(picks('checkbox')).toEqual(['Playing forward', 'Long passing', 'Reading the game', 'Receiving under pressure', 'Tackling', 'Dribbling at a defender'])
    await user.click(screen.getByRole('button', { name: 'More skills' }))
    expect(picks('checkbox')).toHaveLength(ANSWERS.length)
    await user.click(screen.getByRole('checkbox', { name: 'Shooting' }))
    await user.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(picks('checkbox')).toHaveLength(7)
    expect(screen.getByRole('checkbox', { name: 'Shooting' })).toBeChecked()
  })

  it('up to three strengths, counted; the fourth is off until one is taken back', async () => {
    const { user } = await open()
    expect(screen.getByText('0 of 3')).toBeInTheDocument()
    for (const name of ['Playing forward', 'Long passing', 'Tackling']) await user.click(screen.getByRole('checkbox', { name }))
    expect(screen.getByText('3 of 3')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Reading the game' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add my own' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: 'Tackling' }))
    expect(screen.getByRole('checkbox', { name: 'Reading the game' })).toBeEnabled()
  })

  it('one tricky thing, never a strength; still six to choose from', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('checkbox', { name: 'Long passing' }))
    await user.click(continueButton())
    expect(picks('radio')).toHaveLength(6)
    await user.click(screen.getByRole('button', { name: 'More skills' }))
    expect(screen.queryByRole('radio', { name: 'Long passing' })).toBeNull()
    await user.click(screen.getByRole('radio', { name: '1v1 defending' }))
    await user.click(screen.getByRole('radio', { name: 'Talking on the pitch' }))
    expect(screen.getByRole('radio', { name: '1v1 defending' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Talking on the pitch' })).toBeChecked()
  })

  it('a tricky thing that becomes a strength has to be answered again, and so has the idea it brought', async () => {
    const { user, calls } = await open()
    await user.click(screen.getByRole('checkbox', { name: 'Long passing' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Reading the game' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Scan before receiving' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('checkbox', { name: 'Long passing' })).toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Reading the game' }))
    await user.click(continueButton())
    expect(continueButton()).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Talking on the pitch' }))
    await user.click(continueButton())
    expect(continueButton()).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Keep the back line together' }))
    await user.click(continueButton())
    await user.click(continueButton()) // its match moment, left unanswered
    await user.click(screen.getByRole('button', { name: 'Send to Coach Otto Rehhagel' }))
    await waitFor(() => expect(calls[0]?.p_answers).toEqual({ objectives: [], best: ['Long passing', 'Reading the game'], hard: ['Talking on the pitch'],
      next: { title: 'Holds the line together', band: 'tactical' } }))
  })

  // TRAK-1056: Add my own is a search. What is typed is never added, kept or sent.
  it('Add my own adds a football skill and nothing else, on both questions; one already a strength is not offered again', async () => {
    const { user, calls } = await open()
    const search = async (typed: string) => {
      if (!screen.queryByLabelText('Add a skill')) await user.click(screen.getByRole('button', { name: 'Add my own' }))
      await user.clear(screen.getByLabelText('Add a skill'))
      await user.type(screen.getByLabelText('Add a skill'), typed)
    }
    await search('wijthne{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('No skill found. Try another word.')
    expect(screen.queryAllByRole('checkbox', { checked: true })).toEqual([])
    expect(continueButton()).toBeDisabled()
    await search('thorw ins')
    await user.click(screen.getByRole('button', { name: 'Throw-ins' }))
    expect(screen.getByRole('checkbox', { name: 'Throw-ins' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Throw-ins' })).toHaveFocus()
    expect(screen.queryByLabelText('Add a skill')).toBeNull()
    await user.click(continueButton())

    await search('throw-ins{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('You already picked that.')
    expect(continueButton()).toBeDisabled()
    // With more than one found, Go moves to them; with one, it adds it. A skill the question lists already is that one.
    await search('pass{Enter}')
    expect(screen.getByRole('button', { name: 'Long passing' })).toHaveFocus()
    expect(continueButton()).toBeDisabled()
    await search('tackling{Enter}')
    expect(screen.getByRole('radio', { name: 'Tackling' })).toBeChecked()
    await user.click(continueButton())
    expect(screen.getByRole('radio', { name: 'Step in to win it back' })).toHaveAccessibleDescription('From your answer: Tackling')
    expect(screen.getByRole('radio', { name: 'Win it back in midfield' })).toHaveAccessibleDescription('For midfielders')
    await user.click(screen.getByRole('radio', { name: 'Step in to win it back' }))
    // Back and on again, what was added is still there.
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('checkbox', { name: 'Throw-ins' })).toBeChecked()
    for (let i = 0; i < 4; i++) await user.click(continueButton()) // the last is the match moment
    await user.click(screen.getByRole('button', { name: 'Send to Coach Otto Rehhagel' }))
    await waitFor(() => expect(calls[0]?.p_answers).toEqual({ objectives: [], best: ['Throw-ins'], hard: ['Tackling'],
      next: { title: 'Steps in to win it the moment we lose it', band: 'tactical' } }))
  })

  it('what makes it tricky: one reason or none, tapped, never typed; another tricky thing asks again', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('checkbox', { name: 'Long passing' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Reading the game' }))
    const reasons = within(screen.getByRole('group', { name: 'What makes it tricky? (optional)' }))
    expect(reasons.getAllByRole('checkbox').map(reason => reason.closest('label')!.textContent)).toEqual(['My timing', 'I’m not sure how to do it', 'I’m not sure when to do it',
      'I haven’t practiced it much', 'I worry about making a mistake', 'I’m not comfortable doing it', 'It’s harder in a match than in training'])
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(continueButton()).toBeEnabled()
    await user.click(reasonBox('My timing'))
    await user.click(reasonBox('I worry about making a mistake'))
    expect(reasons.getAllByRole('checkbox', { checked: true })).toEqual([reasonBox('I worry about making a mistake')])
    await user.click(reasonBox('I worry about making a mistake'))
    expect(reasons.queryAllByRole('checkbox', { checked: true })).toEqual([])
    await user.click(reasonBox('My timing'))
    await user.click(screen.getByRole('radio', { name: 'Talking on the pitch' }))
    expect(within(screen.getByRole('group', { name: 'What makes it tricky? (optional)' })).queryAllByRole('checkbox', { checked: true })).toEqual([])
    expect(continueButton()).toBeEnabled()
  })

  it('no position from the coach: asks where they play before question 3, only to choose the ideas', async () => {
    const { user, calls } = await open({ position: null })
    await user.click(screen.getByRole('checkbox', { name: 'Long passing' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Using my weaker foot' }))
    await user.click(continueButton())
    expect(question('Where do you play?')).toHaveFocus()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Question 3 of 3')
    expect(screen.getAllByRole('radio').map(radio => radio.textContent)).toEqual(['Goalkeeper', 'Defender', 'Midfielder', 'Attacker'])
    expect(continueButton()).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Goalkeeper' }))
    await user.click(continueButton())
    expect(question('What do you want to work on?')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Play out from the back' })).toHaveAccessibleDescription('For goalkeepers')
    expect(screen.queryByRole('radio', { name: 'Win it back in midfield' })).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Play out from the back' }))

    // Back asks it again with the answer kept; another position brings other ideas, so one is chosen again.
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('radio', { name: 'Goalkeeper' })).toBeChecked()
    await user.click(continueButton())
    expect(screen.getByRole('radio', { name: 'Play out from the back' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('radio', { name: 'Attacker' }))
    await user.click(continueButton())
    expect(continueButton()).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Press the centre backs' }))
    await user.click(continueButton())
    await user.click(continueButton()) // its match moment, left unanswered
    await user.click(screen.getByRole('button', { name: 'Send to Coach Otto Rehhagel' }))
    // The position isn't sent: the coach sets it.
    await waitFor(() => expect(calls[0]?.p_answers).toEqual({ objectives: [], best: ['Long passing'], hard: ['Using my weaker foot'],
      next: { title: 'Presses their centre backs first', band: 'tactical' } }))
  })

  it('U12 and under are never asked where they play', async () => {
    const { user } = await open({ squad: 'U12', position: null })
    await user.click(screen.getByRole('checkbox', { name: 'Scoring goals' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Heading' }))
    await user.click(continueButton())
    expect(question('Where do you want to play next?')).toBeInTheDocument()
  })

  it('Later goes Home from any question', async () => {
    const user = userEvent.setup()
    const { me } = backend()
    // Home doesn't open the welcome again.
    localStorage.setItem(`trak:family-news-opened:${me.id}`, JSON.stringify({ [`${me.id}:welcome:sq-832`]: 1 }))
    renderApp('/player/home/self-reflection?joining')
    await screen.findByRole('heading', { name: 'What are you best at?' }, { timeout: 8000 })
    await user.click(screen.getByRole('button', { name: 'Later' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
    expect(await screen.findByRole('region', { name: 'Finish setting up' })).toBeInTheDocument()
  })

  // TRAK-1046 (Player onboarding 2/11): the player checks the answers before they go.
  const toMoment = async (setup: Parameters<typeof backend>[0] = {}) => {
    const { user, calls, saved } = await open(setup)
    await user.click(screen.getByRole('checkbox', { name: 'Long passing' }))
    await user.click(screen.getByRole('checkbox', { name: 'Tackling' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Reading the game' }))
    await user.click(reasonBox('My timing'))
    await user.click(continueButton())
    if (setup.position === null) {
      await user.click(screen.getByRole('radio', { name: 'Midfielder' }))
      await user.click(continueButton())
    }
    await user.click(screen.getByRole('radio', { name: 'Scan before receiving' }))
    await user.click(continueButton())
    const edit = (what: string) => user.click(screen.getByRole('button', { name: `Edit: ${what}` }))
    const press = (name: string) => user.click(screen.getByRole('button', { name }))
    return { user, calls, saved, edit, press }
  }
  const ready = async (setup: Parameters<typeof backend>[0] = {}) => {
    const all = await toMoment(setup)
    await all.press('Continue') // its match moment, left unanswered
    expect(question('Ready to share?')).toHaveFocus()
    return all
  }
  const READY = ['My strengths: Long passing, Tackling', 'What feels tricky: Reading the game: My timing', 'My first focus: Scan before receiving']
  const SEND = 'Send to Coach Otto Rehhagel'
  const sentReady = { objectives: [], best: ['Long passing', 'Tackling'], hard: ['Reading the game'], why: 'My timing',
    next: { title: 'Scans before receiving', band: 'tactical' } }

  it('Ready to share: the player and the three answers; each pencil opens its question and Done comes back', async () => {
    const { user, edit, press } = await ready()
    expect(screen.getByText('Only you and Coach Otto Rehhagel can read these answers. Edit anything before you send.')).toBeInTheDocument()
    expect(screen.getByText('Angelos Basinas')).toBeInTheDocument()
    expect(screen.getByText('Midfielder, Crescent Park U16')).toBeInTheDocument()
    expect(answers()).toEqual(READY)

    await edit('My strengths')
    expect(question('What are you best at?')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'Tackling' }))
    await press('Done')
    expect(question('Ready to share?')).toHaveFocus()
    expect(answers()).toEqual(['My strengths: Long passing', ...READY.slice(1)])

    await edit('What feels tricky')
    expect(screen.getByRole('radio', { name: 'Reading the game' })).toBeChecked()
    await user.click(reasonBox('My timing'))
    await press('Done')
    await edit('My first focus')
    expect(screen.getByRole('radio', { name: 'Scan before receiving' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Win it back in midfield' }))
    await press('Done')
    expect(answers()).toEqual(['My strengths: Long passing', 'What feels tricky: Reading the game', 'My first focus: Win it back in midfield'])
  })

  it('an edit that empties a later answer asks that question again before Send', async () => {
    const { user, calls, edit, press } = await ready({ position: null })
    // The position they gave themselves isn't the coach's, so it isn't shown.
    expect(screen.getByText('Crescent Park U16')).toBeInTheDocument()
    // Another tricky thing brings other ideas. Where they play was answered, so it isn't asked again.
    await edit('What feels tricky')
    await user.click(screen.getByRole('radio', { name: 'Talking on the pitch' }))
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull()
    await press('Continue')
    expect(question('What do you want to work on?')).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Keep the back line together' }))
    await press('Done')
    expect(answers()).toEqual([READY[0], 'What feels tricky: Talking on the pitch', 'My first focus: Keep the back line together'])

    // The tricky thing becomes a strength: both later answers are asked again.
    await edit('My strengths')
    await press('More skills')
    await user.click(screen.getByRole('checkbox', { name: 'Talking on the pitch' }))
    await press('Continue')
    expect(question('What feels tricky?')).toHaveFocus()
    await user.click(screen.getByRole('radio', { name: 'Reading the game' }))
    await press('Continue')
    await user.click(screen.getByRole('radio', { name: 'Scan before receiving' }))
    await press('Done')
    await press(SEND)
    await waitFor(() => expect(calls.map(call => call.p_answers)).toEqual([{ objectives: [], best: ['Long passing', 'Tackling', 'Talking on the pitch'],
      hard: ['Reading the game'], next: sentReady.next }]))
  })

  it('Back from an edit leaves the answers as they were, also one question further on', async () => {
    const { user, edit, press } = await ready()
    await edit('My strengths')
    await user.click(screen.getByRole('checkbox', { name: 'Reading the game' })) // the tricky thing
    await press('Back')
    expect(answers()).toEqual(READY)
    await edit('What feels tricky')
    await user.click(screen.getByRole('radio', { name: 'Receiving under pressure' }))
    await press('Continue')
    await press('Back')
    expect(screen.getByRole('radio', { name: 'Receiving under pressure' })).toBeChecked()
    await press('Back')
    expect(answers()).toEqual(READY)
    // With nothing being edited, Back is the match moment, then the question before.
    await press('Back')
    await press('Back')
    expect(question('What do you want to work on?')).toBeInTheDocument()
    expect(continueButton()).toBeEnabled()
  })

  it('a failed send keeps the answers and says so above the button; sending again works', async () => {
    const { calls, edit, press } = await ready()
    const down = () => server.use(http.post(`${SUPABASE_URL}/rest/v1/rpc/send_reflection`, () => HttpResponse.json({ code: 'XX000', message: 'down' }, { status: 500 }), { once: true }))
    down()
    await press(SEND)
    expect(await screen.findByRole('alert')).toHaveTextContent('Your answers didn’t send. Try again.')
    expect(screen.queryByText(/Your self-reflection didn't send/)).toBeNull()
    expect(answers()).toEqual(READY)
    // It doesn't follow the player to a question, by a pencil or by Back.
    await edit('My strengths')
    expect(screen.queryByRole('alert')).toBeNull()
    await press('Done')
    down()
    await press(SEND)
    await screen.findByRole('alert')
    await press('Back')
    expect(screen.queryByRole('alert')).toBeNull()
    await press('Continue')
    await press(SEND)
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
    expect(calls.map(call => call.p_answers)).toEqual([sentReady])
  })

  it.each([['two quick taps on Send save one set', false], ['a set already sent from another phone counts as sent', true]])('%s', async (_, elsewhere) => {
    const { calls, saved } = await ready()
    if (elsewhere) saved.push({ report_day: null })
    const send = screen.getByRole('button', { name: SEND })
    act(() => { send.click(); send.click() })
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
    expect(await screen.findByText('Answers sent to Coach Otto Rehhagel')).toBeInTheDocument()
    expect(screen.queryByText(/didn.t send/)).toBeNull()
    expect(calls).toHaveLength(elsewhere ? 0 : 1)
    expect(saved).toHaveLength(1)
  })

  // TRAK-1048 (Player onboarding 4/11): the chosen idea as one moment in a match, only for the player.
  const GOOD = 'Before the ball arrives', OTHER = 'After my first touch', PRIVATE = 'Your match decision stays private.'
  const choices = () => within(screen.getByRole('list', { name: /When do you look behind you/ })).getAllByRole('button').map(choice => choice.textContent!.slice(1)).sort()

  it('the match moment: the chosen idea\'s own question and two choices; both answers say why; nothing of it is sent', async () => {
    const { calls, press } = await toMoment()
    expect(question('Scan before receiving')).toHaveFocus()
    expect(screen.getByText('Match moment, just for you')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Football pitch. You wear orange, your team wears white and the other team wears green.' })).toBeInTheDocument()
    expect(screen.getByText('A teammate is about to pass to you. When do you look behind you?')).toBeInTheDocument()
    expect(choices()).toEqual([OTHER, GOOD])
    expect(continueButton()).toBeEnabled()

    const why = 'A quick look over your shoulder gives you time to see pressure and plan your first touch.'
    await press(OTHER)
    expect(screen.getByRole('group', { name: 'Another option to try' })).toHaveFocus()
    expect(screen.getByRole('group', { name: 'Another option to try' })).toHaveAccessibleDescription(why)
    expect(screen.getByText(`You chose “${OTHER}”`)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: GOOD })).toBeNull()

    await press('Try again')
    expect(question('Scan before receiving')).toHaveFocus()
    expect(choices()).toEqual([OTHER, GOOD])
    await press(GOOD)
    expect(screen.getByRole('group', { name: 'Nice read.' })).toHaveAccessibleDescription(why)

    await press('Continue')
    expect(question('Ready to share?')).toHaveFocus()
    expect(screen.getByText(PRIVATE)).toBeInTheDocument()
    expect(answers()).toEqual(READY)
    // Back shows it as they left it.
    await press('Back')
    expect(question('Scan before receiving')).toHaveFocus()
    expect(screen.getByRole('group', { name: 'Nice read.' })).toBeInTheDocument()
    await press('Continue')
    await press(SEND)
    await waitFor(() => expect(calls).toEqual([{ p_squad_player_id: 'sq-832', p_report_day: null, p_answers: sentReady }]))
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Before the ball|decision|moment/i)
  })

  it('the match moment is answered with the keyboard, or left; left, the last look says nothing of it', async () => {
    const { user, press } = await toMoment()
    await press('Continue')
    expect(screen.queryByText(PRIVATE)).toBeNull()
    await press('Back')
    // From the title: the first choice, then the second.
    await user.tab()
    const first = document.activeElement!.textContent!.slice(1)
    await user.tab()
    expect([first, document.activeElement!.textContent!.slice(1)].sort()).toEqual([OTHER, GOOD])
    await user.keyboard('{Enter}')
    expect(screen.getByRole('group')).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
  })

  it('another idea has its own match moment, not answered yet; Back from the edit keeps the first one\'s', async () => {
    const { user, edit, press } = await toMoment()
    await press(GOOD)
    await press('Continue')
    // Back from an edit that emptied the idea: the last look again, with the decision.
    await edit('What feels tricky')
    await user.click(screen.getByRole('radio', { name: 'Talking on the pitch' }))
    await press('Back')
    expect(question('Ready to share?')).toBeInTheDocument()
    expect(screen.getByText(PRIVATE)).toBeInTheDocument()

    await edit('My first focus')
    await user.click(screen.getByRole('radio', { name: 'Win it back in midfield' }))
    await press('Done')
    expect(question('Ready to share?')).toBeInTheDocument()
    expect(screen.queryByText(PRIVATE)).toBeNull()
    await press('Back')
    expect(question('Win it back in midfield')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close down the ball' })).toBeInTheDocument()
  })

  it('an idea with no match moment goes from question 3 to the last look', async () => {
    const real = vi.mocked(momentOf).getMockImplementation()!
    vi.mocked(momentOf).mockReturnValue(undefined)
    try {
      const { press } = await toMoment()
      expect(question('Ready to share?')).toHaveFocus()
      await press('Back')
      expect(question('What do you want to work on?')).toBeInTheDocument()
    } finally { vi.mocked(momentOf).mockImplementation(real) }
  })

  it('with no coach\'s name on file it says your coach', async () => {
    const user = userEvent.setup()
    backend({ shared: false })
    renderApp('/player/home/self-reflection?joining')
    await user.click(await screen.findByRole('checkbox', { name: 'Long passing' }, { timeout: 8000 }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Reading the game' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Scan before receiving' }))
    await user.click(continueButton())
    await user.click(continueButton()) // its match moment, left unanswered
    expect(screen.getByText('Only you and your coach can read these answers. Edit anything before you send.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send to your coach' })).toBeEnabled()
  })

  it('every idea a player can be shown has its words, in both languages', () => {
    const shown = new Set([...POSITIONS.map(p => p.value), null].flatMap(position => [...ANSWERS, ...MORE_SKILLS].flatMap(answer =>
      nextChoices([answer], position, []).map(choice => `i_${objectiveKey(choice.title)}`))))
    expect([...shown].filter(key => !(key in en) || !(key in el))).toEqual([])
    // And none that nobody can be shown.
    expect(Object.keys(en).filter(key => key.startsWith('i_') && !shown.has(key))).toEqual([])
  })
})

describe('TRAK-1047: the Kick-off badge comes after sending', { timeout: 20_000 }, () => {
  const SENT = 'Answers sent to Coach Otto Rehhagel'
  /** From the questions' link to a tap on Send. */
  const sendAll = async (setup: Parameters<typeof backend>[0] = {}, before?: (id: string) => void) => {
    const user = userEvent.setup()
    const all = backend({ badges: true, ...setup })
    before?.(all.me.id)
    renderApp('/player/home/self-reflection?joining')
    await user.click(await screen.findByRole('checkbox', { name: 'Long passing' }, { timeout: 8000 }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Reading the game' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Scan before receiving' }))
    await user.click(continueButton())
    await user.click(continueButton()) // its match moment, left unanswered
    await user.click(screen.getByRole('button', { name: /^Send to / }))
    return { user, ...all }
  }
  const badge = () => screen.findByRole('dialog', { name: 'Setup complete' }, { timeout: 8000 })
  const homeShown = () => screen.findByRole('heading', { name: 'Your season' }, { timeout: 8000 })

  it('opens over Home once the answers are sent, then Home says they were sent, on that visit only', async () => {
    const { user, me } = await sendAll()
    const dialog = await badge()
    expect(JSON.parse(localStorage.getItem(`trak:family-news-opened:${me.id}`)!)).toHaveProperty(`${me.id}:badge:kickoff`)
    expect(window.location.pathname).toBe('/player/home')
    for (const words of ['You earned your first badge', 'Kick-off', 'You’re all set, Angelos. Your first training focus is waiting on Home.']) expect(within(dialog).getByText(words)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Go to Home' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await homeShown()
    expect(screen.getAllByText(SENT)).toHaveLength(1)
    // No message pops up as well.
    expect(screen.queryByText('Sent to Coach Otto Rehhagel')).toBeNull()
    // Nor after a reload, or on the next visit.
    expect(window.history.state?.usr ?? null).toBeNull()
    cleanup()
    renderApp('/player/home')
    await homeShown()
    expect(screen.queryByText(SENT)).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([['the X', 'Close'], ['the Escape key', null]])('closes with %s, and focus goes to what was sent', async (_, close) => {
    const { user } = await sendAll()
    const dialog = await badge()
    if (close) await user.click(within(dialog).getByRole('button', { name: close }))
    else await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(SENT)).toHaveFocus())
  })

  it('opens too when "answered" is read back before the rest', async () => {
    await sendAll({ slowTasks: true })
    await badge()
  })

  it('leaves "In your words" as the new badge on Home; what was earned before joining is just there', async () => {
    const { user } = await sendAll()
    await user.click(within(await badge()).getByRole('button', { name: 'Go to Home' }))
    const region = await screen.findByRole('region', { name: 'Badges' }, { timeout: 8000 })
    await waitFor(() => expect(within(region).getAllByRole('button').map(b => b.textContent)).toEqual(['New badgeIn your words']), { timeout: 5000 })
  })

  it('never opens again: a player who has seen it, answering for another squad, goes straight to Home', async () => {
    await sendAll({}, id => localStorage.setItem(`trak:family-news-opened:${id}`, JSON.stringify({ [`${id}:badge:kickoff`]: 1 })))
    await homeShown()
    expect(screen.getByText(SENT)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('with badges switched off, straight to Home; with no coach\'s name, your coach', async () => {
    await sendAll({ badges: false, shared: false })
    await homeShown()
    expect(screen.getByText('Answers sent to your coach')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('the welcome shows no badge', async () => {
    backend({ badges: true })
    renderApp('/player/home')
    await screen.findByRole('heading', { name: 'Welcome to the squad, Angelos.' }, { timeout: 8000 })
    expect(screen.queryByText('Kick-off')).toBeNull()
  })
})

describe('TRAK-1049: Trak keeps a player\'s place', { timeout: 20_000 }, () => {
  const LINK = '/player/home/self-reflection?joining'
  const kept = () => Object.keys(localStorage).filter(key => key.startsWith('trak:joining:'))
  /** The questions open for a player whose welcome has been shown, so Home asks and doesn't open it. */
  const begin = async (setup: Parameters<typeof backend>[0] = {}) => {
    const user = userEvent.setup()
    const all = backend(setup)
    localStorage.setItem(`trak:family-news-opened:${all.me.id}`, JSON.stringify({ [`${all.me.id}:welcome:sq-832`]: 1 }))
    renderApp(LINK)
    await screen.findByRole('heading', { name: 'What are you best at?' }, { timeout: 8000 })
    const press = (name: string) => user.click(screen.getByRole('button', { name }))
    const tap = (role: 'checkbox' | 'radio', name: string) => user.click(screen.getByRole(role, { name }))
    return { user, press, tap, ...all }
  }
  /** A closed tab or a refresh, then `route` again. */
  const again = (route = LINK) => { cleanup(); renderApp(route) }
  const shown = (name: string) => screen.findByRole('heading', { name }, { timeout: 8000 })
  const card = () => screen.findByRole('region', { name: 'Finish setting up' }, { timeout: 8000 })

  it('every screen comes back after a refresh, with the same answers; the match decision is never kept', async () => {
    const { press, tap, calls } = await begin({ position: null })
    await tap('checkbox', 'Long passing')
    await tap('checkbox', 'Tackling')
    again()
    await shown('What are you best at?')
    expect(screen.getAllByRole('checkbox', { checked: true }).map(box => box.closest('label')!.textContent)).toEqual(['Long passing', 'Tackling'])
    await press('Continue')
    await tap('radio', 'Reading the game')
    await userEvent.click(reasonBox('My timing'))
    again()
    await shown('What feels tricky?')
    expect(screen.getByRole('radio', { name: 'Reading the game' })).toBeChecked()
    expect(reasonBox('My timing')).toBeChecked()
    await press('Continue')
    // Their position: only here, with the half-finished answers.
    await tap('radio', 'Midfielder')
    again()
    await shown('Where do you play?')
    expect(screen.getByRole('radio', { name: 'Midfielder' })).toBeChecked()
    await press('Continue')
    await tap('radio', 'Scan before receiving')
    again()
    await shown('What do you want to work on?')
    expect(screen.getByRole('radio', { name: 'Scan before receiving' })).toBeChecked()
    await press('Continue')
    await press('Before the ball arrives')
    again()
    await shown('Scan before receiving')
    expect(screen.getByRole('button', { name: /Before the ball arrives$/ })).toBeInTheDocument()
    expect(screen.queryByText(/You chose/)).toBeNull()
    expect(JSON.stringify(localStorage)).not.toMatch(/good|other/)
    await press('Continue')
    again()
    await shown('Ready to share?')
    expect(answers()).toEqual(['My strengths: Long passing, Tackling', 'What feels tricky: Reading the game: My timing', 'My first focus: Scan before receiving'])
    await press('Send to Coach Otto Rehhagel')
    await waitFor(() => expect(calls[0]?.p_answers).toEqual({ objectives: [], best: ['Long passing', 'Tackling'], hard: ['Reading the game'], why: 'My timing',
      next: { title: 'Scans before receiving', band: 'tactical' } }))
    // Sent: nothing half-finished stays on the phone.
    await waitFor(() => expect(kept()).toEqual([]))
  })

  it('Later leaves one card on Home that says how far they are; Continue opens the screen they left', async () => {
    const { press, tap } = await begin()
    await press('Later')
    expect(await card()).toHaveTextContent(/^Finish setting upFind my focus$/)
    await press('Find my focus')
    await tap('checkbox', 'Long passing')
    await press('Later')
    expect(await card()).toHaveTextContent(/^Finish setting up1 of 3 answeredContinue$/)
    expect(screen.getByText('Nothing sent to Coach Otto Rehhagel yet.')).toBeInTheDocument()
    await press('Continue')
    expect(await shown('What are you best at?')).toHaveFocus()
    await press('Continue')
    await tap('radio', 'Reading the game')
    await press('Continue')
    await press('Later')
    expect(await card()).toHaveTextContent('2 of 3 answered')
    await press('Continue')
    expect(await shown('What do you want to work on?')).toHaveFocus()
    await tap('radio', 'Scan before receiving')
    await press('Continue')
    await press('Continue') // its match moment, left unanswered
    // Back twice, to the question before the last: that is the screen they leave.
    await press('Back')
    await press('Back')
    await press('Later')
    expect(await card()).toHaveTextContent('3 of 3 answered')
    await press('Continue')
    expect(await shown('What do you want to work on?')).toBeInTheDocument()
  })

  it('an answer being edited comes back as an edit: Done goes to the last look, Back puts the old answers back', async () => {
    const { press, tap } = await begin()
    await tap('checkbox', 'Long passing')
    await press('Continue')
    await tap('radio', 'Reading the game')
    await press('Continue')
    await tap('radio', 'Scan before receiving')
    await press('Continue')
    await press('Continue')
    await press('Edit: My strengths')
    await tap('checkbox', 'Tackling')
    again()
    await shown('What are you best at?')
    await press('Done')
    expect(answers()[0]).toBe('My strengths: Long passing, Tackling')
    await press('Edit: My strengths')
    await tap('checkbox', 'Long passing')
    expect(screen.getByRole('checkbox', { name: 'Long passing' })).not.toBeChecked()
    again()
    await shown('What are you best at?')
    await press('Back')
    expect(answers()[0]).toBe('My strengths: Long passing, Tackling')
  })

  it('U12 and under too, with where to play next as the third answer', async () => {
    const { press, tap } = await begin({ squad: 'U12' })
    await press('Later')
    // They have no focus to find.
    expect(await card()).toHaveTextContent(/^Finish setting upStart$/)
    await press('Start')
    await tap('checkbox', 'Scoring goals')
    await press('Continue')
    await tap('radio', 'Heading')
    await press('Continue')
    await tap('radio', 'Defender')
    again('/player/home')
    expect(await card()).toHaveTextContent('3 of 3 answered')
    await press('Continue')
    await shown('Where do you want to play next?')
    expect(screen.getByRole('radio', { name: 'Defender' })).toBeChecked()
  })

  it('a coach who set the position meanwhile: where they play is no longer asked, and an idea for another position is chosen again', async () => {
    const { press, tap, me } = await begin({ position: null })
    await tap('checkbox', 'Long passing')
    await press('Continue')
    await tap('radio', 'Using my weaker foot')
    await press('Continue')
    await tap('radio', 'Attacker')
    await press('Continue')
    await tap('radio', 'Press the centre backs')
    await press('Continue')
    // The same player, now a goalkeeper to their coach.
    const left = localStorage.getItem(kept()[0])!
    cleanup()
    const now = backend({ position: 'Goalkeeper' })
    localStorage.setItem(kept()[0].replace(me.id, now.me.id), left)
    renderApp(LINK)
    await shown('What do you want to work on?')
    expect(screen.queryByRole('radio', { name: 'Press the centre backs' })).toBeNull()
    expect(continueButton()).toBeDisabled()
    await press('Back')
    expect(question('What feels tricky?')).toBeInTheDocument()
  })

  it('another account on the same phone starts from question 1', async () => {
    const { press, tap } = await begin()
    await tap('checkbox', 'Long passing')
    await press('Later')
    await card()
    cleanup()
    await begin()
    expect(screen.queryAllByRole('checkbox', { checked: true })).toEqual([])
  })

  it('answered on another phone: what was half-finished here goes', async () => {
    const { me, saved } = backend()
    saved.push({ report_day: null })
    localStorage.setItem(`trak:joining:${me.id}:sq-832`, JSON.stringify({ step: 'tricky', answers: { best: ['a_longPassing'], tricky: '', why: '', plays: null, title: '', where: null }, edit: null }))
    renderApp('/player/home')
    await shown('Your season')
    await waitFor(() => expect(kept()).toEqual([]))
    expect(screen.queryByText('Finish setting up')).toBeNull()
  })

  it.each([['nonsense', '{"step":'], ['answers no longer offered', JSON.stringify({ step: 'send', answers: { best: ['a_gone'], tricky: 'a_gone', why: 'r_gone', plays: 'Sweeper', title: 'Gone', where: 'Gone' }, edit: null })]])('%s on the phone starts over', async (_, value) => {
    const { me } = await begin()
    cleanup()
    localStorage.setItem(`trak:joining:${me.id}:sq-832`, value)
    renderApp(LINK)
    await shown('What are you best at?')
    expect(screen.queryAllByRole('checkbox', { checked: true })).toEqual([])
    expect(continueButton()).toBeDisabled()
  })

  it('a private window that keeps nothing: the questions work, and a refresh starts over', async () => {
    const real = Storage.prototype.setItem
    const refuse = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key.startsWith('trak:joining:')) throw new DOMException('QuotaExceededError')
      real.call(this, key, value)
    })
    try {
      const { press, tap } = await begin()
      await tap('checkbox', 'Long passing')
      await press('Continue')
      expect(question('What feels tricky?')).toBeInTheDocument()
      again()
      await shown('What are you best at?')
      expect(screen.queryAllByRole('checkbox', { checked: true })).toEqual([])
    } finally { refuse.mockRestore() }
  })

  it('in Greek, an idea kept in English is still the one chosen', async () => {
    const { press, tap } = await begin()
    await tap('checkbox', 'Long passing')
    await press('Continue')
    await tap('radio', 'Reading the game')
    await press('Continue')
    await tap('radio', 'Scan before receiving')
    cleanup()
    await showLanguage('el')
    onTestFinished(async () => { cleanup(); await showLanguage('en') })
    renderApp('/player/home')
    const ask = await screen.findByRole('region', { name: el.finishSettingUp }, { timeout: 8000 })
    expect(ask).toHaveTextContent(el.answeredCount.replace('{{n}}', '3').replace('{{total}}', '3'))
    await press(el.continue)
    await shown(el.workOn)
    expect(screen.getByRole('radio', { name: el.i_libMidfielder3 })).toBeChecked()
  })
})

describe('TRAK-1050: the new welcome', { timeout: 20_000 }, () => {
  const inDays = (days: number) => { const day = new Date(); day.setDate(day.getDate() + days); return day }
  const event = (kind: string, days: number, more = {}) => ({ id: `${kind}-${days}`, event_type: kind, title: null, event_date: inDays(days).toLocaleDateString('en-CA'),
    start_time: null, starts_at: null, status: 'scheduled', ...more })
  const promise = async (events: Record<string, unknown>[]) => {
    backend({ events })
    renderApp('/player/home/self-reflection?joining&welcome')
    const words = await screen.findByText(/^Answer three questions/, {}, { timeout: 8000 })
    await waitFor(() => expect(screen.getByText(/^Get one move/)).toBeVisible())
    return words.textContent
  }

  it('names the day of the next training: not a match, not a cancelled one', async () => {
    const day = inDays(4).toLocaleDateString('en-GB', { weekday: 'long' })
    expect(await promise([event('match', 1), event('training', 2, { status: 'cancelled' }), event('training', 4), event('training', 6)]))
      .toBe(`Answer three questions for Coach Otto Rehhagel. Get one move to try at training on ${day}.`)
  })

  it('today\'s training may be over, and one in a week or more would share its day\'s name: "your next training"', async () => {
    expect(await promise([event('training', 0)])).toMatch(/at your next training\.$/)
    cleanup()
    expect(await promise([event('training', 7)])).toMatch(/at your next training\.$/)
  })

  it('Find my focus opens the first question, and Back is the welcome again', async () => {
    const user = userEvent.setup()
    backend()
    renderApp('/player/home')
    await user.click(await screen.findByRole('button', { name: 'Find my focus' }, { timeout: 8000 }))
    expect(question('What are you best at?')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(question('Welcome to the squad, Angelos.')).toHaveFocus()
  })

  // The coach's Remind opens the questions with no welcome before them.
  it('a player who began from Remind and left: Home opens their question once, and not again', async () => {
    const user = userEvent.setup()
    backend()
    renderApp('/player/home/self-reflection?joining')
    await user.click(await screen.findByRole('checkbox', { name: 'Long passing' }, { timeout: 8000 }))
    await user.click(screen.getByRole('button', { name: 'Later' }))
    await user.click(await screen.findByRole('button', { name: 'Later' }, { timeout: 8000 }))
    expect(await screen.findByRole('region', { name: 'Finish setting up' }, { timeout: 8000 })).toBeInTheDocument()
    expect(window.location.search).toBe('')
  })

  it('in Greek', async () => {
    await showLanguage('el')
    onTestFinished(() => showLanguage('en'))
    backend({ shared: false })
    renderApp('/player/home')
    expect(await screen.findByRole('heading', { name: 'Καλώς ήρθες στην ομάδα, Angelos.' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.getByText(/^Απάντησε/)).toHaveTextContent('Απάντησε σε τρεις ερωτήσεις για τον προπονητή σου. Πάρε μία κίνηση να δοκιμάσεις στην επόμενη προπόνησή σου.')
    expect(screen.getByRole('button', { name: 'Ίσως αργότερα' })).toBeInTheDocument()
  })
})

describe('TRAK-1053: My focus on Home', { timeout: 20_000 }, () => {
  const CUE = 'As my teammate looks up to pass, check over my shoulder.'
  const REPLAY = '/player/home/self-reflection?moment'
  const SCAN = { next_title: 'Scans before receiving' }
  const objective = (status: 'open' | 'met') => ({ id: `o-${status}`, slot: 1, title: 'Wins their headers', status, current: null, supports: null, history: [] })
  const home = async (setup: Parameters<typeof backend>[0] = {}) => {
    const all = backend({ sent: SCAN, ...setup })
    renderApp('/player/home')
    await shown()
    return all
  }
  /** Home can be seen: every part of it is in. */
  const shown = () => waitFor(() => {
    const page = document.querySelector('[data-home]')
    expect(page).not.toBeNull()
    expect(page!.closest('.invisible')).toBeNull()
  }, { timeout: 8000 })
  const focus = () => screen.queryByRole('region', { name: 'My focus' })
  const workingOn = () => screen.queryByRole('region', { name: 'Working on' })

  it('shows what the player sent, from the account: the idea, the line for training and the moment, in place of Working on', async () => {
    await home()
    expect(Object.keys(localStorage).filter(key => /joining|focus/.test(key))).toEqual([])
    expect(focus()).toHaveTextContent(`My focusScan before receiving${CUE}Replay the moment`)
    expect(workingOn()).toBeNull()
  })

  it('also before the coach has shared a season plan', async () => {
    await home({ shared: false })
    expect(focus()).toBeInTheDocument()
    expect(workingOn()).toBeNull()
  })

  it.each(['open', 'met'] as const)('goes once the coach has given an objective (%s), and Working on is back', async status => {
    await home({ objectives: [objective(status)] })
    expect(focus()).toBeNull()
    expect(workingOn()).toBeInTheDocument()
  })

  it('Replay the moment plays it and comes back to Home; nothing of it is kept or sent', async () => {
    const { calls } = await home()
    const user = userEvent.setup()
    const before = JSON.stringify({ ...localStorage })
    await user.click(screen.getByRole('link', { name: 'Replay the moment' }))
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe(REPLAY))
    expect(await screen.findByRole('heading', { name: 'Scan before receiving' }, { timeout: 8000 })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: /Before the ball/ }))
    expect(screen.getByRole('group', { name: 'Nice read.' })).toHaveFocus()
    // Not one of the questions: nothing to go on to, or to leave for later.
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Later' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Back to Home' }))
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/player/home'))
    expect(await screen.findByRole('region', { name: 'My focus' }, { timeout: 8000 })).toBeInTheDocument()
    expect(calls).toEqual([])
    expect(JSON.stringify({ ...localStorage })).toBe(before)
  })

  it.each([['the arrow', 'Back'], ['Escape', null]])('the replay opened from its own address goes Home with %s', async (_, button) => {
    const user = userEvent.setup()
    backend({ sent: SCAN })
    // Where they were before Trak: not somewhere to go back to.
    window.history.pushState(null, '', '/elsewhere')
    renderApp(REPLAY)
    await screen.findByRole('heading', { name: 'Scan before receiving' }, { timeout: 8000 })
    if (button) await user.click(screen.getByRole('button', { name: button }))
    else await user.keyboard('{Escape}')
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/player/home'))
  })

  it('an idea with no moment shows its name only, and has nothing to replay', async () => {
    await home({ sent: { next_title: 'Screens the back four' } })
    expect(focus()).toHaveTextContent(/^My focusScreens the back four$/)
    cleanup()
    renderApp(REPLAY)
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe('/player/home'), { timeout: 8000 })
  })

  it('no card for U12 and under, with nothing sent yet, or with the idp switch off', async () => {
    for (const setup of [{ squad: 'U12', sent: { next_title: null } }, { idp: false }]) {
      await home(setup)
      expect(focus()).toBeNull()
      expect(workingOn()).toBeInTheDocument()
      cleanup()
    }
    const { me } = backend()
    localStorage.setItem(`trak:family-news-opened:${me.id}`, JSON.stringify({ [`${me.id}:welcome:sq-832`]: 1 }))
    renderApp('/player/home')
    await shown()
    expect(screen.getByRole('region', { name: 'Finish setting up' })).toBeInTheDocument()
    expect(focus()).toBeNull()
  })

  it('only what was sent on joining: a report day\'s next thing is not the focus', async () => {
    const { saved } = backend({ sent: { next_title: null } })
    saved.push({ report_day: '2026-12-20', next_title: 'Scans before receiving' })
    renderApp('/player/home')
    await shown()
    expect(workingOn()).toBeInTheDocument()
    expect(focus()).toBeNull()
  })

  it('on a slow connection neither shows until it\'s known which', async () => {
    const { me } = backend({ sent: SCAN })
    let arrive = () => {}
    const slow = new Promise<void>(resolve => { arrive = resolve })
    server.use(http.get(`${SUPABASE_URL}/rest/v1/squad_players`, async () => {
      await slow
      return HttpResponse.json([{ id: 'sq-832', linked_player_id: me.id, age_group: 'U16', position: null, status: 'active', player_reflections: [{ report_day: null, ...SCAN }] }])
    }))
    renderApp('/player/home')
    expect(await screen.findByText('Your season', {}, { timeout: 8000 })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Working on')).toBeNull())
    expect(screen.queryByText('My focus')).toBeNull()
    arrive()
    expect(await screen.findByRole('region', { name: 'My focus' })).toBeInTheDocument()
  })

  it('the first badge promises a focus only when Home shows one', async () => {
    const user = userEvent.setup()
    backend({ badges: true, squad: 'U12' })
    renderApp('/player/home/self-reflection?joining')
    await user.click(await screen.findByRole('checkbox', { name: 'Scoring goals' }, { timeout: 8000 }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Heading' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('radio', { name: 'Defender' }))
    await user.click(continueButton())
    await user.click(screen.getByRole('button', { name: /^Send to / }))
    const dialog = await screen.findByRole('dialog', { name: 'Setup complete' }, { timeout: 8000 })
    expect(within(dialog).getByText('You’re all set, Angelos.')).toBeInTheDocument()
  })

  it('sent in one language, read in the other, both ways', async () => {
    onTestFinished(async () => { cleanup(); await showLanguage('en') })
    await home({ sent: { next_title: elObjectives.libMidfielder3 } })
    expect(focus()).toHaveTextContent(`My focusScan before receiving${CUE}`)
    cleanup()
    await showLanguage('el')
    for (const [title, shown] of [[enObjectives.libMidfielder3, el.i_libMidfielder3 + elMoments.libMidfielder3.cue + el.replayMoment],
      [enObjectives.libMidfielder5, elObjectives.libMidfielder5]]) {
      backend({ sent: { next_title: title } })
      renderApp('/player/home')
      expect((await screen.findByRole('region', { name: el.homeFocus }, { timeout: 8000 })).textContent).toBe(el.homeFocus + shown)
      cleanup()
    }
  })
})

describe('TRAK-1054: after training, "Did you get to try it?"', { timeout: 20_000 }, () => {
  const HOUR = 3_600_000, DAY = 24 * HOUR
  const CHECK_IN = '/player/home/self-reflection?check-in'
  const COME_BACK = 'After training, come back here to check in.', ASK = 'Did you get to try it?'
  const at = (away: number) => new Date(Date.now() + away)
  /** 90 minutes long; it ends `ends` from now. */
  const training = (ends: number, more: Record<string, unknown> = {}) => {
    const start = at(ends - 1.5 * HOUR)
    return { id: `t${ends}`, event_type: 'training', title: 'Training', event_date: format(start, 'yyyy-MM-dd'), start_time: format(start, 'HH:mm:ss'),
      starts_at: start.toISOString(), ends_at: at(ends).toISOString(), status: 'scheduled', sequence: 1, ...more }
  }
  const dayOf = (event: { starts_at: string }) => format(new Date(event.starts_at), 'EEEE')
  const SENT = { next_title: 'Scans before receiving', sent_at: at(-5 * DAY).toISOString() }
  const PAST = training(-2 * DAY), NEXT = training(2 * DAY)
  const open = async (path: string, setup: Parameters<typeof backend>[0] = {}) => {
    const all = backend({ sent: SENT, ...setup })
    renderApp(path)
    return all
  }
  const card = () => screen.findByRole('region', { name: 'My focus' }, { timeout: 8000 })
  /** The card, once Home can be seen. */
  const home = async (setup: Parameters<typeof backend>[0] = {}) => {
    const all = await open('/player/home', setup)
    const focus = await card()
    await waitFor(() => expect(focus.closest('.invisible')).toBeNull(), { timeout: 8000 })
    return { ...all, focus }
  }
  const where = () => window.location.pathname + window.location.search

  it.each([['the next training', NEXT], ['one going on now', training(0.5 * HOUR)]])('before %s has ended, the card says to come back and asks nothing', async (_, event) => {
    const { focus } = await home({ events: [event] })
    expect(within(focus).getByText(COME_BACK)).toBeInTheDocument()
    expect(within(focus).queryByText(ASK)).toBeNull()
    cleanup()
    // Nor from the check-in's own address.
    await open(CHECK_IN, { events: [event] })
    await waitFor(() => expect(where()).toBe('/player/home'), { timeout: 8000 })
  })

  it.each([
    ['no training', []],
    ['only one that ended before they sent their answers', [training(-6 * DAY)]],
    ['only cancelled ones, past and to come', [{ ...PAST, status: 'cancelled' }, { ...NEXT, status: 'cancelled' }]],
    ['only a match', [{ ...PAST, event_type: 'match' }]],
  ])('with %s, the card says nothing about training', async (_, events) => {
    const { focus } = await home({ events })
    expect(within(focus).queryByText(COME_BACK)).toBeNull()
    expect(within(focus).getAllByRole('link').map(link => link.textContent)).toEqual(['Replay the moment'])
  })

  it('once it has ended the card asks; yes stays on this device, and nothing is sent', async () => {
    const user = userEvent.setup()
    const { focus, calls, me } = await home({ events: [PAST, NEXT] })
    expect(within(focus).queryByText(COME_BACK)).toBeNull()
    await user.click(within(focus).getByRole('link', { name: ASK }))
    await waitFor(() => expect(where()).toBe(CHECK_IN))
    expect(await screen.findByRole('heading', { name: ASK }, { timeout: 8000 })).toHaveFocus()
    expect(screen.getByText(`${dayOf(PAST)}, after training`)).toBeInTheDocument()
    expect(screen.getByText('Scan before receiving')).toBeInTheDocument()
    expect(screen.getByText('Only you can see this check-in.')).toBeInTheDocument()

    const asked: string[] = []
    const note = ({ request }: { request: Request }) => { asked.push(request.url) }
    server.events.on('request:start', note)
    onTestFinished(() => server.events.removeListener('request:start', note))
    await user.click(screen.getByRole('button', { name: 'Yes, I tried it' }))
    expect(await screen.findByRole('heading', { name: 'You gave it a go.' })).toHaveFocus()
    expect(screen.getByText('Think of one moment that felt easier. You can tell Coach Otto Rehhagel next time.')).toBeInTheDocument()
    expect(asked).toEqual([])
    expect(calls).toEqual([])
    expect(Object.entries({ ...localStorage }).filter(([, value]) => value === 'yes')).toEqual([[`trak:joining:tried:${me.id}:sq-832`, 'yes']])

    await user.click(screen.getByRole('button', { name: 'Back to Home' }))
    await waitFor(() => expect(where()).toBe('/player/home'))
    const after = await card()
    expect(within(after).getByRole('link', { name: `Tried on ${dayOf(PAST)}` })).toBeInTheDocument()
    expect(within(after).queryByText(ASK)).toBeNull()
  })

  it('"Not this time" is no failure, and the answer can be changed', async () => {
    const user = userEvent.setup()
    await open(CHECK_IN, { events: [PAST, NEXT] })
    await user.click(await screen.findByRole('button', { name: 'Not this time' }, { timeout: 8000 }))
    expect(await screen.findByRole('heading', { name: `There’s always ${dayOf(NEXT)}.` })).toHaveFocus()
    expect(screen.getByText('Keep this focus for your next session. One chance to try it is enough.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to Home' }))
    await user.click(await within(await card()).findByRole('link', { name: `Keep trying on ${dayOf(NEXT)}` }))

    await user.click(await screen.findByRole('button', { name: 'Change my answer' }, { timeout: 8000 }))
    expect(await screen.findByRole('heading', { name: ASK })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Yes, I tried it' }))
    await user.click(await screen.findByRole('button', { name: 'Back to Home' }))
    expect(await within(await card()).findByRole('link', { name: `Tried on ${dayOf(PAST)}` })).toBeInTheDocument()
  })

  it.each(['Maybe later', 'Back'])('left with "%s", nothing is kept and the card still asks, with no reminder', async button => {
    const user = userEvent.setup()
    await open(CHECK_IN, { events: [PAST] })
    await screen.findByRole('heading', { name: ASK }, { timeout: 8000 })
    await user.click(screen.getByRole('button', { name: button }))
    await waitFor(() => expect(where()).toBe('/player/home'))
    expect(await within(await card()).findByRole('link', { name: ASK })).toBeInTheDocument()
    expect(Object.keys(localStorage).filter(key => key.includes('tried'))).toEqual([])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('signing out deletes the answer, and another player on the same device is asked for themselves', async () => {
    const { me } = await home({ events: [PAST] })
    keepTried(me.id, 'sq-832', 'yes')
    cleanup()
    const { focus } = await home({ events: [PAST] })
    expect(within(focus).getByRole('link', { name: ASK })).toBeInTheDocument()
    forgetJoining() // what signing out calls (AuthContext)
    expect(keptTried(me.id, 'sq-832')).toBeNull()
  })

  it('Home left open before training asks when the player comes back to it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    onTestFinished(() => { vi.useRealTimers() })
    const { focus } = await home({ events: [training(HOUR / 6)] })
    expect(within(focus).getByText(COME_BACK)).toBeInTheDocument()
    vi.setSystemTime(at(HOUR / 4))
    act(() => { document.dispatchEvent(new Event('visibilitychange', { bubbles: true })) }) // as a browser's does
    expect(await within(focus).findByRole('link', { name: ASK })).toBeInTheDocument()
    expect(within(focus).queryByText(COME_BACK)).toBeNull()
  })

  it('from a week away on, no day is named: it would be another week\'s too', async () => {
    const user = userEvent.setup()
    await open(CHECK_IN, { sent: { ...SENT, sent_at: at(-20 * DAY).toISOString() }, events: [training(-9 * DAY), training(9 * DAY)] })
    expect(await screen.findByText('After training', {}, { timeout: 8000 })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Not this time' }))
    expect(await screen.findByRole('heading', { name: 'There’s always next time.' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(await within(await card()).findByRole('link', { name: 'Keep trying' })).toBeInTheDocument()
  })

  it('in Greek the day has its article', async () => {
    onTestFinished(async () => { cleanup(); await showLanguage('en') })
    await showLanguage('el')
    const { me } = backend({ sent: SENT, events: [PAST] })
    keepTried(me.id, 'sq-832', 'yes')
    renderApp('/player/home')
    const day = elSeasonPlan[`onDay_${new Date(PAST.starts_at).getDay()}` as 'onDay_0']
    expect(await screen.findByRole('link', { name: `Το δοκίμασες ${day}` }, { timeout: 8000 })).toBeInTheDocument()
  })

  // The end as the database keeps it: an instant, set on the academy's clock.
  it('a training with no end lasts 90 minutes, one with no time its whole day, and the first after the answers counts', () => {
    const now = Date.parse('2026-12-29T20:00:00Z'), sentAt = '2026-12-29T10:00:00Z'
    const row = (id: string, day: string, start_time: string | null, starts_at: string, ends_at: string | null = null) =>
      ({ id, event_type: 'training', status: 'scheduled', event_date: day, start_time, starts_at, ends_at })
    const nine = row('a', '2026-12-29', '09:00:00', '2026-12-29T09:00:00Z') // going on as they sent: over at 10:30
    const whole = row('b', '2026-12-29', null, '2026-12-29T00:00:00Z')
    const late = row('c', '2026-12-29', '19:00:00', '2026-12-29T19:00:00Z')
    const next = row('d', '2026-12-31', '18:00:00', '2026-12-31T18:00:00Z', '2026-12-31T19:30:00Z')
    expect(focusTrainings([next, nine], sentAt, now)).toEqual({ over: '2026-12-29', ahead: '2026-12-31' })
    expect(focusTrainings([whole], sentAt, now)).toEqual({ over: null, ahead: '2026-12-29' })
    expect(focusTrainings([late], sentAt, now)).toEqual({ over: null, ahead: '2026-12-29' })
    expect(focusTrainings([late, next], sentAt, now + HOUR)).toEqual({ over: '2026-12-29', ahead: '2026-12-31' })
  })
})
