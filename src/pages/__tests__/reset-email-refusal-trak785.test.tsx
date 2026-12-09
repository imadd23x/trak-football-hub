/**
 * TRAK-785: when the email service refuses a reset email (most often "wait before asking again"), it words the
 * refusal in English. An English sign-in screen shows those words as before; a Greek one says it in Greek.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { renderApp } from '../../../tests/support/render-app'
import { server } from '../../../tests/msw/server'
import { SUPABASE_URL } from '../../../tests/msw/supabase'

const REFUSAL = 'For security purposes, you can only request this after 37 seconds.'

beforeEach(() => {
  localStorage.clear()
  vi.stubEnv('DEV', false)
  server.use(http.post(`${SUPABASE_URL}/auth/v1/recover`, () =>
    HttpResponse.json({ code: 429, error_code: 'over_email_send_rate_limit', msg: REFUSAL }, { status: 429 })))
})
afterEach(async () => {
  cleanup()
  vi.unstubAllEnvs()
  await i18n.changeLanguage(SOURCE_LANGUAGE)
  localStorage.clear()
})

const askForReset = async (emailLabel: string, forgot: string) => {
  await userEvent.type(await screen.findByLabelText(emailLabel), 'striker7@example.test')
  await userEvent.click(screen.getByRole('button', { name: forgot }))
}

it('shows the email service\'s own words on an English screen, as before', async () => {
  renderApp('/')
  await askForReset('Email or username', 'Forgot password?')
  expect(await screen.findByText(REFUSAL)).toBeInTheDocument()
})

it('says it in Greek on a Greek screen', async () => {
  await showLanguage('el')
  renderApp('/')
  await askForReset('Email ή όνομα χρήστη', 'Ξεχάσατε τον κωδικό;')
  expect(await screen.findByText('Το email δεν στάλθηκε. Περιμένετε ένα λεπτό και δοκιμάστε ξανά.')).toBeInTheDocument()
  expect(screen.queryByText(REFUSAL)).not.toBeInTheDocument()
})
