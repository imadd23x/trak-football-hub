import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table } from '../../../../tests/msw/supabase'
import { pickDate } from '../../../../tests/support/arc-pickers'
import { localTodayISO } from '@/lib/event-time'
import { i18n } from '@/lib/i18n'
import { loadCurriculum, topicById, type Curriculum, type RoundOf } from '@/lib/library/curriculum'
import fits from '@/lib/library/objective-topics.json'
import objectives from '@/locales/en/objectives.json'

/**
 * TRAK-1003 (Play It Right, new look 11/15): on Tasks › New task, Play It Right sends one of the new topics. To the
 * whole squad, the topics of the squad's week; to one player, the three that fit their objective, each with a line on
 * why it helps that the coach can change. Nothing above an age, and nothing whose day hasn't passed yet. Test people
 * are named after footballers.
 */

let n = 0
let COACH = { id: 'coach-1003' }
let sent: Record<string, unknown>[]
let refuse: string | null
let c: Curriculum
beforeAll(async () => { c = await loadCurriculum() })

const name = (id: string) => topicById(c, id)!.name
const day = (offset: number) => { const d = new Date(`${localTodayISO()}T12:00:00`); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10) }
const years = (ago: number) => { const d = new Date(`${localTodayISO()}T12:00:00`); d.setFullYear(d.getFullYear() - ago); return d.toISOString().slice(0, 10) }

/** What the database holds for the coach: a season plan, objectives, dates of birth, and homework still open. */
function squad({ plan = [], goals = [], born = [], open = [] }: Partial<Record<'plan' | 'goals' | 'born' | 'open', Record<string, unknown>[]>> = {}) {
  server.use(table('season_plans', plan), table('player_objectives', goals), rpcRows('coach_player_birth_dates', born), table('play_it_right_homework', open))
}

beforeEach(() => {
  COACH = { id: `coach-1003-${++n}` }
  signInAs(COACH)
  sent = []; refuse = null
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1', age: 15, position: 'Defender' },
      { id: 'sp-2', coach_user_id: COACH.id, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', linked_player_id: 'u-2', age: 15, position: 'Defender' },
    ]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'tasks'),
    rpc('coach_tasks', () => []),
    rpc('send_play_it_right_topic', args => {
      if (refuse) return { status: 403, body: { code: '42501', message: refuse, details: null, hint: null } }
      sent.push(args); return 'task-1'
    }),
  )
  squad()
})
afterEach(async () => { cleanup(); await i18n.changeLanguage('en') })

async function openPlayItRight() {
  renderApp('/coach/tasks')
  await userEvent.click(within(await screen.findByRole('group', { name: 'What' })).getByRole('button', { name: 'Play It Right' }))
}
const toPlayer = async (player: string) => {
  await userEvent.click(screen.getByRole('combobox', { name: 'To' }))
  await userEvent.click(await screen.findByRole('option', { name: player }))
}
/** The topics offered, under their heading, in order. */
const offered = async (heading: string) => within(await screen.findByRole('group', { name: heading })).getAllByRole('radio')
const names = (radios: HTMLElement[]) => radios.map(r => r.closest('label')!.querySelector('strong')!.textContent)
const why = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Why it helps' })

