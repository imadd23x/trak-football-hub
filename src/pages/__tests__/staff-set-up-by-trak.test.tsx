/**
 * TRAK-12 (G3), decided 26 Sep (option (a)): staff are set up by Trak. The
 * database refuses a self-made coach or academy admin and any code-join
 * (#151). The screens must not offer what the backend refuses: no coach or
 * administrator self-signup, and no "enter your academy's code" on a coach's
 * profile. Real App, AuthProvider and SDK, with MSW behind them.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../tests/support/render-app'
import { signInAs } from '../../../tests/support/session'
import { server } from '../../../tests/msw/server'
import { table, SUPABASE_URL } from '../../../tests/msw/supabase'

afterEach(() => cleanup())

describe('TRAK-12: staff are set up by Trak', () => {
  it('"I am a…" offers player and parent signup only, and says who sets up staff', async () => {
    const user = userEvent.setup()
    renderApp('/')
    await user.click(await screen.findByRole('button', { name: /create account/i }))
    // Scoped to the "I am a…" panel: the dev quick-login panel has role buttons too.
    const panel = (await screen.findByText('I am a…')).parentElement as HTMLElement
    expect(within(panel).getByRole('button', { name: /^Player/ })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: /^Parent/ })).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: /^Coach/ })).toBeNull()
    expect(within(panel).queryByRole('button', { name: /^Administrator/ })).toBeNull()
    expect(within(panel).getByText(/Trak sets up coach and academy accounts/i)).toBeInTheDocument()
  })

  it.each(['coach', 'club'])('/onboarding/%s explains that Trak sets up staff, with no form', async role => {
    renderApp(`/onboarding/${role}`)
    expect(await screen.findByText(/Trak sets up coach and academy accounts/i)).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByText(/Registration/)).toBeNull()
  })

  it("a coach in no academy is told Trak sets it, with no code to type and no join request", async () => {
    const COACH = { id: 'coach-no-academy' }
    signInAs(COACH)
    const joins: string[] = []
    server.use(
      table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach Synthetic', invite_code: 'SYNTH1' }]),
      table('coach_details', [{ user_id: COACH.id, organization_id: null, current_club: null, team: null, coach_role: null }]),
      http.post(`${SUPABASE_URL}/rest/v1/rpc/join_organization`, ({ request }) => {
        joins.push(request.url)
        return HttpResponse.json(null)
      }),
    )
    // TRAK-418: the old Profile page is gone; its address opens Settings, whose Club row is read-only (TRAK-992: a row
    // with its own page; TRAK-459: with no line under its title).
    renderApp('/coach/profile')
    fireEvent.click(await screen.findByRole('link', { name: /^Club/ }))
    expect(await screen.findByRole('heading', { name: 'Club' })).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('TRK-XXXX')).toBeNull()
    expect(screen.queryByRole('button', { name: /^join$/i })).toBeNull()
    await waitFor(() => expect(joins).toEqual([]))
  })
})
