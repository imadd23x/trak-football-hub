/**
 * TRAK-1084 (Player reports 11/12): one full report for every reader. The same synthetic report read by the coach, the
 * player and a parent: the story's order under its chapters' names; one takeaway the sent facts support, worded for its
 * reader, and none where they support nothing; the player's period, name and jersey on top; every match as a ticket; a
 * parent sees no job, "Did the job?" or homework even when the copy holds them, in its accessible text too; a report
 * sent before TRAK-822 still reads; the coach's pop-up keeps its compact head. Synthetic names.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { ReportBody } from '@/components/coach/squad/PlayerReport'
import type { PlayerReport } from '@/lib/player-report'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'player-1084' } }) }))
vi.mock('@/lib/player-shirt', () => ({ usePlayerShirt: () => ({ data: { shirt: 8 } }) }))
afterEach(cleanup)

const six = (work_rate: number, technical: number, physical: number, coachability: number, attitude: number, tactical: number) =>
  ({ work_rate, technical, physical, coachability, attitude, tactical })
// October: the overall moves up from Steady to Good. One match played with a job, one not played without a score.
const REPORT = {
  squad_player_id: 'sq-1084', player_name: 'Alex Moreno', squad: 'U16', season_starts_on: '2026-08-01',
  period_from: '2026-09-28', report_day: '2026-10-25', last_report_day: '2026-09-27',
  assessments: [{ id: 'a-sep', day: '2026-09-27', ...six(6, 6, 6, 6, 6, 6) }, { id: 'a-oct', day: '2026-10-25', ...six(8, 7, 7, 9, 8, 7) }],
  before_season: null,
  matches: [
    { event_id: 'm1', day: '2026-10-04', opponent: 'Harbour FC', home_away: 'home', our_score: 2, their_score: 1,
      job: 'Win every header', played: true, did_job: 'partly', against_expectation: 'above' },
    { event_id: 'm2', day: '2026-10-18', opponent: 'Valley FC', home_away: 'away', our_score: null, their_score: null,
      job: 'Hold the line', played: false, did_job: null, against_expectation: null },
  ],
  objectives: [{ id: 'o1', title: 'Talk to the back line', at_last_report: 'some_progress', now: 'on_track', source: 'player', player_word: 'on_track' }],
  trainings: { attended: 7, total: 8 },
  scale: 'bands', next_period: { from: '2026-10-26', to: '2026-12-06' },
  next_objectives: [{ id: 'o2', title: 'Scan before you receive', source: 'coach' }],
  report_days: ['2026-09-27', '2026-10-25'],
  homework: [{ id: 'h1', area: 'technical', title: 'Wall passes, weaker foot', steps: 'Ten each side', per_week: 2, ends_on: '2026-12-06' }],
  last_homework: [{ area: 'physical', title: 'Skipping rope', per_week: 2, done: 6, total: 8 }],
} as unknown as PlayerReport

const CHAPTERS = ['Progress', 'Matchdays', 'Training', 'Coach’s note', 'From your coach', 'Up next']
const read = (reader: 'coach' | 'player' | 'parent', report = REPORT, extra: { bare?: boolean } = {}) =>
  render(<ReportBody report={report} name="Alex Moreno" note="A strong month." reader={reader} idp coach="Sam Reed" sentAt="2026-10-25T18:00:00Z" {...extra} />)
const order = () => screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent ?? '').filter(text => CHAPTERS.includes(text))

describe('TRAK-1084: one full report, read the same way by the coach, the player and a parent', () => {
  it("the story's order and its chapters' names, for every reader", () => {
    read('coach')
    expect(order()).toEqual(['Progress', 'Matchdays', 'Training', 'Coach’s note', 'Up next'])
    cleanup(); read('player')
    expect(order()).toEqual(['Progress', 'Matchdays', 'Training', 'From your coach', 'Up next'])
    cleanup(); read('parent')
    expect(order()).toEqual(['Progress', 'Matchdays', 'Training', 'Coach’s note', 'Up next'])
  })

  it("a takeaway the sent facts support: the band's move, in each reader's words", () => {
    read('coach')
    expect(within(screen.getByRole('article')).getByText(/^Up from Steady in /)).toBeInTheDocument()
    cleanup(); read('parent')
    expect(screen.getByText(/^Up from Steady in /)).toBeInTheDocument()
    // The player's opens his report as his story does: the period, his name, the line and his jersey.
    cleanup(); read('player')
    const top = screen.getByRole('heading', { name: 'Your game, Alex.' }).closest('section')!
    expect(within(top).getByText(/^Report period 28 Sept? to 25 Oct$/)).toBeInTheDocument()
    expect(within(top).getByText(/^Up from Steady in /)).toBeInTheDocument()
    // Beside his name the jersey is drawn, not read out twice (Jersey's `labelled`): his surname over his number.
    expect(top.querySelector('[data-jersey]')?.textContent).toMatch(/moreno.*8/i)
  })

  it('areas that moved up within the same band; none at all on a first report with nothing to compare', () => {
    const moved = { ...REPORT, assessments: [{ id: 'a-sep', day: '2026-09-27', ...six(7, 7, 7, 8, 6, 6) }, REPORT.assessments[1]] } as PlayerReport
    read('parent', moved)
    expect(screen.getByText(/^Alex moved up in .*Attitude/)).toBeInTheDocument()
    cleanup(); read('player', moved)
    expect(screen.getByText(/^You moved up in .*Attitude/)).toBeInTheDocument()
    const first = { ...REPORT, last_report_day: null, period_from: '2026-08-01', assessments: [REPORT.assessments[1]] } as PlayerReport
    cleanup(); read('coach', first)
    expect(screen.queryByText(/^(Up from|Down from|Same as|Alex moved up)/)).toBeNull()
  })

  it('every match as a ticket: the result, then his own part; never a made-up score', () => {
    read('coach')
    const [played, missed] = within(screen.getByRole('region', { name: 'Matchdays' })).getAllByRole('listitem')
    expect(within(played!).getByRole('heading', { name: 'Harbour FC', level: 4 })).toBeInTheDocument()
    expect(within(played!).getByText('2–1')).toBeInTheDocument()
    expect(within(played!).getByText('Win every header')).toBeInTheDocument()
    expect(within(played!).getByText('Did the job?')).toBeInTheDocument()
    expect(within(played!).getByText('Partly')).toBeInTheDocument()
    expect(within(played!).getByText('Above')).toBeInTheDocument()
    expect(within(missed!).getByText('Didn’t play')).toBeInTheDocument()
    expect(missed!.textContent).not.toMatch(/\d–\d/)
    // The player's own words on his ticket.
    cleanup(); read('player')
    const mine = within(screen.getByRole('region', { name: 'Matchdays' }))
    expect(mine.getByText('Your job')).toBeInTheDocument()
    expect(mine.getByText('You did part of your job')).toBeInTheDocument()
    expect(mine.getByText("You didn't play")).toBeInTheDocument()
  })

  it("a parent: no job, \"Did the job?\" or homework even when the copy holds them, read aloud or not", () => {
    const { container } = read('parent')
    const everything = container.innerHTML
    for (const kept of ['Win every header', 'Hold the line', 'Did the job', 'Partly', 'Your job', 'Wall passes', 'Ten each side', 'Skipping rope', 'Homework'])
      expect(everything).not.toContain(kept)
    // What a family may read: the published evaluation, the objective words, the note and the next objectives.
    expect(within(screen.getByRole('region', { name: 'Matchdays' })).getByText('Above')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /^Alex: Talk to the back line/ })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Coach’s note' })).getByText('A strong month.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Up next' })).getByText('Scan before you receive')).toBeInTheDocument()
  })

  it('the player and the coach: the homework done under Training, the homework set under Up next', () => {
    read('player')
    expect(within(screen.getByRole('region', { name: 'Training' })).getByText('Skipping rope')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Up next' })).getByText(/Wall passes, weaker foot/)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Training' })).queryByText(/Wall passes/)).toBeNull()
  })

  it('a report sent before TRAK-822 still reads: no next period, no scale, no homework', () => {
    const { scale: _s, next_period: _n, next_objectives: _o, report_days: _d, homework: _h, last_homework: _l, ...old } = REPORT
    for (const reader of ['player', 'parent'] as const) {
      read(reader, { ...old, objectives: [{ id: 'o1', title: 'Talk to the back line', at_last_report: 'some_progress', now: 'on_track' }] } as PlayerReport)
      expect(order()).toEqual(['Progress', 'Matchdays', 'Training', reader === 'player' ? 'From your coach' : 'Coach’s note'])
      expect(screen.getByText(/^Up from Steady in /)).toBeInTheDocument()
      cleanup()
    }
  })

  it("the coach's pop-up keeps its compact head: no header card, the takeaway first", () => {
    const { container } = read('coach', REPORT, { bare: true })
    expect(screen.queryByRole('article')).toBeNull()
    expect(container.firstElementChild?.firstElementChild?.textContent).toMatch(/^Up from Steady in /)
  })
})
