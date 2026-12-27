/**
 * TRAK-797 (Kostas, 12 Dec): the season plan's steps each have their own address (TRAK-352), and the trail took each
 * one for a new page: on Share it read "Home / Season plan / Season plan / Season plan / Season plan". A step is the same
 * page, as a ?tab= or ?step= is (TRAK-334), so every step reads "Home / Season plan", and a page opened from a step
 * shows one "Season plan" crumb.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { CoachTrail, CoachTrailProvider } from '@/components/coach/CoachTrail'
import { samePage } from '@/lib/coach-places'
import { asUprightTablet } from '@/test/upright-tablet'

// TRAK-982: a phone shows only the way back; these checks read the whole trail, as an upright tablet shows it.
asUprightTablet()

afterEach(cleanup)

function Page({ name, next }: { name: string; next?: { label: string; to: string }[] }) {
  const navigate = useNavigate()
  return <main>
    <CoachTrail current={name} />
    {next?.map(link => <button key={link.to} onClick={() => navigate(link.to)}>{link.label}</button>)}
  </main>
}

const STEPS = [
  { label: 'Positions', to: '/coach/season-plan/positions' },
  { label: 'Player objectives', to: '/coach/season-plan/objectives' },
  { label: 'Share', to: '/coach/season-plan/share' },
  { label: 'A player', to: '/coach/squad/player/sp-1' },
]

function App() {
  return <MemoryRouter initialEntries={['/coach/home']}>
    <CoachTrailProvider tabs={['/coach/home', '/coach/squad']}>
      <Routes>
        <Route path="/coach/home" element={<Page name="Home" next={[{ label: 'Season plan', to: '/coach/season-plan' }]} />} />
        <Route path="/coach/season-plan/*" element={<Page name="Season plan" next={STEPS} />} />
        <Route path="/coach/squad/player/:id" element={<Page name="Andrea Pirlo" next={[{ label: 'Back to Positions', to: '/coach/season-plan/positions' }]} />} />
      </Routes>
    </CoachTrailProvider>
  </MemoryRouter>
}

/** The crumbs as the coach reads them, once a crumb that left has faded out (Arc's breadcrumb animates it away). */
const crumbs = () => within(screen.getByRole('navigation', { name: 'Breadcrumb trail' })).getAllByRole('listitem').map(item => item.textContent)

describe('TRAK-797: the season plan\'s steps are one page in the trail', () => {
  it('every step reads Home / Season plan', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Season plan' }))
    expect(crumbs()).toEqual(['Home', 'Season plan'])
    for (const step of ['Positions', 'Player objectives', 'Share']) {
      await user.click(screen.getByRole('button', { name: step }))
      await waitFor(() => expect(crumbs(), step).toEqual(['Home', 'Season plan']))
    }
  })

  it('a page opened from a step shows one Season plan crumb, and going on to another step from it ends the trail there', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Season plan' }))
    await user.click(screen.getByRole('button', { name: 'Share' }))
    await user.click(screen.getByRole('button', { name: 'A player' }))
    expect(crumbs()).toEqual(['Home', 'Season plan', 'Andrea Pirlo'])
    await user.click(screen.getByRole('button', { name: 'Back to Positions' }))
    await waitFor(() => expect(crumbs()).toEqual(['Home', 'Season plan']))
  })

  it('only the season plan is stepped: other addresses stay pages of their own', () => {
    expect(samePage('/coach/season-plan', '/coach/season-plan/share')).toBe(true)
    expect(samePage('/coach/season-plan/edit/season', '/coach/season-plan')).toBe(true)
    expect(samePage('/coach/season-plan', '/coach/season-planner')).toBe(false)
    expect(samePage('/coach/matches', '/coach/matches/ev-1')).toBe(false)
  })
})
