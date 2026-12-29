/**
 * TRAK-819 (IDP 9/27, index TRAK-810): the player's self-reflection. In the week before a report day Home asks for it;
 * one question a screen, a word for each open objective, what went best, what was hard and why, what to work on next
 * (U12 and under: where to play next, with a parent), then Send. Sent, Home says so. Test people are footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { addDays, format, parseISO } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { dayInZone } from '@/lib/evaluation'
import type { MySeason } from '@/lib/my-season'
import { nextChoices, nextPeriod, reflectionDay } from '@/lib/self-reflection'

const today = dayInZone('UTC', new Date())
const shift = (days: number) => format(addDays(parseISO(today), days), 'yyyy-MM-dd')
const objective = (id: string, title: string, status: 'open' | 'met' = 'open') => ({ id, slot: 1, title, status, current: null, supports: null, history: [] })

/** A U16 season that ends in `endsIn` days, every 4 weeks; the report day before the last was published. */
function plan(endsIn: number, squad = 'U16', objectives = [objective('o1', 'Scans before receiving'), objective('o2', 'Holds the line together'), objective('o3', 'Arrives late in the box', 'met')]) {
  return {
    squad, squad_player_id: 'sq-819', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
    starts_on: shift(-60), ends_on: shift(endsIn), shared_at: `${shift(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null,
    last_evaluation_on: shift(endsIn - 28), time_zone: 'UTC', objectives, season_objectives: [],
  }
}

describe('TRAK-819: which report day, and what to work on next', () => {
  it('asks in the 7 days before a report day, not earlier, and not without a shared, dated plan', () => {
    expect(reflectionDay(plan(5) as unknown as MySeason)).toBe(shift(5))
    expect(reflectionDay(plan(7) as unknown as MySeason)).toBe(shift(7))
    expect(reflectionDay(plan(8) as unknown as MySeason)).toBeNull()
    expect(reflectionDay({ ...plan(5), shared_at: null } as unknown as MySeason)).toBeNull()
    expect(reflectionDay(null)).toBeNull()
  })
  it('a report day the coach hasn\'t sent yet stays asked for after it passes', () => {
    expect(reflectionDay({ ...plan(30), last_evaluation_on: shift(-26) } as unknown as MySeason)).toBe(shift(2))
    expect(reflectionDay({ ...plan(30), last_evaluation_on: shift(-54) } as unknown as MySeason)).toBe(shift(2 - 28))
  })
  it('one choice from the player\'s own hard answers first, then the position\'s, never one open now, four at most', () => {
    const choices = nextChoices(['a_headers', 'a_shooting'], 'Midfielder', ['Scans before receiving'])
    expect(choices.map(c => [c.title, c.band, !!c.fromAnswers])).toEqual([
      ['Wins their headers', 'physical', true], ['Wins it back in midfield within 5 seconds', 'tactical', false],
      ['Plays forward on the half-turn', 'technical', false], ['Switches play to the free winger', 'tactical', false],
    ])
    expect(nextChoices(['a_shooting'], null, []).map(c => c.fromAnswers)).toEqual([false, false, false, false])
    expect(nextChoices(['a_headers'], 'Defender', ['Wins their headers']).map(c => c.title)).not.toContain('Wins their headers')
  })
  it('the next period runs from the day after to the next report day; none after the last', () => {
    const p = plan(30) as unknown as MySeason
    expect(nextPeriod(p, shift(2))).toEqual({ from: shift(3), to: shift(30) })
    expect(nextPeriod(p, shift(30))).toBeNull()
  })
})

let n = 0
function backend(season: ReturnType<typeof plan>, sent: { report_day: string | null; sent_at: string }[] = [], idp = true, tasks: Record<string, unknown>[] = []) {
  const me = { id: `player-819-${++n}` }
  signInAs(me)
  const calls: Record<string, unknown>[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Pedri González' }]),
    table('player_details', [{ current_club: null, age_group: season.squad }]),
    table('squad_players', [{ id: 'sq-819', coach_user_id: 'coach-819', age_group: season.squad, status: 'active', player_reflections: [{ report_day: null }] }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []), table('report_for_family', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []), rpcRows('matches_for_player', []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', ...(idp ? ['idp'] : [])].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => tasks), rpcRows('season_plan_for_player', [season]),
    http.get(`${SUPABASE_URL}/rest/v1/player_reflections`, () => HttpResponse.json(sent)),
    rpc('send_reflection', args => { calls.push(args); sent.push({ report_day: args.p_report_day as string, sent_at: new Date().toISOString() }); return 'r-1' }),
  )
  return calls
}

afterEach(() => { cleanup(); localStorage.clear() })
const day = (d: string) => format(parseISO(d), 'EEE d MMM')

describe('TRAK-819: the self-reflection', () => {
  it('Home asks; every question, one a screen; Send keeps it and Home says it\'s sent', async () => {
    const user = userEvent.setup()
    const calls = backend(plan(5))
    renderApp('/player/home')
    const ask = await screen.findByRole('region', { name: 'Your self-reflection' }, { timeout: 8000 })
    expect(ask).toHaveTextContent(`Report day ${day(shift(5))}`)
    expect(within(ask).queryByText('With a parent')).toBeNull()
    await user.click(within(ask).getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home/self-reflection'))

    // Two open objectives (the met one isn't asked), then best, hard, next, send: 6 screens.
    expect(await screen.findByRole('heading', { level: 1, name: 'Scans before receiving' })).toBeInTheDocument()
    expect(screen.getByText('1 of 6')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: /On track/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Holds the line together' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Some progress/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { level: 1, name: 'What went best?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Long passing' }))
    // TRAK-1056: the field searches the football skills; what is typed is never added.
    await user.type(screen.getByLabelText('Add a skill'), 'wijthne{Enter}')
    expect(screen.getByRole('status')).toHaveTextContent('No skill found. Try another word.')
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
    await user.clear(screen.getByLabelText('Add a skill'))
    await user.type(screen.getByLabelText('Add a skill'), 'free kicks')
    await user.click(screen.getByRole('button', { name: 'Free kicks' }))
    expect(screen.getByRole('button', { name: 'Free kicks' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Free kicks' })).toHaveFocus()
    expect(screen.getByLabelText('Add a skill')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { level: 1, name: 'What did you find hard, or stay away from?' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Why?' })).toBeNull()
    // A strength they added isn't offered again.
    expect(screen.queryByRole('button', { name: 'Free kicks' })).toBeNull()
    await user.type(screen.getByLabelText('Add a skill'), 'free kicks')
    expect(screen.getByRole('status')).toHaveTextContent('You already picked that.')
    await user.click(screen.getByRole('button', { name: 'Going up for headers' }))
    const why = within(screen.getByRole('group', { name: 'Why?' }))
    expect(why.getAllByRole('button')).toHaveLength(7)
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
    await user.click(why.getByRole('button', { name: 'My timing' }))
    await user.click(why.getByRole('button', { name: 'I haven’t practiced it much' }))
    expect(why.getAllByRole('button', { pressed: true })).toHaveLength(1)
    await user.click(why.getByRole('button', { name: 'I haven’t practiced it much' }))
    expect(why.queryAllByRole('button', { pressed: true })).toEqual([])
    await user.click(why.getByRole('button', { name: 'My timing' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { level: 1, name: 'What do you want to work on next?' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Wins their headers/ })).toHaveTextContent('From your answers: Physical')
    await user.click(screen.getByRole('radio', { name: /Wins their headers/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Send it to Coach Xabi Alonso' })).toBeInTheDocument()
    expect(screen.getByText('You said On track')).toBeInTheDocument()
    expect(screen.getByText('My timing')).toBeInTheDocument()
    expect(screen.getByText('Next: Physical')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Send to Coach Xabi Alonso' }))

    await waitFor(() => expect(calls).toEqual([{ p_squad_player_id: 'sq-819', p_report_day: shift(5), p_answers: {
      objectives: [{ objective_id: 'o1', word: 'on_track' }, { objective_id: 'o2', word: 'some_progress' }],
      best: ['Long passing', 'Free kicks'], hard: ['Going up for headers'], next: { title: 'Wins their headers', band: 'physical' }, why: 'My timing',
    } }]))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
    expect(await screen.findByText('Self-reflection sent')).toBeInTheDocument()
    expect(screen.getByText('Coach Xabi Alonso reads it before your report')).toBeInTheDocument()
  }, 15_000)

  it('U12 and under answer with a parent and say where they want to play next; no why', async () => {
    const user = userEvent.setup()
    const calls = backend(plan(3, 'U12', [objective('o1', 'Scans before receiving')]))
    renderApp('/player/home')
    const ask = await screen.findByRole('region', { name: 'Your self-reflection' }, { timeout: 8000 })
    expect(within(ask).getByText('With a parent')).toBeInTheDocument()
    await user.click(within(ask).getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('With a parent, objective 1')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Met/ }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'What did you enjoy most?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Scoring goals' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'What felt tricky?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Heading' }))
    expect(screen.queryByRole('group', { name: 'Why?' })).toBeNull()
    await user.type(screen.getByLabelText('Add a skill'), 'tired{Enter}')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Where do you want to play next?' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Defender' }))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Send to Coach Xabi Alonso' }))
    await waitFor(() => expect(calls[0]?.p_answers).toEqual({
      objectives: [{ objective_id: 'o1', word: 'met' }], best: ['Scoring goals'], hard: ['Heading', 'Stamina'], where: 'Defender',
    }))
  })

  it('the coach\'s Remind rings the bell and opens the self-reflection; it isn\'t a second row in From Coach', async () => {
    const user = userEvent.setup()
    backend(plan(5), [], true, [{ task_id: 't-819', title: 'Your self-reflection', source_type: 'reflection', source_id: null, answer_kind: 'done',
      answered: false, outdated: false, updated: false, due_at: null, time_zone: 'UTC', coach_name: 'Xabi Alonso', sent_at: new Date().toISOString() }])
    renderApp('/player/home')
    await screen.findByRole('region', { name: 'Your self-reflection' }, { timeout: 8000 })
    expect(screen.queryByRole('region', { name: /^From Coach/ })).toBeNull()
    await user.click(await screen.findByRole('button', { name: /^Alerts/ }))
    const panel = await screen.findByRole('dialog', { name: 'Alerts' })
    expect(within(panel).getByText(`Your self-reflection, report day ${day(shift(5))}`)).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: /^From Coach Xabi Alonso, .*Show details$/ }))
    await user.click(within(panel).getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/home/self-reflection'))
  })

  it('no ask more than 7 days before, none once sent, none with the idp switch off', async () => {
    backend(plan(9))
    renderApp('/player/home')
    expect(await screen.findByRole('heading', { name: 'Your season' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText('Your self-reflection')).toBeNull()
    cleanup()
    backend(plan(5), [], false)
    renderApp('/player/home')
    expect(await screen.findByRole('heading', { name: 'Your season' }, { timeout: 8000 })).toBeInTheDocument()
    expect(screen.queryByText('Your self-reflection')).toBeNull()
    cleanup()
    backend(plan(5), [{ report_day: shift(5), sent_at: new Date().toISOString() }])
    renderApp('/player/home/self-reflection')
    await waitFor(() => expect(window.location.pathname).toBe('/player/home'))
    expect(await screen.findByText('Self-reflection sent')).toBeInTheDocument()
  })
})
