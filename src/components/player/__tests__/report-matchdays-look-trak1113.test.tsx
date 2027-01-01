/**
 * TRAK-1113 (Report look 6/11, index TRAK-1107): the story's Matchdays in the report mockup's look. On the sky slide
 * the kicker, "ON THE PITCH." and a button per match, one pressed. Under them the job, a set phrase from the job's
 * result and the expectation (nothing about what happened in the match), and both as pills. The ticket: on paper the
 * date, home or away, both clubs and the score with Win, Draw or Loss (a missing score says so, never "–"); on pine a
 * ready-made job's drawing, or the job's name, or that he didn't play. No replay. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import en from '@/locales/en/common.json'
import el from '@/locales/el/common.json'
import type { PlayerReport, ReportMatch } from '@/lib/player-report'

const MATCHES: ReportMatch[] = [
  // A ready-made job (it has a drawing), done, above what was expected.
  { event_id: 'm1', day: '2027-01-03', opponent: 'Palm City', home_away: 'home', our_score: 2, their_score: 1, job: 'Play forward on the half-turn', played: true, did_job: 'yes', against_expectation: 'above' },
  // The coach's own words, partly done, a scoreless draw away.
  { event_id: 'm2', day: '2027-01-10', opponent: 'Marina United', home_away: 'away', our_score: 0, their_score: 0, job: 'Hold the left', played: true, did_job: 'partly', against_expectation: 'met' },
  // A score not recorded, no venue, no job given.
  { event_id: 'm3', day: '2027-01-17', opponent: 'Palm City', home_away: null, our_score: 1, their_score: null, job: '', played: true, did_job: null, against_expectation: 'below' },
  // Didn't play.
  { event_id: 'm4', day: '2027-01-24', opponent: 'Harbour Athletic', home_away: 'away', our_score: 1, their_score: 3, job: 'Hold the left', played: false, did_job: null, against_expectation: null },
]
const report = (matches: ReportMatch[]): PlayerReport => ({
  squad_player_id: 'sq-1113', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-12-28',
  report_day: '2027-01-25', last_report_day: '2026-12-27', report_days: ['2026-12-27', '2027-01-25'], before_season: null,
  assessments: [{ id: 'a', day: '2027-01-24', scale: 'bands', work_rate: null, coachability: null, technical: 7, tactical: 6, physical: 5, attitude: 8 }],
  matches, objectives: [], trainings: { attended: 0, total: 0 }, scale: 'bands',
})

beforeEach(() => {
  const me = { id: `player-1113-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1113', coach_user_id: 'coach-1113', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1113', squad_player_id: 'sq-1113' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1113', full_name: 'Xabi Alonso' }]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

async function openMatchdays(matches = MATCHES) {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-jan', sent_at: '2027-01-30T09:00:00Z', note: '', report: report(matches) }]))
  const user = userEvent.setup()
  renderApp('/player/development/reports/ev-jan')
  const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
  await user.click(await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
  await user.click(within(pop).getByRole('button', { name: /^Matchdays/ }))
  const story = await within(pop).findByRole('region', { name: 'Matchdays' })
  const ticket = () => within(story.querySelector<HTMLElement>('[data-ticket]')!)
  const text = () => story.querySelector('[data-ticket]')!.textContent
  return { user, show: within(story), ticket, text }
}

describe('TRAK-1113: Matchdays in the mockup\'s look', () => {
  it('the kicker, ON THE PITCH. and a button per match, the first pressed; a press or the arrow keys change it', async () => {
    const { user, show, ticket } = await openMatchdays()
    expect(show.getByRole('heading', { level: 2, name: 'On the pitch.' })).toBeInTheDocument()
    const buttons = within(show.getByRole('group', { name: 'Select a match' })).getAllByRole('button')
    expect(buttons.map(b => b.textContent)).toEqual(['3 JanPalm City', '10 JanMarina United', '17 JanPalm City', '24 JanHarbour Athletic'])
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false', 'false'])
    expect(show.queryByRole('tab')).toBeNull()

    await user.click(buttons[1]!)
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true')
    expect(ticket().getByText('Marina United')).toBeInTheDocument()
    fireEvent.keyDown(buttons[1]!, { key: 'End' })
    expect(buttons[3]).toHaveAttribute('aria-pressed', 'true')
    expect(buttons[3]).toHaveFocus()
    fireEvent.keyDown(buttons[3]!, { key: 'ArrowRight' })
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true')
  })

  it('under the buttons: the job, a set phrase from its result and the expectation, and both as pills', async () => {
    const { user, show } = await openMatchdays()
    const buttons = within(show.getByRole('group', { name: 'Select a match' })).getAllByRole('button')
    expect(show.getByRole('heading', { level: 3, name: 'Play forward on the half-turn' })).toBeInTheDocument()
    expect(show.getByText('You did the job your coach gave you. You played above what your coach expected.')).toBeInTheDocument()
    expect(show.getByText('You did it')).toBeInTheDocument()
    expect(show.getByText('Above expectations')).toBeInTheDocument()

    await user.click(buttons[1]!)
    expect(show.getByRole('heading', { level: 3, name: 'Hold the left' })).toBeInTheDocument()
    expect(show.getByText('You did part of the job your coach gave you. You played as your coach expected.')).toBeInTheDocument()
    expect(show.getByText('Partly done')).toBeInTheDocument()
    expect(show.getByText('Met expectations')).toBeInTheDocument()

    await user.click(buttons[2]!)
    expect(show.getByRole('heading', { level: 3, name: 'No job given' })).toBeInTheDocument()
    expect(show.getByText('You played below what your coach expected. Ask what will help next time.')).toBeInTheDocument()
    expect(show.getByText('Below expectations')).toBeInTheDocument()

    await user.click(buttons[3]!)
    expect(show.getByRole('heading', { level: 3, name: "You didn't play" })).toBeInTheDocument()
    expect(show.queryByText(/expectations|coach gave you/)).toBeNull()
  })

  it('the ticket: date, home or away, both clubs, the score with Win, Draw or Loss, never a dash; the pine half', async () => {
    const { user, show, ticket, text } = await openMatchdays()
    const buttons = within(show.getByRole('group', { name: 'Select a match' })).getAllByRole('button')
    expect(ticket().getByText('3 Jan 2027')).toBeInTheDocument()
    expect(ticket().getByText('Home match')).toBeInTheDocument()
    expect(ticket().getByText('Crescent Park')).toBeInTheDocument()
    expect(ticket().getByText('Palm City')).toBeInTheDocument()
    expect(text()).toContain('2–1')
    expect(ticket().getByText('Win')).toBeInTheDocument()
    // A ready-made job: its drawing, said to be an illustration.
    expect(ticket().getByRole('figure', { name: 'Illustration, not from your match' })).toBeInTheDocument()
    // No replay: the mockup's "Watch the move" is left out (TRAK-1086).
    expect(show.queryByRole('button', { name: /watch|replay|step through/i })).toBeNull()

    await user.click(buttons[1]!)
    expect(ticket().getByText('Away match')).toBeInTheDocument()
    expect(text()).toContain('0–0')
    expect(ticket().getByText('Draw')).toBeInTheDocument()
    // The coach's own words: the job's name, no drawing.
    expect(ticket().queryByRole('figure')).toBeNull()
    expect(ticket().getByText('Hold the left')).toBeInTheDocument()

    await user.click(buttons[2]!)
    expect(ticket().getByText('Score not recorded')).toBeInTheDocument()
    expect(text()).not.toMatch(/–/)
    expect(ticket().queryByText(/^(Win|Draw|Loss|Home match|Away match)$/)).toBeNull()

    await user.click(buttons[3]!)
    expect(ticket().getByText('Loss')).toBeInTheDocument()
    expect(ticket().getByText('Didn’t play')).toBeInTheDocument()
    expect(ticket().getByText('No individual rating')).toBeInTheDocument()
    expect(ticket().queryByText('Hold the left')).toBeNull()
  })

  it('one match has no buttons; the phrases and pills are written in English and Greek', async () => {
    const { show } = await openMatchdays([MATCHES[1]!])
    expect(show.queryByRole('group', { name: 'Select a match' })).toBeNull()
    expect(show.getByRole('heading', { level: 3, name: 'Hold the left' })).toBeInTheDocument()

    const keys = ['onThePitch', 'homeMatch', 'awayMatch', 'ticketDidntPlay', 'noIndividualRating',
      ...['W', 'D', 'L'].map(r => `matchResult_${r}`), ...['yes', 'partly', 'not_yet'].flatMap(j => [`jobPill_${j}`, `matchJobLine_${j}`]),
      ...['above', 'met', 'below'].flatMap(x => [`expectations_${x}`, `matchExpectLine_${x}`])]
    for (const lang of [en, el] as Record<string, string>[]) expect(keys.filter(k => !lang[k]?.trim())).toEqual([])
  })
})
