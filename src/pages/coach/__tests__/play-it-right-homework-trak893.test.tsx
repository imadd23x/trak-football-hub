import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, SUPABASE_URL, table } from '../../../../tests/msw/supabase'
import { pickDate } from '../../../../tests/support/arc-pickers'
import { localTodayISO } from '@/lib/event-time'
import { MOMENTS } from '@/lib/library/play-it-right'
import { homeworkTitle, nextFive } from '@/lib/play-it-right-homework'
import { i18n } from '@/lib/i18n'
import el from '@/lib/library/play-it-right.el.json'

/**
 * TRAK-893 (B1): on Tasks › New task, What switches the form to Play It Right homework: one part of the code to the
 * whole squad or one player (Off the field to the squad only), due by a day, sent with the next five "make the call"
 * moments of that part. The database refuses a third homework in a week; the form says why. Squad average's
 * Send Play It Right homework opens the form on Play It Right. Test people are named after footballers.
 */

let n = 0
let COACH = { id: 'coach-893' }
let sent: Record<string, unknown>[]
let reads: URLSearchParams[]
let latest: { moment_ids: string[] } | null
let refuse: string | null

/** The part's make-the-call moments in plan order, read straight from the content. */
const calls = (part: string) => MOMENTS.filter(m => m.sec === part && m.type === 'mcq').sort((a, b) => a.wk - b.wk).map(m => m.id)

beforeEach(() => {
  COACH = { id: `coach-893-${++n}` }
  signInAs(COACH)
  sent = []; reads = []; latest = null; refuse = null
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_calendar_events', []), table('coach_sessions', []), table('session_attendance', []), table('event_absences', []),
    table('coach_assessments', []), table('coach_details', []),
    table('squad_players', [
      { id: 'sp-1', coach_user_id: COACH.id, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH.id, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', linked_player_id: 'u-2' },
    ]),
    rpc('coach_squad_players_consent_pending', () => []),
    rpc('feature_on', ({ p_feature }) => p_feature === 'tasks'),
    rpc('coach_tasks', () => []),
    http.get(`${SUPABASE_URL}/rest/v1/play_it_right_homework`, ({ request }) => {
      reads.push(new URL(request.url).searchParams)
      return HttpResponse.json(latest ? [latest] : [])
    }),
    rpc('create_play_it_right_homework', args => {
      if (refuse) return { status: 403, body: { code: '42501', message: refuse, details: null, hint: null } }
      sent.push(args); return 'task-1'
    }),
  )
})
afterEach(async () => { cleanup(); await i18n.changeLanguage('en') })

async function openPlayItRight() {
  renderApp('/coach/tasks')
  await userEvent.click(within(await screen.findByRole('group', { name: 'What' })).getByRole('button', { name: 'Play It Right' }))
}

const partOptions = async () => {
  await userEvent.click(screen.getByRole('combobox', { name: 'Part' }))
  return (await screen.findAllByRole('option')).map(o => o.textContent)
}

describe('TRAK-893: Play It Right homework from Tasks', { timeout: 20_000 }, () => {
  it('sends a part to the whole squad with the five moments after the last ones sent', async () => {
    latest = { moment_ids: calls('match').slice(0, 5) }
    await openPlayItRight()
    expect(screen.queryByRole('textbox', { name: 'What to do' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'They answer' })).toBeNull()
    expect(await partOptions()).toEqual(['1. Commitment', '2. Behaviour and attitude', '3. Sportsmanship', '4. Training conduct',
      '5. Match day', '6. Off the field'])
    await userEvent.click(screen.getByRole('option', { name: '5. Match day' }))
    const day = localTodayISO()
    await pickDate(userEvent.setup(), 'Due', day)
    // The player's card, as their Home will show it.
    const preview = screen.getByTestId('task-preview')
    expect(within(preview).getByText('Play It Right: Match day')).toBeInTheDocument()
    expect(preview.textContent).toContain(', homework')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toEqual([{
      p_squad: 'U16', p_squad_player_id: null, p_part: 'match', p_due_on: day, p_moment_ids: calls('match').slice(5, 10),
    }]))
    // The last squad homework on that part, not a player's own.
    expect(reads[0]!.get('squad')).toBe('eq.U16')
    expect(reads[0]!.get('part')).toBe('eq.match')
    expect(reads[0]!.get('squad_player_id')).toBe('is.null')
    expect(await screen.findByText('Sent to U16')).toBeInTheDocument()
  })

  it('sends to one player, after the last of theirs or their squad, and never Off the field', async () => {
    await openPlayItRight()
    expect(await partOptions()).toContain('6. Off the field')
    await userEvent.click(screen.getByRole('option', { name: '6. Off the field' }))
    await userEvent.click(screen.getByRole('combobox', { name: 'To' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Angelos Charisteas' }))
    // Off the field was selected: one player can't have it, so the part goes back to the first.
    expect(screen.getByRole('combobox', { name: 'Part' }).textContent).toContain('1. Commitment')
    expect(await partOptions()).not.toContain('6. Off the field')
    await userEvent.click(screen.getByRole('option', { name: '1. Commitment' }))
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(sent).toEqual([{
      p_squad: 'U16', p_squad_player_id: 'sp-1', p_part: 'commit', p_due_on: localTodayISO(), p_moment_ids: calls('commit').slice(0, 5),
    }]))
    expect(reads[0]!.get('or')).toBe('(squad_player_id.is.null,squad_player_id.eq.sp-1)')
    expect(await screen.findByText('Sent to Angelos Charisteas')).toBeInTheDocument()
  })

  it('says why when the database refuses a third homework that week', async () => {
    refuse = 'This player has two homework items that week'
    await openPlayItRight()
    await pickDate(userEvent.setup(), 'Due', localTodayISO())
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This player has two homework items that week')
    expect(sent).toEqual([])
  })

  it('opens on Play It Right for the squad from Squad average', async () => {
    server.use(
      table('player_watches', []), table('squad_player_profiles', []), table('squad_player_also_plays', []),
      table('squad_player_roles', []), table('player_objectives', []), rpcRows('coach_player_birth_dates', []),
      rpc('coach_squad_player_consent_required', () => false), rpc('coach_squad_season', () => []),
    )
    renderApp('/coach/squad')
    await userEvent.click(await screen.findByRole('button', { name: 'Send Play It Right homework' }))
    const what = await screen.findByRole('group', { name: 'What' })
    expect(within(what).getByRole('button', { name: 'Play It Right' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('combobox', { name: 'Part' })).toBeInTheDocument()
  })
})

describe('TRAK-893: which five, and the title in the language showing', () => {
  it('goes on from the last five, round to the first after the last', () => {
    const match = calls('match')
    expect(nextFive('match')).toEqual(match.slice(0, 5))
    expect(nextFive('match', match.slice(5, 10))).toEqual(match.slice(10, 15))
    expect(nextFive('match', match.slice(-3))).toEqual(match.slice(0, 5))
    expect(nextFive('match', match.slice(-7, -2))).toEqual([...match.slice(-2), ...match.slice(0, 3)])
  })

  it('names the part in Greek, and leaves any other title as it is', () => {
    const greek = (part: { id: string; name: string }) => ({ ...part, name: el.code[part.id as keyof typeof el.code].name }) as never
    expect(homeworkTitle('Play It Right: Match day', greek)).toBe('Play It Right: Μέρα αγώνα')
    expect(homeworkTitle('Bring your shin pads', greek)).toBe('Bring your shin pads')
  })
})