describe('TRAK-1003: a coach sends a topic', { timeout: 20_000 }, () => {
  it('sends the squad one of its week\'s four, with its rounds and its line', async () => {
    await openPlayItRight()
    const radios = await offered('This week\'s topics')
    expect(names(radios)).toEqual(['tec05', 'tac01', 'phy01', 'att02'].map(name))
    // The first is selected, with its line; the old parts are gone.
    expect(radios[0]).toBeChecked()
    expect(why().value).toBe(topicById(c, 'tec05')!.idea)
    expect(screen.queryByRole('combobox', { name: 'Part' })).toBeNull()
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    // The preview is the player's homework row: the topic, the coach's line and Play.
    const preview = within(screen.getByTestId('task-preview'))
    expect(preview.getByRole('link', { name: name('tec05') })).toBeInTheDocument()
    expect(preview.getByText(topicById(c, 'tec05')!.idea)).toBeInTheDocument()
    expect(preview.getByRole('button', { name: `Play: ${name('tec05')}` })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toEqual([{
      p_squad: 'U16', p_squad_player_id: null, p_topic: 'tec05', p_topic_name: name('tec05'), p_due_on: localTodayISO(),
      // Every round of the topic, in the order it is played.
      p_round_ids: ['tec051', 'tec055', 'tec052', 'tec058', 'tec053', 'tec059'], p_why_line: topicById(c, 'tec05')!.idea,
    }]))
    expect(await screen.findByText('Sent to U16')).toBeInTheDocument()
  })

  it('offers one player the three of their objective, and sends the line as the coach left it', async () => {
    squad({ goals: [{ id: 'o-1', squad_player_id: 'sp-1', title: objectives.libDefender0, source: 'library', season_objective_id: null, created_at: '2026-09-01T10:00:00Z', status: 'open', retired_at: null, slot: 1 }] })
    await openPlayItRight()
    await toPlayer('Angelos Charisteas')
    const radios = await offered(`For the objective: ${objectives.libDefender0}`)
    expect(names(radios)).toEqual(fits.libDefender0.map(fit => name(fit.topic)))
    expect(why().value).toBe(fits.libDefender0[0]!.en)
    // Another topic brings its own line; the coach's words replace it.
    await userEvent.click(radios[1]!)
    expect(why().value).toBe(fits.libDefender0[1]!.en)
    await userEvent.clear(why())
    await userEvent.type(why(), '  You cover Traianos when he steps in. ')
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ p_squad_player_id: 'sp-1', p_topic: fits.libDefender0[1]!.topic, p_why_line: 'You cover Traianos when he steps in.' })
    expect(await screen.findByText('Sent to Angelos Charisteas')).toBeInTheDocument()
  })

  it('gives a player whose objective is in the coach\'s own words this week\'s topics', async () => {
    squad({ goals: [{ id: 'o-1', squad_player_id: 'sp-1', title: 'Talk to your full-back all game', source: 'own', season_objective_id: null, created_at: '2026-09-01T10:00:00Z', status: 'open', retired_at: null, slot: 1 }] })
    await openPlayItRight()
    await toPlayer('Angelos Charisteas')
    expect(names(await offered('This week\'s topics'))).toEqual(['tec05', 'tac01', 'phy01', 'att02'].map(name))
  })

  it('switches off a topic whose day hasn\'t passed and selects the next, with no line when the coach clears it', async () => {
    squad({ open: [{ part: 'tec05', squad_player_id: null }] })
    await openPlayItRight()
    const radios = await offered('This week\'s topics')
    expect(radios[0]).toBeDisabled()
    expect(radios[0]!.closest('label')).toHaveTextContent('Technical, already sent')
    expect(radios[1]).toBeChecked()
    await userEvent.clear(why())
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]).toMatchObject({ p_topic: 'tac01' })
    expect(sent[0]).not.toHaveProperty('p_why_line')
  })

  it('goes by the squad\'s season and leaves out what its youngest player is too young for', async () => {
    // The sixth week of the season; Traianos is nine on the academy's roster.
    squad({ plan: [{ id: 'plan-1', squad: 'U16', starts_on: day(-35), ends_on: day(200), unshared_parts: [], unshared_players: [] }],
      born: [{ squad_player_id: 'sp-2', date_of_birth: years(9) }] })
    await openPlayItRight()
    expect(names(await offered('This week\'s topics'))).toEqual(['phy11', 'att08'].map(name))
    // Angelos, 15, gets all four of the week.
    await toPlayer('Angelos Charisteas')
    await waitFor(async () => expect(names(await offered('This week\'s topics'))).toEqual(['tec10', 'tac14', 'phy11', 'att08'].map(name)))
  })

  it('All topics: what one player can be sent, by station; one that can\'t go says why; a topic picked is selected with its idea', async () => {
    squad({ open: [{ part: 'phy01', squad_player_id: null }] })
    await openPlayItRight()
    await toPlayer('Angelos Charisteas')
    await offered('This week\'s topics')
    await userEvent.click(screen.getByRole('button', { name: 'All topics' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'All topics' }))
    // It opens on the selected topic's area, by station. Never homework (Heading) and Goalkeeping for a defender aren't there.
    expect(sheet.getByRole('heading', { name: 'Touch' })).toBeInTheDocument()
    expect(sheet.getByRole('button', { name: new RegExp(`^${name('tec05')}`) })).toHaveAttribute('aria-current', 'true')
    expect(sheet.queryByRole('button', { name: new RegExp(`^${name('tec11')}`) })).toBeNull()
    expect(sheet.queryByRole('button', { name: new RegExp(`^${name('tec13')}`) })).toBeNull()
    await userEvent.click(within(sheet.getByRole('group', { name: 'Area' })).getByRole('button', { name: 'Physical' }))
    expect(sheet.getByRole('button', { name: `${name('phy08')} Whole squad only` })).toBeDisabled()
    expect(sheet.getByRole('button', { name: `${name('phy01')} Already sent` })).toBeDisabled()
    await userEvent.click(sheet.getByRole('button', { name: new RegExp(`^${name('phy02')}`) }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'All topics' })).toBeNull())
    const radios = await offered('This week\'s topics')
    expect(names(radios).at(-1)).toBe(name('phy02'))
    expect(radios.at(-1)).toBeChecked()
    expect(why().value).toBe(topicById(c, 'phy02')!.idea)
  })

  it('Read the topic: all of it, every round with the best answer', async () => {
    await openPlayItRight()
    await offered('This week\'s topics')
    await userEvent.click(screen.getByRole('button', { name: 'Read the topic' }))
    const sheet = within(await screen.findByRole('dialog', { name: name('tec05') }))
    const topic = topicById(c, 'tec05')!
    expect(sheet.getByText(topic.idea)).toBeInTheDocument()
    expect(sheet.getByRole('heading', { name: 'What good looks like' })).toBeInTheDocument()
    const call = topic.rounds.find(r => r.type === 'call') as RoundOf<'call'>
    expect(sheet.getByText(call.options[0].text)).toBeInTheDocument()
    expect(sheet.getByText(/^Practice, \d+ minutes$/)).toBeInTheDocument()
  })

  it('says why when the database refuses a third homework that week', async () => {
    refuse = 'This squad has two homework items that week'
    await openPlayItRight()
    await offered('This week\'s topics')
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This squad has two homework items that week')
    expect(sent).toEqual([])
  })
})
