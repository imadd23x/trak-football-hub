/**
 * Consent is 18 since #80, so on Monday every academy player is under the
 * threshold and a coach cannot assess them until a parent approves. The
 * database refuses (RLS WITH CHECK on the internal consent predicate), and this
 * screen used to show that refusal verbatim, after the coach had set six sliders:
 *
 *   Could not save assessment: new row violates row-level security policy
 *   for table "coach_assessments"
 *
 * The screen now asks the same predicate the policy evaluates when a player is
 * chosen, says why, and disables Save. A refusal at save time (consent
 * withdrawn mid-form) is translated rather than shown raw.
 */
import { nextButton, saveAssessment } from '../../../../tests/support/assess-steps'
import { it, expect, describe } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { pickOption } from '@/test/arc-select'

const COACH = { id: 'coach-1' }
const RLS_REFUSAL = { code: '42501', details: null, hint: null, message: 'new row violates row-level security policy for table "coach_assessments"' }

function setup({ consentRequired, insertRefused = false }: { consentRequired: boolean | 'error'; insertRefused?: boolean }) {
  signInAs(COACH)
  const calls = { consentChecks: [] as unknown[], inserts: 0 }
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', nationality: 'AE', invite_code: 'ABCD' }]),
    table('squad_players', [{ id: 'squad-1', coach_user_id: COACH.id, player_name: 'Omar Synthetic', position: 'Midfielder', linked_player_id: 'player-1' }]),
    table('coach_details', []), table('coach_assessments', []),
    http.post(`${SUPABASE_URL}/rest/v1/rpc/coach_squad_player_consent_required`, async ({ request }) => {
      calls.consentChecks.push(await request.json())
      if (consentRequired === 'error') return HttpResponse.json({ message: 'synthetic failure' }, { status: 500 })
      // After a refused save the screen re-asks; by then consent has been withdrawn.
      return HttpResponse.json(insertRefused ? calls.inserts > 0 : consentRequired)
    }),
    http.post(`${SUPABASE_URL}/rest/v1/coach_assessments`, () => {
      calls.inserts++
      return insertRefused
        ? HttpResponse.json(RLS_REFUSAL, { status: 403 })
        : HttpResponse.json([{ id: 'assess-1' }], { status: 201 })
    }),
  )
  return calls
}

async function choosePlayer() {
  renderApp('/coach/assess')
  const user = userEvent.setup()
  // TRAK-500: the player is all step 1 asks.
  await pickOption('Player', 'Omar Synthetic')
  return user
}

const saveButton = () => screen.getByRole('button', { name: /save assessment/i })
const toastText = () => [...document.querySelectorAll('[data-sonner-toast]')].map(t => t.textContent ?? '').join(' | ')

// TRAK-182: walking the steps adds real interaction; CI under load needs more than 5 s.
describe('CoachAssessPage and parental consent', { timeout: 20_000 }, () => {
  it('says a parent must approve, and disables Save, before the coach fills anything in', async () => {
    const calls = setup({ consentRequired: true })
    await choosePlayer()
    expect(await screen.findByText(/waiting for a parent/i)).toBeInTheDocument()
    expect(screen.getByText(/Omar Synthetic.*parent has approved/i)).toBeInTheDocument()
    expect(nextButton()).toBeDisabled()
    expect(calls.consentChecks).toContainEqual({ p_squad_player_id: 'squad-1' })
  })

  // Control: without it, the test above passes on a screen that always blocks.
  it('shows no notice and allows saving when no consent is needed', async () => {
    const calls = setup({ consentRequired: false })
    const user = await choosePlayer()
    await waitFor(() => expect(calls.consentChecks.length).toBeGreaterThan(0))
    expect(screen.queryByText(/waiting for a parent/i)).not.toBeInTheDocument()
    await saveAssessment()
    await waitFor(() => expect(calls.inserts).toBe(1))
  })

  // The database is the gate, not this check. If the check itself fails, do
  // not block the coach on a guess; the save will be refused if it must be.
  it('does not block when the consent check itself fails', async () => {
    setup({ consentRequired: 'error' })
    await choosePlayer()
    await waitFor(() => expect(nextButton()).toBeEnabled())
    expect(screen.queryByText(/waiting for a parent/i)).not.toBeInTheDocument()
  })

  it('translates a refusal at save time instead of showing the database error', async () => {
    const calls = setup({ consentRequired: false, insertRefused: true })
    const user = await choosePlayer()
    await saveAssessment()
    await waitFor(() => expect(calls.inserts).toBe(1))
    await waitFor(() => expect(toastText()).toMatch(/parent/i))
    expect(toastText()).not.toMatch(/row-level security/i)
    expect(await screen.findByText(/waiting for a parent/i)).toBeInTheDocument()
    // TRAK-182: the refusal lands on Review, where Save is now locked.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  // If the re-check after a refusal fails too, the screen cannot know why and
  // must not invent a reason (e.g. "you no longer have access").
  it('does not claim a reason when the re-check after a refusal also fails', async () => {
    const calls = setup({ consentRequired: 'error', insertRefused: true })
    const user = await choosePlayer()
    await saveAssessment()
    await waitFor(() => expect(calls.inserts).toBe(1))
    await waitFor(() => expect(toastText()).toMatch(/could not be confirmed/i))
    expect(toastText()).not.toMatch(/no longer have access|row-level security/i)
  })
})
