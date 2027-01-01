/**
 * TRAK-11 phase 4, TRAK-1052 (Player onboarding 8/11): a rostered player arrives at /onboarding/player signed in, with no
 * profile: from the code in the invitation the academy's roster sent (send-roster-invites), or with the login their
 * guardian made. Both open on the welcome. An invited player sets a password, a guardian's child checks their name, and
 * provision_my_profile admits them from the roster, which supplies their name, date of birth, academy and age group. The
 * coach's first question is next. Real App, AuthProvider and SDK, with MSW behind them. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { showLanguage } from '@/lib/i18n'
import { openedAt } from '@/lib/games/news'
import { renderApp } from '../../../tests/support/render-app'
import { signInAs } from '../../../tests/support/session'
import { server } from '../../../tests/msw/server'
import { rpc, rpcRows, SUPABASE_URL } from '../../../tests/msw/supabase'

const SLOW = { timeout: 8000 }
vi.setConfig({ testTimeout: 20_000 })
const PASSWORD = 'SyntheticOnly1!'
const REFUSED = (message: string) => ({ status: 403, body: { code: '42501', message, details: null, hint: null } })
const DOWN = { status: 503, body: { message: 'Synthetic unavailable', code: 'XX000', details: null, hint: null } }

let sequence = 0
let account: string
let provisioned: boolean
let passwordSet: unknown[]
let provisionCalls: unknown[]
let provisionAnswer: () => Record<string, unknown>
let passwordAnswer: () => Response | undefined
let rosterName: string | null | 'fail'
let consentRequired: boolean
let welcomes: number

const invited = () => signInAs({ id: account, email: `${account}@example.test`,
  user_metadata: { invited_as: 'player', child_first_name: 'Alexia', academy_name: 'Synthetic Academy' } })
const guardianMade = () => signInAs({ id: account, email: 'striker7@child.trakfootball.com', app_metadata: { trak_child_login: true } })

beforeEach(() => {
  account = `invited-child-${++sequence}`
  provisioned = false
  passwordSet = []
  provisionCalls = []
  provisionAnswer = () => { provisioned = true; return { ok: true } }
  passwordAnswer = () => undefined
  rosterName = 'Alexia Putellas'
  consentRequired = false
  invited()
  server.use(
    http.get(`${SUPABASE_URL}/rest/v1/profiles`, () => HttpResponse.json(provisioned
      ? [{ id: account, user_id: account, role: 'player', full_name: 'Alexia Putellas', nationality: null }] : [])),
    // The roster row is the player's own once they are admitted, also while a guardian's approval is missing.
    http.get(`${SUPABASE_URL}/rest/v1/squad_players`, () => HttpResponse.json(provisioned
      ? [{ id: 'sq-1052', coach_user_id: 'coach-1052', age_group: 'U16', position: 'Midfielder', status: 'active', created_at: '2026-12-29T08:00:00Z', player_reflections: [] }] : [])),
    http.put(`${SUPABASE_URL}/auth/v1/user`, async ({ request }) => {
      passwordSet.push(await request.json())
      return passwordAnswer() ?? HttpResponse.json({ id: account, aud: 'authenticated', role: 'authenticated', email: `${account}@example.test`,
        user_metadata: { invited_as: 'player', child_first_name: 'Alexia', academy_name: 'Synthetic Academy' } })
    }),
    rpc('provision_my_profile', args => { provisionCalls.push(args); return provisionAnswer() }),
    rpc('my_consent_status', () => ({ required: consentRequired, granted: !consentRequired, invited_parent: null })),
    rpc('my_roster_name', () => rosterName === 'fail' ? DOWN : rosterName),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame', 'idp'].includes(p_feature as string)),
    rpc('get_player_invites_for_current_user', () => []), rpc('family_training_history', () => []), rpc('my_month_challenges', () => ({})),
    rpcRows('child_events', []), rpcRows('child_training_plan', []), rpcRows('child_training_attendance', []), rpcRows('matches_for_player', []),
    rpcRows('family_academy', [{ name: 'Synthetic Academy', logo_url: null }]), rpcRows('my_tasks', []), rpcRows('season_plan_for_player', []),
    http.get(`${SUPABASE_URL}/rest/v1/:table`, () => HttpResponse.json([])),
    http.post(`${SUPABASE_URL}/rest/v1/telemetry_events`, () => HttpResponse.json(null, { status: 201 })),
  )
  welcomes = 0
  const push = window.history.replaceState.bind(window.history)
  vi.spyOn(window.history, 'replaceState').mockImplementation((state, title, url) => { if (String(url).includes('&welcome')) welcomes++; push(state, title, url) })
})
afterEach(async () => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); await showLanguage('en') })

const tap = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }, SLOW))
async function typePassword(password = PASSWORD, confirm = password) {
  await userEvent.type(await screen.findByLabelText('New password'), password)
  await userEvent.type(screen.getByLabelText('Confirm password'), confirm)
  await tap('Set password')
}
const firstQuestion = () => screen.findByRole('heading', { name: 'What are you best at?' }, SLOW)
const home = () => waitFor(() => expect(window.location.pathname + window.location.search).toBe('/player/home'), SLOW)
/** Its line is there before the name is, unseen, and fades in with it. */
const addedAs = () => waitFor(() => expect(screen.getByText("You're added as Alexia Putellas.")).toBeVisible(), SLOW)
const heading = (name: string) => screen.findByRole('heading', { name }, SLOW)

