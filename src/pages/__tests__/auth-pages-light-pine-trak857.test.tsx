import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OnboardingPage from '../OnboardingPage'
import ParentOnboarding from '../ParentOnboarding'

/* TRAK-857 (Light Pine 7/9), the code, onboarding and invitation pages: the standard's buttons (Arc, 44 px), a gap
   between buttons side by side, Trak's checkbox instead of the browser's, a proper page for an unknown onboarding
   address, and no tinted circle on the parent access page. */
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, profile: null, loading: false, signIn: vi.fn(), signOut: vi.fn(), refreshProfile: vi.fn() }),
}))
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signInWithOtp: vi.fn(), getSession: async () => ({ data: { session: null }, error: null }) }, rpc: vi.fn() },
  SUPABASE_FUNCTIONS_URL: 'https://test.supabase.co/functions/v1', SUPABASE_PUBLISHABLE_KEY: 'test-key', SUPABASE_URL: 'https://test.supabase.co',
}))

afterEach(cleanup)

const source = (path: string) => readFileSync(join(__dirname, '..', '..', path), 'utf8')
const at = (path: string, route: string, page: JSX.Element) =>
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={page} /></Routes></MemoryRouter>)

describe('code, onboarding and invitation pages (TRAK-857)', () => {
  it.each(['pages/AuthCode.tsx', 'pages/OnboardingPage.tsx', 'pages/ParentOnboarding.tsx', 'components/parent/InvitedGuardianSetup.tsx', 'components/player/setup/SetupStep.tsx'])(
    '%s uses Arc\'s Button, not the old 40 px one', file => {
      expect(source(file)).not.toMatch(/@\/components\/ui\/button/)
      expect(source(file)).toMatch(/@\/components\/arc\/button\/button/)
    })

  it('puts a gap between the invitation page\'s buttons', () => {
    at('/parent-invite', '/parent-invite', <ParentOnboarding />)
    const send = screen.getByRole('button', { name: 'Send sign-in link' })
    const password = screen.getByRole('button', { name: 'Sign in with password' })
    expect(send.parentElement).toBe(password.parentElement)
    expect(send.parentElement?.className).toMatch(/\bgap-3\b/)
  })

  it('asks "Create a new parent account" with Trak\'s checkbox, not the browser\'s', () => {
    at('/parent-invite', '/parent-invite', <ParentOnboarding />)
    const box = screen.getByRole('checkbox', { name: 'Create a new parent account' })
    expect(box.tagName).not.toBe('INPUT')
    fireEvent.click(box)
    expect(box).toHaveAttribute('aria-checked', 'true')
  })

  it('gives an unknown onboarding address a heading and a way back', () => {
    at('/onboarding/nobody', '/onboarding/:role', <OnboardingPage />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Invalid role')
    expect(screen.getByRole('link', { name: /Back/ })).toHaveAttribute('href', '/')
  })

  it('draws the parent access icon without a tinted circle', () => {
    expect(source('pages/ParentInfoPage.tsx')).not.toMatch(/bg-primary\/10/)
  })
})
