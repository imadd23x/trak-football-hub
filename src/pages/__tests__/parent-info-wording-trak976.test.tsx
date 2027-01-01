import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp } from '../../../tests/support/render-app'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'

/* TRAK-976 (the wording only, Tarek 1 Jan): Parent access tells a guardian how they really join. The academy's
   invitation comes to them, they approve, and then the child joins. It never sends them to their child for an invite,
   because a child has no account until a guardian approves (TRAK-101: there is no public player sign-up). */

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

describe('TRAK-976: Parent access says how a guardian joins', () => {
  it('in English: the academy emails the invitation, and the child joins after the approval', async () => {
    renderApp('/parent-info')
    expect(await screen.findByRole('heading', { name: 'Parent access' })).toBeInTheDocument()
    expect(screen.getByText(/^You join with the invitation your child's academy emails you\./)).toBeInTheDocument()
    expect(screen.getByText(/approve your child\. Your child can join once you approve\.$/)).toBeInTheDocument()
    expect(screen.getByText("Can't find the invitation? Ask your child's academy for a new one.")).toBeInTheDocument()
    expect(screen.queryByText(/from their child|Ask your child to send/)).not.toBeInTheDocument()
  })

  it('in Greek: the same, and never asks the child for an invite', async () => {
    await showLanguage('el')
    renderApp('/parent-info')
    expect(await screen.findByRole('heading', { name: 'Πρόσβαση γονέα' })).toBeInTheDocument()
    expect(screen.getByText(/^Μπαίνετε με την πρόσκληση που σας στέλνει με email η ακαδημία του παιδιού σας\./)).toBeInTheDocument()
    expect(screen.getByText('Δεν βρίσκετε την πρόσκληση; Ζητήστε νέα από την ακαδημία του παιδιού σας.')).toBeInTheDocument()
    expect(screen.queryByText(/από το παιδί τους|Ζητήστε από το παιδί σας/)).not.toBeInTheDocument()
  })
})
