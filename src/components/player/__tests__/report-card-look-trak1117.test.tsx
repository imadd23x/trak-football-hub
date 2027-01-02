/**
 * TRAK-1117 (Report look 10/11, index TRAK-1107): See my card opens the report mockup's "My player card": the jersey
 * on a lime-and-mint panel with the academy's crest, the full name in capitals, "Midfielder · U16", the band this
 * report gave each skill, "My next focus" once one is selected, then Full report. It no longer uses ShirtCard, which My
 * card in the menu keeps (TRAK-1106). Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { forgetFocuses } from '@/lib/report-focus'
import { showLanguage } from '@/lib/i18n'
import { bandWord } from '@/lib/band-words'
import type { PlayerReport } from '@/lib/player-report'

const six = { work_rate: 8, technical: 10, physical: 8, coachability: 8, attitude: 8, tactical: 5 }
const report = (over: Partial<PlayerReport> = {}): PlayerReport => ({
  squad_player_id: 'sq-1117', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29'], before_season: null,
  assessments: [{ id: 'a-nov', day: '2026-11-20', ...six }], matches: [], trainings: { attended: 9, total: 12 }, scale: 'bands',
  objectives: [], next_period: { from: '2026-11-30', to: '2027-01-10' },
  next_objectives: [{ id: 'o1', title: 'Play through the middle', source: 'coach' }, { id: 'o9', title: 'Win the first header', source: 'player' }],
  homework: [], last_homework: [],
  ...over,
})

beforeEach(() => {
  const me = { id: `player-1117-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    squad(19),
    table('matches', []), table('coach_assessments', []), table('profiles_public', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('season_plan_for_player', () => [{
      squad_player_id: 'sq-1117', squad: 'U16', coach_name: 'Coach Test', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Midfielder', also_plays: [], roles: [],
      season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
    }]),
    rpc('my_tasks', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(async () => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); forgetFocuses(); await showLanguage('en') })

const squad = (shirt: number | null) =>
  table('squad_players', [{ id: 'sq-1117', coach_user_id: 'coach-1117', age_group: 'U16', status: 'active', shirt_number: shirt }])
const body = async () => within(await screen.findByRole('dialog', {}, { timeout: 8000 })).getByTestId('story-body')
/** Opens the report on Up next; `focus` selects that next objective first. */
async function upNext(over: Partial<PlayerReport> = {}, focus?: RegExp) {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: '', report: report(over) }]))
  renderApp('/player/development/reports/ev-nov')
  const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
  await within(pop).findByRole('button', { name: /Start my story|Ξεκίνα/ }, { timeout: 8000 })
  for (let i = 0; i < 8 && (await body()).getAttribute('data-chapter') !== 'next'; i++) fireEvent.keyDown(window, { key: 'ArrowRight' })
  await waitFor(async () => expect((await body()).getAttribute('data-chapter')).toBe('next'))
  const user = userEvent.setup()
  if (focus) await user.click(within(pop).getByRole('button', { name: focus }))
  return { pop: within(pop), user }
}
const skills = (card: HTMLElement) => [...card.querySelectorAll('dl > div')].map(d => `${d.querySelector('dt')!.textContent}: ${d.querySelector('dd')!.textContent}`)

describe('TRAK-1117: the player card inside a report', () => {
  it('See my card opens My player card: the jersey on its panel with the crest, the name, the position and squad, a band per skill, the focus, then Full report', async () => {
    const { pop, user } = await upNext({}, /^Win the first header/)
    await user.click(pop.getByRole('button', { name: 'See my card' }))
    const sheet = await screen.findByRole('dialog', { name: 'My player card' })
    const card = within(sheet).getByRole('region', { name: 'Lamine Yamal' })
    // The jersey with the surname and number on its back, and the academy's drawn crest, on the panel.
    const jersey = card.querySelector('[data-jersey]')!
    expect(jersey.querySelector('[data-surname]')).toHaveTextContent('YAMAL')
    expect(jersey.querySelector('[data-shirt]')).toHaveTextContent('19')
    await waitFor(() => expect(card.querySelector('[data-crest="home"]')).toHaveTextContent('CP'))
    expect(within(card).getByRole('heading', { name: 'Lamine Yamal' })).toHaveClass('uppercase', 'font-kit')
    expect(within(card).getByText('Midfielder · U16')).toBeInTheDocument()
    expect(skills(card)).toEqual(['Work rate: Good', 'Technical: Exceptional', 'Physical: Good', 'Coachability: Good', 'Attitude: Good', 'Tactical: Steady'])
    expect(within(card).getByText('My next focus').nextElementSibling).toHaveTextContent('Win the first header')
    const buttons = within(sheet).getAllByRole('button').map(b => b.textContent)
    expect(buttons).toContain('Full report')
    // Not ShirtCard's: no level bar, no Latest report, no My current card.
    expect(within(sheet).queryByRole('img', { name: /^Level:/ })).toBeNull()
    expect(within(sheet).queryByText('Latest report')).toBeNull()
    expect(within(sheet).queryByRole('button', { name: 'My current card' })).toBeNull()

    await user.click(within(sheet).getByRole('button', { name: 'Full report' }))
    await waitFor(() => expect(window.location.pathname).toBe('/player/development/reports/ev-nov/full'))
  }, 20_000)

  it('with no focus selected and no shirt number: no My next focus, and the jersey’s back has no number', async () => {
    server.use(squad(null))
    const { pop, user } = await upNext()
    await user.click(pop.getByRole('button', { name: 'See my card' }))
    const sheet = await screen.findByRole('dialog', { name: 'My player card' })
    expect(within(sheet).queryByText('My next focus')).toBeNull()
    const jersey = sheet.querySelector('[data-jersey]')!
    expect(jersey.querySelector('[data-surname]')).toHaveTextContent('YAMAL')
    expect(jersey.querySelector('[data-shirt]')).toBeNull()
  }, 20_000)

  it('four skills (IDP) and in Greek: the position and band words in Greek', async () => {
    await showLanguage('el')
    const { pop, user } = await upNext({ assessments: [{ id: 'a-nov', day: '2026-11-20', work_rate: null, coachability: null, technical: 8, tactical: 5, physical: 8, attitude: 8 }] })
    await user.click(pop.getByRole('button', { name: 'Δες την κάρτα μου' }))
    const sheet = await screen.findByRole('dialog', { name: 'Η κάρτα παίκτη μου' })
    expect(within(sheet).getByText('Μέσος · U16')).toBeInTheDocument()
    const shown = skills(sheet)
    expect(shown).toHaveLength(4)
    expect(shown.find(s => s.startsWith('Τακτική'))).toBe(`Τακτική: ${bandWord('Steady')}`)
  }, 20_000)
})
