/**
 * TRAK-1119: a parent's Full report shows the child's shirt number, in the head and on the jersey, as the player's copy
 * does. The page asks for the selected child's number (the parents' RLS rules let a linked parent read it). A child with
 * no number gets no "#". Synthetic names.
 */
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { FamilyReport as SentCopy, PlayerReport } from '@/lib/player-report'
import FamilyReport from '@/pages/FamilyReport'

const CHILDREN = { 'child-a': { name: 'Alex Moreno', shirt: 8 }, 'child-b': { name: 'Sam Moreno', shirt: null } } as const
type ChildId = keyof typeof CHILDREN
let selected: ChildId = 'child-a'

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'parent-1119' } }) }))
vi.mock('@/contexts/ParentChildrenContext', () => ({
  useParentChildren: () => ({ selectedChild: { id: selected, name: CHILDREN[selected].name }, parentId: 'parent-1119', loading: false, error: null }),
}))
vi.mock('@/components/parent/ParentFamily', () => ({ ParentFamilyContent: ({ children }: { children: ReactNode }) => <>{children}</> }))
vi.mock('@/components/trak', async importActual => ({ ...(await importActual<object>()), MobileShell: ({ children }: { children: ReactNode }) => <>{children}</>, NavBar: () => null }))
vi.mock('@/components/trak/FamilyFrame', async importActual => ({ ...(await importActual<object>()), useFamilyAcademy: () => ({ name: 'Synthetic Academy' }) }))
vi.mock('@/components/trak/parked', async importActual => ({ ...(await importActual<object>()), useFamilyFeature: () => false }))
vi.mock('@/lib/my-season', () => ({ useMySeason: () => ({ data: undefined }) }))
vi.mock('@/lib/games/news', async importActual => ({ ...(await importActual<object>()), wasOpened: () => true }))
// The number as the roster or sign-up gives it, per child; nothing asked, nothing given.
const asked: (string | undefined)[] = []
vi.mock('@/lib/player-shirt', () => ({
  usePlayerShirt: (id?: string) => { asked.push(id); return { data: id && id in CHILDREN ? { shirt: CHILDREN[id as ChildId].shirt, squad: 'U16' } : undefined } },
}))
vi.mock('@/lib/player-report', async importActual => ({
  ...(await importActual<object>()),
  useReportShown: () => {},
  useFamilyReports: (child: ChildId) => ({ isPending: false, isError: false, data: [copy(child)] }),
}))

const copy = (child: ChildId): SentCopy => ({
  evaluation_id: 'e-1119', sent_at: '2026-10-25T18:00:00Z', note: '', coachName: 'Sam Reed',
  report: {
    squad_player_id: `sq-${child}`, player_name: CHILDREN[child].name, squad: 'U16', season_starts_on: '2026-08-01',
    period_from: '2026-09-28', report_day: '2026-10-25', last_report_day: null, before_season: null,
    assessments: [], matches: [], objectives: [], trainings: { attended: 7, total: 8 }, scale: 'bands', next_period: null,
    next_objectives: [], report_days: ['2026-10-25'], homework: [], last_homework: [],
  } as unknown as PlayerReport,
}) as SentCopy

const open = (child: ChildId) => {
  selected = child
  return render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={['/parent/report/e-1119']}>
      <Routes><Route path="/parent/report/:evaluationId" element={<FamilyReport as="parent" />} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>)
}
const head = () => within(screen.getByRole('region', { name: 'Full report' }))

afterEach(() => { cleanup(); asked.length = 0 })

describe("TRAK-1119: a parent's Full report shows the child's shirt number", () => {
  it('the head and the jersey carry the selected child\'s number', async () => {
    open('child-a')
    expect(await head().findByText('Synthetic Academy · U16 · #8')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Full report' }).textContent).toMatch(/moreno.*8/i)
    expect(asked).toContain('child-a')
  })

  it('another child selected: that child\'s number, and none when the child has none', async () => {
    open('child-b')
    expect(await head().findByText('Synthetic Academy · U16')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Full report' }).textContent).not.toMatch(/#/)
    expect(asked).toContain('child-b')
    expect(asked).not.toContain('child-a')
  })
})
