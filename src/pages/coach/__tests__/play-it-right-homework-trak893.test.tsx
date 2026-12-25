import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, rpcRows, table } from '../../../../tests/msw/supabase'
import { homeworkTitle } from '@/lib/play-it-right-homework'
import { i18n } from '@/lib/i18n'
import el from '@/lib/library/play-it-right.el.json'

/**
 * TRAK-893 (B1): on Tasks › New task, What switches the form to Play It Right homework. Squad average's Send Play It
 * Right homework opens the form on Play It Right. Test people are named after footballers.
 * TRAK-1003: the form sends a topic now, where it sent one of the six parts, so the checks of sending a part are gone
 * (play-it-right-topic-trak1003.test.tsx has the topic's), and so is the check of which five moments a part sends. An old
 * part's title in the language showing stays below.
 */

let n = 0
let COACH = { id: 'coach-893' }

beforeEach(() => {
  COACH = { id: `coach-893-${++n}` }
  signInAs(COACH)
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
    table('play_it_right_homework', []),
  )
})
afterEach(async () => { cleanup(); await i18n.changeLanguage('en') })

describe('TRAK-893: Play It Right homework from Tasks', { timeout: 20_000 }, () => {
  it('opens on Play It Right for the squad from Squad average', async () => {
    server.use(
      table('player_watches', []), table('squad_player_profiles', []), table('squad_player_also_plays', []),
      table('squad_player_roles', []), table('player_objectives', []), rpcRows('coach_player_birth_dates', []),
      rpc('coach_squad_player_consent_required', () => false), rpc('coach_squad_season', () => []), table('season_plans', []),
    )
    renderApp('/coach/squad')
    await userEvent.click(await screen.findByRole('button', { name: 'Send Play It Right homework' }))
    const what = await screen.findByRole('group', { name: 'What' })
    expect(within(what).getByRole('button', { name: 'Play It Right' })).toHaveAttribute('aria-pressed', 'true')
    // TRAK-1003: the squad's topics, where the six parts were.
    expect(await screen.findByRole('group', { name: 'This week\'s topics' })).toBeInTheDocument()
  })
})

describe('TRAK-893: the title in the language showing', () => {
  it('names the part in Greek, and leaves any other title as it is', () => {
    const greek = (part: { id: string; name: string }) => ({ ...part, name: el.code[part.id as keyof typeof el.code].name }) as never
    expect(homeworkTitle('Play It Right: Match day', greek)).toBe('Play It Right: Μέρα αγώνα')
    expect(homeworkTitle('Bring your shin pads', greek)).toBe('Bring your shin pads')
  })
})
