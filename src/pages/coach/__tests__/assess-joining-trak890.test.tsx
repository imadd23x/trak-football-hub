/**
 * TRAK-890 (index TRAK-888): on Assess player, step 1, the coach sees what the player said on joining their squad:
 * best at, finds hard (and why), and what they want to work on with its band. The picker marks who has answered. A
 * player who hasn't answered gets no card.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { pickOption } from '@/test/arc-select'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CoachAssessPage from '@/pages/coach/CoachAssessPage'
import { ReflectionCard } from '@/components/coach/season-plan/ReflectionParts'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL } from '../../../../tests/msw/supabase'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const auth = vi.hoisted(() => ({ user: { id: 'coach-a' }, profile: { full_name: 'Coach A' } }))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/lib/telemetry', () => ({ trackEvent: vi.fn(), startTimer: () => () => 100 }))

const endpoint = (table: string) => `${SUPABASE_URL}/rest/v1/${table}`
let reflectionQuery: string | null

beforeEach(() => {
  reflectionQuery = null
  server.use(
    http.get(endpoint('squad_players'), () => HttpResponse.json([
      { id: 'pedri', player_name: 'Pedri Gonzalez', age_group: 'U16', position: 'Midfielder' },
      { id: 'gavi', player_name: 'Pablo Gavi', age_group: 'U16', position: 'Midfielder' },
    ])),
    http.get(endpoint('player_reflections'), ({ request }) => {
      reflectionQuery = new URL(request.url).searchParams.get('report_day')
      return HttpResponse.json([{ squad_player_id: 'pedri', objectives: [], best: ['a_dribbling', 'own:Left foot'], hard: ['a_headers'],
        hard_why: "I'm not sure of my timing", next_title: 'Win more headers', next_band: 'physical', next_position: null, sent_at: '2026-12-10T09:00:00Z' }])
    }),
    http.get(endpoint('coach_assessments'), () => HttpResponse.json(null)),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/coach_squad_player_consent_required`, () => HttpResponse.json(false)),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/feature_on`, () => HttpResponse.json(false)),
    http.get(endpoint('season_plans'), () => HttpResponse.json(null)),
    http.get(endpoint('player_objectives'), () => HttpResponse.json([])),
  )
})
afterEach(() => cleanup())

function showForm() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/coach/assess']}><Routes>
    <Route path="/coach/assess" element={<CoachAssessPage />} />
  </Routes></MemoryRouter></QueryClientProvider>)
}

describe('TRAK-890: the joining answers on Assess player', { timeout: 30_000 }, () => {
  it('marks who has answered, and shows their three answers above the bands', async () => {
    showForm()
    await waitFor(() => expect(reflectionQuery).toBe('is.null'))
    await pickOption('Player', 'Pedri Gonzalez · self-reflection in')
    const card = await screen.findByRole('region', { name: "Pedri's self-reflection" })
    expect(card).toHaveTextContent('Best at')
    // Saved as keys, or own words after "own:"; the coach reads words (live check, 18 Dec: keys showed).
    expect(card).toHaveTextContent('Dribbling at a defenderLeft foot')
    expect(card).not.toHaveTextContent(/a_|own:/)
    expect(card).toHaveTextContent('Found hard, or stays away from')
    expect(card).toHaveTextContent('Going up for headers')
    expect(card).toHaveTextContent("I'm not sure of my timing")
    expect(card).toHaveTextContent('Wants to work on · Physical')
    expect(card).toHaveTextContent('Win more headers')
    // Reading only: no Add, as on report day.
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
    // The card sits above the bands.
    const slider = await screen.findByRole('slider', { name: 'Technical' })
    expect(card.compareDocumentPosition(slider) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("a player who hasn't answered: no card, no empty box", async () => {
    showForm()
    await waitFor(() => expect(reflectionQuery).toBe('is.null'))
    await pickOption('Player', 'Pablo Gavi')
    expect(await screen.findByRole('slider', { name: 'Technical' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /self-reflection/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Not in yet')).not.toBeInTheDocument()
  })
})

// The same card on report day read the keys too; one fix in the card serves both.
it('report day: the self-reflection card shows words, not saved keys', () => {
  render(<ReflectionCard name="Pedri" squad="U16" added={false} onAdd={() => true} reflection={{ squad_player_id: 'pedri', objectives: [],
    best: ['a_playingForward', 'Reading the game'], hard: ['a_pressing', 'own:Talking'], hard_why: null, next_title: null, next_band: null, next_position: null,
    sent_at: '2026-12-10T09:00:00Z' } as never} />)
  const card = screen.getByRole('region', { name: "Pedri's self-reflection" })
  // Rows saved before the keys hold the words themselves.
  expect(card).toHaveTextContent('Went bestPlaying forwardReading the game')
  expect(card).toHaveTextContent('PressingTalking')
  expect(card).not.toHaveTextContent(/a_|own:/)
})
