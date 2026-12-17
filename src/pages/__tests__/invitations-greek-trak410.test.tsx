import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../tests/support/render-app'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { PasswordInput } from '@/components/ui/password-input'

/* TRAK-410 (Languages 5/8, part 2): the pages around joining. The set-up pages someone reaches from an invitation,
   the parent invitation page, Parent Access, and How Trak works for players and parents are in the language showing,
   and English is as it was. */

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

describe('TRAK-410: joining Trak, in Greek', () => {
  it('says who sets up staff accounts', async () => {
    await showLanguage('el')
    renderApp('/onboarding/coach')
    expect(await screen.findByRole('heading', { name: 'Λογαριασμοί προσωπικού' })).toBeInTheDocument()
    expect(screen.getByText(/^Τους λογαριασμούς προπονητών και ακαδημιών τους δημιουργεί το Trak/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Πίσω' })).toBeInTheDocument()
  })

  it('points a signed-out player to their invitation', async () => {
    await showLanguage('el')
    renderApp('/onboarding/player')
    expect(await screen.findByRole('heading', { name: 'Παίκτης' })).toBeInTheDocument()
    expect(await screen.findByText(/^Ανοίξτε την πρόσκληση που σας έστειλε η ακαδημία σας/)).toBeInTheDocument()
  })

  it('explains Parent Access', async () => {
    await showLanguage('el')
    renderApp('/parent-info')
    expect(await screen.findByRole('heading', { name: 'Πρόσβαση γονέα' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Πίσω στην αρχή' })).toBeInTheDocument()
  })

  it('asks a signed-out parent to verify the invited email, and offers a password instead', async () => {
    await showLanguage('el')
    renderApp('/parent-invite')
    expect(await screen.findByRole('heading', { name: 'Πρόσκληση γονέα' })).toBeInTheDocument()
    expect(screen.getByLabelText('Το email σας')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Αποστολή συνδέσμου σύνδεσης' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Σύνδεση με κωδικό' }))
    expect(screen.getByRole('button', { name: 'Σύνδεση' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Εμφάνιση: κωδικός' })).toBeInTheDocument()
  })

  it('shows How Trak works with the band words and the baseline in Greek', async () => {
    await showLanguage('el')
    renderApp('/how-it-works')
    expect(await screen.findByText('Ζώνες απόδοσης')).toBeInTheDocument()
    expect(screen.getByText('Πώς λειτουργεί το Trak')).toBeInTheDocument()
    expect(screen.getAllByText('Καλός').length).toBeGreaterThan(0)
    expect(screen.getByText('Βαθμός 7 – 9')).toBeInTheDocument()
    expect(screen.getByText('6,5')).toBeInTheDocument()
  })

  it('keeps How Trak works in English as it was', async () => {
    renderApp('/how-it-works')
    expect(await screen.findByText('Performance bands')).toBeInTheDocument()
    expect(screen.getByText('Rating 7 – 9')).toBeInTheDocument()
    expect(screen.getByText('6.5')).toBeInTheDocument()
    expect(screen.getByText('Solid positive — contributing well')).toBeInTheDocument()
  })

  it('names a password box\'s show button in the language showing', async () => {
    const { unmount } = render(<PasswordInput label="New password" value="" onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Show new password' })).toBeInTheDocument()
    unmount()
    await showLanguage('el')
    render(<PasswordInput label="Νέος κωδικός" value="" onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Εμφάνιση: νέος κωδικός' })).toBeInTheDocument()
  })
})