describe('a player invited by email (TRAK-1052)', () => {
  it('goes from the welcome to the password to question 1, and is admitted from the roster on the way', async () => {
    renderApp('/onboarding/player')
    expect(await heading('Welcome to the squad, Alexia.')).toHaveFocus()
    expect(screen.getByText('Synthetic Academy')).toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).toBeNull()
    await tap('Find my focus')

    expect(await heading('Set a password')).toHaveFocus()
    // TRAK-103 follow-up: the academy's name for them, so a wrong one is caught on day one. They type none.
    await addedAs()
    expect(screen.queryByRole('textbox')).toBeNull()
    await typePassword()

    expect(await firstQuestion()).toBeInTheDocument()
    expect(window.location.pathname + window.location.search).toBe('/player/home/self-reflection?joining')
    expect(passwordSet).toEqual([expect.objectContaining({ password: PASSWORD })])
    // No name, no guardian (G2) and no position: the roster supplies the rest.
    expect(provisionCalls).toEqual([{ p: { role: 'player', player_details: {} } }])
    // The welcome was this one: leaving the questions doesn't open Home's.
    await tap('Later')
    await home()
    expect(welcomes).toBe(0)
  })

  it('Maybe later still asks for the password, then goes Home, and the welcome doesn\'t come back', async () => {
    renderApp('/onboarding/player')
    await tap('Maybe later')
    await typePassword()
    await home()
    expect(provisionCalls).toHaveLength(1)
    await waitFor(() => expect(openedAt(account, account, 'welcome', 'sq-1052')).toBeDefined())
    expect(welcomes).toBe(0)
  })

  it('Back from the password opens the welcome again', async () => {
    renderApp('/onboarding/player')
    await tap('Maybe later')
    await heading('Set a password')
    await tap('Back')
    expect(await heading('Welcome to the squad, Alexia.')).toBeInTheDocument()
    await tap('Find my focus')
    await typePassword()
    expect(await firstQuestion()).toBeInTheDocument()
  })

  it('refuses a password that is too weak or does not match, by its field, without sending it', async () => {
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await typePassword('short')
    expect(await screen.findByRole('alert')).toHaveTextContent('Password must be at least 8 characters')
    expect(screen.getByLabelText('New password')).toHaveFocus()
    expect(screen.getByLabelText('New password')).toHaveAccessibleDescription('Password must be at least 8 characters')
    await userEvent.clear(screen.getByLabelText('New password'))
    await userEvent.clear(screen.getByLabelText('Confirm password'))
    expect(screen.queryByRole('alert')).toBeNull()
    await typePassword(PASSWORD, 'SyntheticOnly2!')
    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords do not match')
    expect(screen.getByLabelText('Confirm password')).toHaveFocus()
    expect(passwordSet).toEqual([])
  })

  it('a leaked password is the password\'s fault, and one already set is no fault (TRAK-109)', async () => {
    passwordAnswer = () => HttpResponse.json({ error_code: 'weak_password', msg: 'Synthetic' }, { status: 422 })
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await typePassword()
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('That password is too easy to guess')
    passwordAnswer = () => HttpResponse.json({ error_code: 'same_password', msg: 'Synthetic' }, { status: 422 })
    await tap('Set password')
    expect(await firstQuestion()).toBeInTheDocument()
  })

  it.each([
    ['not on the roster', REFUSED("Your academy hasn't added this email yet"), "Your academy hasn't added this email yet"],
    ['a guardian\'s approval is missing', REFUSED('Your parent or guardian needs to approve first'), 'Your parent or guardian needs to approve first'],
    ['the server is down', DOWN, "Couldn't finish setting up your account. Check your connection and try again."],
  ])('when the setup can\'t finish (%s) it says why, and Try again doesn\'t ask for the password twice', async (_, answer, why) => {
    const admits = provisionAnswer
    provisionAnswer = () => answer
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await typePassword()
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent(why)
    expect(await heading('Your password is set')).toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).toBeNull()
    expect(window.location.pathname).toBe('/onboarding/player')
    provisionAnswer = admits
    await tap('Try again')
    expect(await firstQuestion()).toBeInTheDocument()
    expect(passwordSet).toHaveLength(1)
  })

  it('with no connection at all it says to check it, and Try again finishes', async () => {
    // Lost once the password is saved: from then on every call fails, the first one too.
    let offline = false
    server.use(http.all(`${SUPABASE_URL}/*`, () => offline ? HttpResponse.error() : undefined))
    passwordAnswer = () => { offline = true; return undefined }
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await typePassword()
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('Check your connection and try again.')
    offline = false
    await tap('Try again')
    expect(await firstQuestion()).toBeInTheDocument()
  })

  it('left halfway, it goes on from there: the password isn\'t asked again, nor the welcome, and Later is still Later', async () => {
    const admits = provisionAnswer
    provisionAnswer = () => DOWN
    renderApp('/onboarding/player')
    await tap('Maybe later')
    await typePassword()
    await screen.findByRole('alert', {}, SLOW)
    cleanup()
    sessionStorage.clear() // the tab was closed
    provisionAnswer = admits
    renderApp('/')
    expect(await heading('Your password is set')).toBeInTheDocument()
    await addedAs()
    await tap('Finish setup')
    await home()
    expect(passwordSet).toHaveLength(1)
    // Never the password itself.
    expect(JSON.stringify({ ...localStorage })).not.toContain(PASSWORD)
  })

  it('left at the password, it opens on the password', async () => {
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await heading('Set a password')
    cleanup()
    renderApp('/onboarding/player')
    expect(await heading('Set a password')).toBeInTheDocument()
  })

  it('someone who has just reset their password sees the welcome and isn\'t asked for another (TRAK-109)', async () => {
    sessionStorage.setItem('trak:password-set', account)
    renderApp('/onboarding/player')
    await tap('Find my focus')
    expect(await heading('Your password is set')).toBeInTheDocument()
    await addedAs()
    await tap('Finish setup')
    expect(await firstQuestion()).toBeInTheDocument()
    expect(passwordSet).toEqual([])
  })

  it('a player who can\'t be asked yet goes Home, and doesn\'t get the welcome again once they can', async () => {
    consentRequired = true
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await typePassword()
    await home()
    await waitFor(() => expect(openedAt(account, account, 'welcome', 'sq-1052')).toBeDefined())
    cleanup()
    consentRequired = false
    renderApp('/player/home')
    await screen.findByRole('navigation', {}, SLOW)
    await home()
    expect(welcomes).toBe(0)
  })

  it.each([['fails', 'fail'], ['finds no roster name', null]] as const)('CONTROL when the name read %s, setup still finishes without it', async (_what, answer) => {
    rosterName = answer
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await heading('Set a password')
    expect(screen.queryByText(/You're added as \w/)).toBeNull()
    await typePassword()
    expect(await firstQuestion()).toBeInTheDocument()
  })

  it('reads in Greek, and the language can be switched on the welcome and after it', async () => {
    renderApp('/onboarding/player')
    await heading('Welcome to the squad, Alexia.')
    await userEvent.click(screen.getByRole('button', { name: 'Ελληνικά' }))
    expect(await heading('Καλώς ήρθες στην ομάδα, Alexia.')).toBeInTheDocument()
    await tap('Βρες τον στόχο σου')
    expect(await heading('Όρισε έναν κωδικό')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument()
  })

  // TRAK-101: there is no public player signup; a signed-out visitor is
  // pointed to their invitation instead of being given a form.
  it('CONTROL someone who is not signed in gets no signup form, only a pointer to their invitation', async () => {
    localStorage.clear()
    renderApp('/onboarding/player')
    expect(await screen.findByText(/Open the invitation your academy emailed you/)).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Email')).toBeNull()
    expect(screen.queryByRole('heading', { name: /Welcome/ })).toBeNull()
  })
})

describe('a player whose guardian made their login (TRAK-1052)', () => {
  beforeEach(guardianMade)

  it('goes from the welcome to "Is this you?" to question 1, with no password', async () => {
    renderApp('/onboarding/player')
    // The login carries no name, so it is the roster's.
    expect(await heading('Welcome to the squad, Alexia.')).toBeInTheDocument()
    await tap('Find my focus')
    expect(await heading('Is this you?')).toHaveFocus()
    expect(screen.getByText('Alexia Putellas')).toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).toBeNull()
    await userEvent.click(screen.getByRole('combobox', { name: 'Position (optional)' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Midfielder' }))
    await tap('Finish setup')
    expect(await firstQuestion()).toBeInTheDocument()
    expect(provisionCalls).toEqual([{ p: { role: 'player', player_details: { position: 'Midfielder' } } }])
    expect(passwordSet).toEqual([])
    expect(document.body.textContent).not.toContain('child.trakfootball.com')
  })

  it('"That’s not my name" says who can change it, and the setup can\'t be finished while it is open', async () => {
    renderApp('/onboarding/player')
    await tap('Maybe later')
    const not = await screen.findByRole('button', { name: 'That’s not my name' }, SLOW)
    expect(not).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(not)
    expect(not).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/ask your academy to check the team list/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Finish setup' })).toBeDisabled()
    await userEvent.click(not)
    await tap('Finish setup')
    await home()
    // No position chosen: none is sent.
    expect(provisionCalls).toEqual([{ p: { role: 'player', player_details: {} } }])
  })

  it('when the setup can\'t finish it says why, on the same screen, and offers Try again', async () => {
    const admits = provisionAnswer
    provisionAnswer = () => REFUSED('Your parent or guardian needs to approve first')
    renderApp('/onboarding/player')
    await tap('Find my focus')
    await tap('Finish setup')
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('Your parent or guardian needs to approve first')
    expect(await heading('Is this you?')).toBeInTheDocument()
    provisionAnswer = admits
    await tap('Try again')
    expect(await firstQuestion()).toBeInTheDocument()
  })

  it('CONTROL when the name read fails, it asks nothing about the name and setup still finishes', async () => {
    rosterName = 'fail'
    renderApp('/onboarding/player')
    expect(await heading('Welcome to the squad.')).toBeInTheDocument()
    await tap('Find my focus')
    expect(await screen.findByText('Your academy has your name, date of birth and age group.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Is this you?' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'That’s not my name' })).toBeNull()
    await tap('Finish setup')
    expect(await firstQuestion()).toBeInTheDocument()
  })
})
