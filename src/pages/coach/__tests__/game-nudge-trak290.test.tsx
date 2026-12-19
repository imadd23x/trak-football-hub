/**
 * TRAK-290 (Games 8/8): the morning-after nudge. An evaluation draft's reminder is the first 09:00 after it was saved,
 * on the academy's clock (the database stamps remind_at); the page works it out when it's read. From then Home's Needs
 * you card for the draft is urgent. TRAK-374 (Imad, 5 Nov): the evaluation's own draft alert is gone.
 * In app only. The clock is faked: the draft was saved Wed 14 Oct 2026 at 17:40 in Dubai. Test people are named after
 * footballers.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'

const phoneTZ = process.env.TZ
beforeAll(() => { process.env.TZ = 'Asia/Dubai' })
afterAll(() => { process.env.TZ = phoneTZ })

// Wed 14 Oct, 18:00 in Dubai, and Thu 15 Oct, 09:30.
const EVENING = new Date('2026-10-14T14:00:00Z')
const MORNING = new Date('2026-10-15T05:30:00Z')
let n = 0
let COACH = { id: 'coach-290-nudge' }
// Kicked off at 15:00 in Dubai; full time was 16:30.
const played = () => ({
  id: 'match-1', coach_user_id: COACH.id, title: 'vs Synthetic Rovers', event_type: 'match', squad: null,
  starts_at: '2026-10-14T11:00:00Z', ends_at: null, event_date: '2026-10-14', start_time: '15:00:00', end_time: null,
  venue: 'Academy Pitch 2', opponent: 'Synthetic Rovers', notes: null, published: true, source: 'manual', competition: 'league',
  meet_time: null, kit: null, kit_snapshot: null, family_note: null, home_away: 'home', status: 'scheduled', cancel_reason: null, series_id: null,
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  COACH = { id: `coach-290-nudge-${++n}` }
  signInAs(COACH)
  server.use(
    // TRAK-355: who the coach is watching; no one.
    table('player_watches', []),
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Didier Deschamps', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U16', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, () => HttpResponse.json([played()])),
    table('coach_sessions', []),
    table('squad_players', [{ id: 'sp-1', coach_user_id: COACH.id, player_name: 'Zinedine Zidane', age_group: 'U16', status: 'active' }]),
    table('session_attendance', []),
    table('event_absences', []),
    table('event_confirmations', []),
    table('coach_assessments', []),
    table('notification_settings', []),
    table('training_plans', []),
    table('game_plans', []),
    table('game_plan_players', []),
    table('game_shares', []),
    rpc('game_plan_changes', () => []),
    // Saved at 17:40 in Dubai: the reminder is 09:00 the next morning.
    table('game_evaluations', [{ event_id: 'match-1', saved_at: '2026-10-14T13:40:00Z', remind_at: '2026-10-15T05:00:00Z',
      our_score: 1, their_score: 0, goals: [], how_they_scored: '', plan_worked: [], published_at: null }]),
    table('game_evaluation_players', []),
    table('game_evaluation_notes', []),
    rpc('feature_on', () => true),
    rpc('coach_squad_player_consent_required', () => false),
  )
})
afterEach(() => { vi.useRealTimers(); cleanup(); localStorage.clear() })

describe('TRAK-290: the morning-after nudge', { timeout: 30_000 }, () => {
  it('TRAK-374 (Imad, 5 Nov): the evaluation itself has no draft alert, before or after 09:00; its state is beside the title (TRAK-448)', async () => {
    vi.setSystemTime(EVENING)
    renderApp('/coach/matches/match-1?tab=evaluation')
    expect(await within(await screen.findByRole('heading', { level: 1 }).then(title => title.parentElement!)).findByText('Evaluation draft')).toBeInTheDocument()
    expect(screen.queryByText('Draft', { exact: true })).toBeNull()
    expect(screen.queryByText(/^Draft saved|We’ll remind you|Only you can see it\./)).toBeNull()
    cleanup()

    vi.setSystemTime(MORNING)
    renderApp('/coach/matches/match-1?tab=evaluation')
    expect(await within(await screen.findByRole('heading', { level: 1 }).then(title => title.parentElement!)).findByText('Evaluation draft')).toBeInTheDocument()
    expect(screen.queryByText('Draft', { exact: true })).toBeNull()
    expect(screen.queryByText(/Good morning|^Draft saved/)).toBeNull()
  })

  // TRAK-608: the draft's Publish is a to-do; it turns urgent (a yellow number) from 09:00 the next morning.
  it('Home\'s Publish the evaluation to-do turns urgent from 09:00 the next morning', async () => {
    vi.setSystemTime(EVENING)
    renderApp('/coach/home')
    let todo = await screen.findByRole('region', { name: 'To-do' }, { timeout: 5000 })
    let row = (await within(todo).findByText('Publish the evaluation', { exact: false }, { timeout: 5000 })).closest<HTMLElement>('li, [data-todo-first]')!
    expect(within(row).queryByText('Urgent:')).toBeNull()
    cleanup()

    vi.setSystemTime(MORNING)
    renderApp('/coach/home')
    todo = await screen.findByRole('region', { name: 'To-do' }, { timeout: 5000 })
    row = (await within(todo).findByText('Publish the evaluation', { exact: false }, { timeout: 5000 })).closest<HTMLElement>('li, [data-todo-first]')!
    expect(within(row).getByText('Urgent:')).toBeInTheDocument()
  })
})
