/**
 * TRAK-1104 (decided in TRAK-1086, Tarek 1 Jan 2027): a ready-made job on a match ticket comes with a drawing of how
 * that job looks, labelled as an illustration and never as the match: its steps are a numbered list too. Only in the
 * player's own copy (the story and his full report), only on reports sent after the drawings came (a sent report never
 * changes, TRAK-528). A coach's own words, the coach's view and the parents' copy show none. Synthetic records.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { ReportBody } from '@/components/coach/squad/PlayerReport'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import type { PlayerReport, ReportMatch } from '@/lib/player-report'
import { JOBS } from '@/lib/games/job-words'
import { JOB_PITCHES } from '@/lib/games/job-drawings'

const NEW = '2027-01-30T09:00:00Z'
const OLD = '2026-12-30T09:00:00Z'
const MATCHES: ReportMatch[] = [
  // A ready-made job, saved in the words the coach saw.
  { event_id: 'm1', day: '2027-01-10', opponent: 'Palm City', home_away: 'home', our_score: 2, their_score: 1, job: 'Play forward on the half-turn', played: true, did_job: 'yes', against_expectation: 'above' },
  // The coach's own words.
  { event_id: 'm2', day: '2027-01-17', opponent: 'Marina United', home_away: 'away', our_score: 0, their_score: 0, job: 'Hold the left', played: true, did_job: 'partly', against_expectation: 'met' },
]
const report = (matches: ReportMatch[] = MATCHES): PlayerReport => ({
  squad_player_id: 'sq-1104', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-12-28',
  report_day: '2027-01-25', last_report_day: '2026-12-27', report_days: ['2026-12-27', '2027-01-25'], before_season: null,
  assessments: [{ id: 'a', day: '2027-01-24', scale: 'bands', work_rate: null, coachability: null, technical: 7, tactical: 6, physical: 5, attitude: 8 }],
  matches, objectives: [], trainings: { attended: 0, total: 0 }, scale: 'bands',
})
const CAPTION = 'Illustration, not from your match'
const STEPS = ['A pass comes to you.', 'Stand side-on to see the space.', 'Turn and play forward into it.']

beforeEach(() => {
  const me = { id: `player-1104-${Math.random()}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Lamine Yamal' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-1104', coach_user_id: 'coach-1104', age_group: 'U16', status: 'active', shirt_number: 19 }]),
    table('matches', []), table('coach_assessments', [{ id: 'ca', coach_user_id: 'coach-1104', squad_player_id: 'sq-1104' }]),
    table('game_for_family', []), table('game_review_for_family', []), table('game_for_player', []), table('event_absences', []),
    table('profiles_public', [{ user_id: 'coach-1104', full_name: 'Xabi Alonso' }]),
    rpcRows('child_events', []), rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_tasks', () => []), rpc('season_plan_for_player', () => []), rpc('my_locked_reports', () => []),
  )
})
afterEach(async () => { cleanup(); vi.restoreAllMocks(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

const sent = (at: string) => server.use(table('report_for_player', [{ evaluation_id: 'ev-jan', sent_at: at, note: '', report: report() }]))
const dialog = () => screen.findByRole('dialog', {}, { timeout: 8000 })
async function openMatchdays(at: string) {
  sent(at)
  const user = userEvent.setup()
  renderApp('/player/development/reports/ev-jan')
  const pop = await dialog()
  await user.click(await within(pop).findByRole('button', { name: /Start my story/ }, { timeout: 8000 }))
  await user.click(within(pop).getByRole('button', { name: /^Matchdays/ }))
  const show = within(await within(pop).findByTestId('story-body').then(body => body.querySelector<HTMLElement>('[data-story="matchdays"]')!))
  return { user, show }
}

describe('TRAK-1104: a ready-made job, drawn', () => {
  it('the story: the job\'s drawing and its numbered steps under the job, labelled as an illustration; none for the coach\'s own words', async () => {
    const { user, show } = await openMatchdays(NEW)
    const ticket = () => within(show.getByRole('tabpanel'))
    expect(ticket().getByText('Play forward on the half-turn')).toBeInTheDocument()
    const drawing = ticket().getByRole('figure', { name: CAPTION })
    expect(within(drawing).getByRole('img')).toBeInTheDocument()
    expect(within(drawing).getAllByRole('listitem').map(step => step.textContent)).toEqual(STEPS)

    await user.click(show.getByRole('tab', { name: /Marina United/ }))
    expect(ticket().getByText('Hold the left')).toBeInTheDocument()
    expect(ticket().queryByRole('figure')).not.toBeInTheDocument()
  })

  it('a report sent before the drawings came stays as it was sent', async () => {
    const { show } = await openMatchdays(OLD)
    expect(within(show.getByRole('tabpanel')).getByText('Play forward on the half-turn')).toBeInTheDocument()
    expect(show.queryByRole('figure')).not.toBeInTheDocument()
  })

  it('his full report shows it too, and in Greek for a job saved in English', async () => {
    sent(NEW)
    await showLanguage('el')
    renderApp('/player/development/reports/ev-jan/full')
    const drawing = await screen.findByRole('figure', { name: 'Εικονογράφηση, όχι από τον αγώνα σου' }, { timeout: 8000 })
    expect(within(drawing).getAllByRole('listitem').map(step => step.textContent))
      .toEqual(['Μια πάσα έρχεται σε σένα.', 'Στάσου λοξά για να βλέπεις τον χώρο.', 'Γύρνα και παίξε μπροστά, στον χώρο.'])
    expect(screen.getAllByRole('figure')).toHaveLength(1)
  }, 15000)

  it('never on the coach\'s view or the parents\' copy', () => {
    for (const reader of ['coach', 'parent'] as const) {
      render(<ReportBody report={report()} name="Lamine Yamal" sentAt={NEW} reader={reader} />)
      expect(screen.queryByRole('figure')).not.toBeInTheDocument()
      expect(screen.queryByText(CAPTION)).not.toBeInTheDocument()
      cleanup()
    }
  })
})

describe('TRAK-1104: the 15 drawings', () => {
  it('every ready-made job has one drawing on the pitch, where you go, and three steps', () => {
    const keys = Object.values(JOBS).flat()
    expect(Object.keys(JOB_PITCHES).sort()).toEqual([...keys].sort())
    for (const key of keys) {
      const { you, opponents, mates, ball, pass, move } = JOB_PITCHES[key]
      for (const [x, y] of [you, ball, ...opponents, ...mates]) expect(x > 0 && x < 344 && y > 0 && y < 190, `${key} ${x},${y}`).toBe(true)
      expect(move, key).toMatch(/^M[\d ]+/)
      if (pass) expect(pass, key).toMatch(/^M[\d ]+/)
      for (const n of [1, 2, 3] as const) expect(i18n.t(`jobSteps:${key}_step${n}`), `${key} ${n}`).not.toBe(`${key}_step${n}`)
    }
  })
})
