import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LandingPage from '../LandingPage'

/* TRAK-857 (Light Pine 7/9): sign-in, Create account and reset password in light Pine. No glow behind the logo (on a
   phone the reset page's glow pushed the page 15 px wider than the screen), no small capitals, fields with the
   standard's 3:1 edge, and the two account choices as the same plain card. */
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, profile: null, loading: false, signIn: vi.fn() }),
}))

afterEach(cleanup)

const PAGES = ['LandingPage.tsx', 'ResetPassword.tsx']
// The localhost-only dev panel at the end of the sign-in page isn't part of the product.
const product = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8').split('function DevLoginPanel')[0]

describe('sign-in and reset password (TRAK-857)', () => {
  it.each(PAGES)('%s draws no glow and no small capitals', file => {
    const source = product(file)
    expect(source).not.toMatch(/radial-gradient/)
    expect(source).not.toMatch(/uppercase/)
  })

  it.each(PAGES)('%s gives its text boxes the 3:1 edge', file => {
    expect(product(file)).toMatch(/border-line-strong/)
  })

  it('sign-in fields have the 3:1 edge, 12 px corners and a sentence-case label while typing', () => {
    render(<MemoryRouter><LandingPage /></MemoryRouter>)
    const email = screen.getByLabelText('Email or username')
    expect(email.className).toMatch(/\bborder-line-strong\b/)
    expect(email.className).toMatch(/\brounded-xl\b/)
    fireEvent.change(email, { target: { value: 'someone@example.test' } })
    const label = screen.getByText('Email or username')
    expect(label.style.textTransform).not.toBe('uppercase')
    expect(parseFloat(label.style.fontSize)).toBeGreaterThanOrEqual(12)
  })

  it('Create account shows Player and Parent as the same plain card', () => {
    render(<MemoryRouter><LandingPage /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
    const [player, parent] = [/^Player/, /^Parent/].map(name => screen.getByRole('button', { name }))
    expect(player.className).toBe(parent.className)
    expect(player.getAttribute('style')).toBe(parent.getAttribute('style'))
    expect(player.className).toMatch(/bg-surface/)
  })
})
