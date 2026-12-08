import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../tests/support/render-app'
import { i18n, SOURCE_LANGUAGE } from '@/lib/i18n'

/* TRAK-412 (Kostas, 8 Dec): the pages an email's button opens have the sign-in page's English / Ελληνικά switch, so
   someone who opens a Greek email on a phone that has never used Trak can read the page in Greek. */

beforeEach(() => {
  localStorage.clear()
  vi.stubEnv('DEV', false)
})
afterEach(async () => {
  cleanup()
  vi.unstubAllEnvs()
  await i18n.changeLanguage(SOURCE_LANGUAGE)
  localStorage.clear()
})

describe('TRAK-412: the language switch on the pages emails open', () => {
  it.each(['/parent-invite', '/onboarding/parent', '/onboarding/player', '/reset-password'])('%s has it', async path => {
    renderApp(path)
    const greek = await screen.findByRole('button', { name: 'Ελληνικά' })
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(greek)
    expect(await screen.findByRole('group', { name: 'Γλώσσα' })).toBeInTheDocument()
    expect(localStorage.getItem('trak.language')).toBe('el')
  })

  it('the invitation page reads in Greek once switched', async () => {
    renderApp('/parent-invite')
    await userEvent.click(await screen.findByRole('button', { name: 'Ελληνικά' }))
    expect(await screen.findByText('Πρόσκληση γονέα')).toBeInTheDocument()
  })
})
