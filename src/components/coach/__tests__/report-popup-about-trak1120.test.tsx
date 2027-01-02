/**
 * TRAK-1120: report day's report pop-up shows the player's position and shirt number in the report's head, as Squad's
 * report does, in Preview and for a sent report. A player with no position or number: that part is left out, with no
 * empty "·". Synthetic names.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReportPopup, type ReportEntry } from '@/components/coach/squad/PlayerReport'
import type { ReportAbout } from '@/components/player/story/FullReport'
import type { PlayerReport } from '@/lib/player-report'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'coach-1120' }, profile: { full_name: 'Sam Reed' } }) }))
vi.mock('@/lib/player-shirt', () => ({ usePlayerShirt: () => ({ data: undefined }) }))
vi.mock('@/components/trak/parked', async importActual => ({ ...(await importActual<object>()), useFeature: () => false }))
vi.mock('@/components/coach/training/useTraining', async importActual => ({ ...(await importActual<object>()), useAcademyName: () => ({ data: 'Synthetic Academy' }) }))
vi.mock('@/lib/player-report', async importActual => ({
  ...(await importActual<object>()),
  loadPlayerReport: async () => REPORT,
  loadSentReports: async () => [{ evaluation_id: 'e-1120', sent_at: '2026-10-25T18:00:00Z', report: REPORT, note: '' }],
}))

const REPORT = {
  squad_player_id: 'sq-1120', player_name: 'Alex Moreno', squad: 'U16', season_starts_on: '2026-08-01',
  period_from: '2026-09-28', report_day: '2026-10-25', last_report_day: null, before_season: null,
  assessments: [], matches: [], objectives: [], trainings: { attended: 7, total: 8 }, scale: 'bands', next_period: null,
  next_objectives: [], report_days: ['2026-10-25'], homework: [], last_homework: [],
} as unknown as PlayerReport
const ENTRY = { ratings: {}, progress: {}, note: '' } as unknown as ReportEntry

const open = (about: ReportAbout, preview: boolean) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <MemoryRouter>
    <ReportPopup open onClose={() => {}} playerId="sq-1120" name="Alex Moreno" coachId="coach-1120" reportDay="2026-10-25" lastReportDay={null}
      entry={preview ? ENTRY : undefined} about={about} />
  </MemoryRouter>
</QueryClientProvider>)
const head = async () => within(await screen.findByRole('region', { name: 'Full report' }))

afterEach(cleanup)

describe("TRAK-1120: the report pop-up's head has the position and number", () => {
  for (const preview of [true, false]) {
    it(`${preview ? 'Preview' : 'a sent report'}: "Academy · U16 · Midfielder · #8" and the number on the jersey`, async () => {
      open({ position: 'Midfielder', shirt: 8 }, preview)
      expect((await head()).getByText('Synthetic Academy · U16 · Midfielder · #8')).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'Full report' }).textContent).toMatch(/moreno.*8/i)
    })
  }

  it('no position and no number: both left out, no empty "·"', async () => {
    open({ position: null, shirt: null }, true)
    expect((await head()).getByText('Synthetic Academy · U16')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Full report' }).textContent).not.toMatch(/#|·\s*·|·\s*$/)
  })
})
