/**
 * TRAK-1118 (Report look 11/11): the Full report in the mockup's look, one page for the player, a parent and the coach.
 * The head: the period, the name, "Academy · U16 · Midfielder · #8" and the jersey. The coach's note as a quote with
 * the coach's name, and no quote without a note. The parts in the mockup's order. Each part's way into its chapter on
 * the player's copy only. A parent's copy keeps jobs and homework out. A thin report shows only the parts it has.
 * Greek words. Synthetic names.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ReportBody } from '@/components/coach/squad/PlayerReport'
import type { PlayerReport } from '@/lib/player-report'
import type { ReportAbout } from '@/components/player/story/FullReport'
import { showLanguage } from '@/lib/i18n'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'player-1118' } }) }))
vi.mock('@/lib/player-shirt', () => ({ usePlayerShirt: () => ({ data: { shirt: 8 } }) }))
afterEach(async () => { cleanup(); await showLanguage('en') })

const six = (n: number) => ({ work_rate: n, technical: n, physical: n, coachability: n, attitude: n, tactical: n })
const REPORT = {
  squad_player_id: 'sq-1118', player_name: 'Alex Moreno', squad: 'U16', season_starts_on: '2026-08-01',
  period_from: '2026-09-28', report_day: '2026-10-25', last_report_day: '2026-09-27',
  assessments: [{ id: 'a-sep', day: '2026-09-27', ...six(6) }, { id: 'a-oct', day: '2026-10-25', ...six(8) }],
  before_season: null,
  matches: [
    { event_id: 'm1', day: '2026-10-04', opponent: 'Harbour FC', home_away: 'home', our_score: 2, their_score: 1,
      job: 'Win every header', played: true, did_job: 'partly', against_expectation: 'above' },
    { event_id: 'm2', day: '2026-10-11', opponent: 'Valley FC', home_away: 'away', our_score: 0, their_score: 3,
      job: 'Hold the line', played: true, did_job: 'yes', against_expectation: 'met' },
    { event_id: 'm3', day: '2026-10-18', opponent: 'Riverside', home_away: 'home', our_score: null, their_score: null,
      job: null, played: false, did_job: null, against_expectation: null },
  ],
  objectives: [{ id: 'o1', title: 'Talk to the back line', at_last_report: 'some_progress', now: 'on_track', source: 'player', player_word: 'on_track' }],
  trainings: { attended: 7, total: 8 },
  scale: 'bands', next_period: { from: '2026-10-26', to: '2026-12-06' },
  next_objectives: [{ id: 'o2', title: 'Scan before you receive', source: 'coach' }],
  report_days: ['2026-09-27', '2026-10-25'],
  homework: [{ id: 'h1', area: 'technical', title: 'Wall passes, weaker foot', steps: 'Ten each side', per_week: 2, ends_on: '2026-12-06' }],
  last_homework: [{ area: 'physical', title: 'Skipping rope', per_week: 2, done: 6, total: 8 }],
} as unknown as PlayerReport
// No matches, no note, no homework.
const THIN = { ...REPORT, matches: [], homework: [], last_homework: [] } as PlayerReport
const ABOUT: ReportAbout = { academy: 'Synthetic Academy', position: 'Midfielder', shirt: 8 }

type Reader = 'coach' | 'player' | 'parent'
const read = (reader: Reader, { report = REPORT, noNote = false, about = ABOUT } = {}) =>
  render(<MemoryRouter><ReportBody report={report} name="Alex Moreno" note={noNote ? undefined : 'A strong month at the back.'} reader={reader} idp coach="Sam Reed"
    sentAt="2026-10-25T18:00:00Z" about={about} explore={reader === 'player' ? key => `/player/story/e1/${key}` : undefined} /></MemoryRouter>)
const parts = () => screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)
const part = (name: string) => within(screen.getByRole('region', { name }))

describe('TRAK-1118: the Full report in the mockup look', () => {
  it('the head: the period, the name, "Academy · U16 · Midfielder · #8" and the jersey', () => {
    read('player')
    const head = part('Full report')
    expect(head.getByRole('heading', { level: 2, name: 'Alex Moreno' })).toBeInTheDocument()
    expect(head.getByText(/^Report period 28 Sept? to 25 Oct$/)).toBeInTheDocument()
    expect(head.getByText('Synthetic Academy · U16 · Midfielder · #8')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Full report' }).textContent).toMatch(/moreno.*8/i)
    // No number or position known (a parent's copy has no number): the line leaves them out, no empty "·".
    cleanup(); read('parent', { about: { academy: 'Synthetic Academy', position: 'Midfielder', shirt: null } })
    expect(part('Full report').getByText('Synthetic Academy · U16 · Midfielder')).toBeInTheDocument()
  })

  it("the coach's note as a quote with the coach's name; no note, no quote", () => {
    read('parent')
    const quote = part('Coach’s note')
    expect(quote.getByText(/A strong month at the back\./)).toBeInTheDocument()
    expect(quote.getByText(/Sam Reed/)).toBeInTheDocument()
    cleanup(); read('parent', { noNote: true })
    expect(screen.queryByRole('region', { name: 'Coach’s note' })).toBeNull()
    expect(document.querySelector('blockquote')).toBeNull()
  })

  it("the parts in the mockup's order, each with what it holds", () => {
    read('player')
    expect(parts()).toEqual(['Progress', 'Training', 'Matchdays', 'What you worked on', 'Up next'])
    expect(part('Progress').getByText('Overall')).toBeInTheDocument()
    expect(part('Progress').getAllByText('Good').length).toBeGreaterThan(1)
    expect(part('Training').getByText('Skipping rope.')).toBeInTheDocument()
    expect(part('Matchdays').getByText('You played in 2 of 3 matches.')).toBeInTheDocument()
    expect(part('Matchdays').getByRole('heading', { level: 4, name: 'Harbour FC' })).toBeInTheDocument()
    expect(part('What you worked on').getByText('Talk to the back line')).toBeInTheDocument()
    expect(part('Up next').getByText(/^Next period: 26 Oct to 6 Dec$/)).toBeInTheDocument()
    expect(part('Up next').getByText('At home')).toBeInTheDocument()
  })

  it("the ways into the story on the player's copy only", () => {
    read('player')
    const links = screen.getAllByRole('link')
    expect(links.map(a => a.textContent)).toEqual(['Explore', 'Your goals', 'See matches', 'Select a focus'])
    expect(links.map(a => a.getAttribute('href'))).toEqual(['progress', 'training', 'matchdays', 'next'].map(k => `/player/story/e1/${k}`))
    for (const reader of ['parent', 'coach'] as const) {
      cleanup(); read(reader)
      expect(screen.queryAllByRole('link')).toEqual([])
    }
  })

  it("a parent's copy: the child's name in the words, no job, no homework", () => {
    const { container } = read('parent')
    expect(parts()).toEqual(['Progress', 'Training', 'Matchdays', 'What Alex worked on', 'Up next'])
    expect(part('Matchdays').getByText('Alex played in 2 of 3 matches.')).toBeInTheDocument()
    for (const kept of ['Win every header', 'Hold the line', 'Did the job', 'Skipping rope', 'Wall passes', 'At home'])
      expect(container.innerHTML).not.toContain(kept)
    // The coach sees the same parts the family gets, with the jobs and the homework.
    cleanup(); read('coach')
    expect(parts()).toEqual(['Progress', 'Training', 'Matchdays', 'What Alex worked on', 'Up next'])
    expect(part('Matchdays').getByText(/Win every header/)).toBeInTheDocument()
    expect(part('Up next').getByText('At home')).toBeInTheDocument()
  })

  it('a thin report, no matches, no note and no homework: only the parts it has', () => {
    read('player', { report: THIN, noNote: true })
    expect(parts()).toEqual(['Progress', 'Training', 'What you worked on', 'Up next'])
    expect(screen.queryByRole('region', { name: 'Coach’s note' })).toBeNull()
    expect(screen.queryByText('At home')).toBeNull()
    expect(screen.getAllByRole('link').map(a => a.textContent)).toEqual(['Explore', 'Your goals', 'Select a focus'])
  })

  it('in Greek', async () => {
    await showLanguage('el')
    read('player')
    expect(parts()).toEqual(['Πρόοδος', 'Προπόνηση', 'Αγώνες', 'Πάνω σε τι δούλεψες', 'Επόμενα'])
    expect(part('Αγώνες').getByText('Έπαιξες σε 2 από 3 αγώνες.')).toBeInTheDocument()
    expect(screen.getAllByRole('link').map(a => a.textContent)).toEqual(['Εξερεύνησε', 'Οι στόχοι σου', 'Δες τους αγώνες', 'Επίλεξε στόχο'])
    expect(part('Επόμενα').getByText('Στο σπίτι')).toBeInTheDocument()
  })
})
