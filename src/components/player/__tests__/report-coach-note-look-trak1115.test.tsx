/**
 * TRAK-1115 (Report look 8/11, index TRAK-1107): the story's Coach's note in the report mockup's look. On the iris slide
 * the kicker "A note from your coach", the note as a large quote (a long one smaller, all of it, line breaks kept), the
 * signature scribble over the coach's name from the report's copy and "Coach, U16 Blue" (no title Trak doesn't hold),
 * and the clipboard poster. No coach name: unsigned, no scribble. No note: no chapter. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, reportCoachName } from '../../../../tests/msw/supabase'
import type { PlayerReport } from '@/lib/player-report'

const NOTE = `${'You read the game early and talk to the players around you. '.repeat(5).trim()}\n\n${'Keep your body open when you receive the ball. '.repeat(7).trim()}`
const report: PlayerReport = {
  squad_player_id: 'sq-1115', player_name: 'Lamine Yamal', squad: 'U16 Blue', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-11-29', last_report_day: '2026-10-25', report_days: ['2026-10-25', '2026-11-29'], before_season: null,
  assessments: [], matches: [], trainings: { attended: 9, total: 12 }, scale: 'bands', objectives: [],
  next_period: { from: '2026-11-30', to: '2027-01-10' }, next_objectives: [], homework: [], last_homework: [],
}

let named = true
beforeEach(() => {
  named = true
  const me = { id: `player-1115-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1115', coach_user_id: 'coach-1115', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), reportCoachName(() => named ? 'Xabi Alonso' : null), table('coach_assessments', []),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const body = async () => within(await screen.findByRole('dialog', {}, { timeout: 8000 })).getByTestId('story-body')
/** Opens the report and turns with the arrow key until `key` (or the last chapter). */
async function open(note: string, key = 'coach') {
  server.use(table('report_for_player', [{ evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note, report }]))
  renderApp('/player/development/reports/ev-nov')
  const pop = await screen.findByRole('dialog', {}, { timeout: 8000 })
  await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 })
  const seen: (string | null)[] = []
  for (let i = 0; i < 8 && (await body()).getAttribute('data-chapter') !== key; i++) {
    seen.push((await body()).getAttribute('data-chapter'))
    fireEvent.keyDown(window, { key: 'ArrowRight' })
  }
  await waitFor(async () => expect((await body()).getAttribute('data-chapter')).toBe(key))
  return { pop, seen, story: pop.querySelector<HTMLElement>(`[data-story="${key === 'next' ? 'next-up' : key}"]`)! }
}
const quote = (story: HTMLElement) => story.querySelector('blockquote p')!

describe('TRAK-1115: the Coach\'s note in the mockup\'s look', () => {
  it('the kicker, the note as a large quote, signed with the scribble, the coach\'s name and "Coach, U16 Blue", and the poster', async () => {
    const { pop, story } = await open('Brave on the ball all month.')
    expect(within(pop).getByRole('region', { name: 'A note from your coach' })).toBe(story)
    expect(quote(story).textContent).toBe('“Brave on the ball all month.”')
    expect(quote(story)).toHaveClass('text-title')
    const signed = within(story.querySelector('figcaption')!)
    expect(signed.getByText('Xabi Alonso')).toBeInTheDocument()
    expect(signed.getByText('Coach, U16 Blue')).toBeInTheDocument()
    expect(story.querySelector('figcaption svg')).toHaveAttribute('aria-hidden', 'true')
    expect(story.textContent).not.toMatch(/Head coach/)
    expect(story.querySelector('[data-poster="coach"]')).toHaveAttribute('aria-hidden', 'true')
  }, 20_000)

  it('a long note: all of it, line breaks kept, set smaller than a quote', async () => {
    expect(NOTE.length).toBeGreaterThanOrEqual(600)
    const { story } = await open(NOTE)
    expect(quote(story).textContent).toBe(`“${NOTE}”`)
    expect(quote(story)).toHaveClass('whitespace-pre-line', 'text-heading')
  }, 20_000)

  it('no coach name: the note stands unsigned, no scribble and no squad line', async () => {
    named = false
    const { story } = await open('Brave on the ball all month.')
    expect(quote(story).textContent).toBe('“Brave on the ball all month.”')
    expect(story.querySelector('figcaption')).toBeNull()
    expect(story.textContent).not.toMatch(/Coach, U16/)
  }, 20_000)

  it('no note: no Coach\'s note chapter', async () => {
    const { pop, seen } = await open('  ', 'next')
    expect(seen).toEqual(['overview', 'training'])
    expect(pop.querySelector('[data-story="coach"]')).toBeNull()
    expect(within(pop).queryByRole('region', { name: 'A note from your coach' })).toBeNull()
  }, 20_000)
})
