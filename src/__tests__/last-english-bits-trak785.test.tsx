/**
 * TRAK-785: the last English a Greek screen still showed, now in the language showing. English is word for word as
 * before. Covered here: the clash sentence the database sends when two events overlap, the publish fallback, the
 * parent-invitation messages, the page a wrong address lands on, the "finishing account setup" screen, and the old
 * player match page (still live for academies without the new player frame). Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { clashMessage } from '@/lib/coach-events'
import { publishEvent } from '@/lib/event-publish'
import NotFound from '@/pages/NotFound'
import { RouteGuard } from '@/components/layout/RouteGuard'
import PlayerMatchDetail from '@/pages/player/PlayerMatchDetail'
import { server } from '../../tests/msw/server'
import { SUPABASE_URL } from '../../tests/msw/supabase'

const auth = vi.hoisted(() => ({
  user: { id: 'player-trak785' } as { id: string } | null,
  profile: { role: 'player', full_name: 'Synthetic Striker' } as { role: string, full_name: string } | null,
  loading: false,
}))
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ ...auth, signOut: vi.fn(), refreshProfile: vi.fn() }) }))
vi.mock('@/lib/games/reviews', () => ({ useReviews: () => ({ data: undefined }) }))
vi.mock('@/lib/event-emails', () => ({ askToEmailFamilies: vi.fn() }))

const endpoint = (name: string) => `${SUPABASE_URL}/rest/v1/${name}`

beforeEach(() => {
  auth.user = { id: 'player-trak785' }
  auth.profile = { role: 'player', full_name: 'Synthetic Striker' }
})
afterEach(async () => {
  cleanup()
  await i18n.changeLanguage(SOURCE_LANGUAGE)
  localStorage.clear()
})

/** The sentence the database raises (supabase/migrations/20261014180000_academy_time_zone.sql). */
const refusal = (title: string) => ({ code: 'P0001', message: `This overlaps ${title}, 18:00–19:30. Change the time or cancel one.` })

describe('TRAK-785: the clash sentence', () => {
  it('stays word for word in English, a coach\'s title with commas and apostrophes too', () => {
    for (const title of ['Training', 'vs Panionios', "Kids' game, finishing", 'Τελειώματα']) {
      expect(clashMessage(refusal(title))).toBe(refusal(title).message)
    }
  })

  it('is said in Greek on a Greek screen, with Trak\'s own titles in Greek and the coach\'s as typed', async () => {
    await showLanguage('el')
    expect(clashMessage(refusal('Training')))
      .toBe('Συμπίπτει με «Προπόνηση», 18:00–19:30. Αλλάξτε την ώρα ή ακυρώστε το ένα από τα δύο.')
    expect(clashMessage(refusal('vs Panionios'))).toContain('«εναντίον Panionios»')
    expect(clashMessage(refusal('Τελειώματα'))).toContain('«Τελειώματα»')
    expect(clashMessage(refusal("Kids' game, finishing"))).toContain("«Kids' game, finishing», 18:00–19:30")
  })

  it('shows a sentence it can\'t read as it came, and is no clash for any other refusal', async () => {
    await showLanguage('el')
    expect(clashMessage({ code: 'P0001', message: 'This overlaps something new' })).toBe('This overlaps something new')
    expect(clashMessage({ code: '23505', message: refusal('Training').message })).toBeNull()
    expect(clashMessage({ code: 'P0001', message: 'Only a coach can publish' })).toBeNull()
    expect(clashMessage(null)).toBeNull()
  })

  it('a publish that fails for another reason says so in the language showing', async () => {
    server.use(http.patch(endpoint('coach_calendar_events'), () => HttpResponse.json([])))
    await expect(publishEvent('event-1')).rejects.toThrow("Couldn't publish. Try again.")
    await showLanguage('el')
    await expect(publishEvent('event-1')).rejects.toThrow('Η δημοσίευση δεν έγινε. Δοκιμάστε ξανά.')
  })
})

describe('TRAK-785: sign-in and invitation messages', () => {
  // Each key and the English it replaced in the code, word for word.
  const replaced = [
    ['signIn:accountChangedRetry', 'Your account changed. Please try again.'],
    ['signIn:accountChangedSignIn', 'Your account changed. Please sign in again to finish setup.'],
    ['signIn:inviteErrUnread', 'Could not read your invitations. Please retry.'],
    ['signIn:inviteErrVerify', 'Verify your email before accepting an invitation.'],
    ['signIn:inviteErrWrongAccount', 'Sign in with the parent account that received the invitation.'],
    ['signIn:inviteErrNotYours', 'This invitation is not available for your account.'],
    ['signIn:inviteErrExpired', 'This invitation is unavailable or expired. Ask for a new invitation.'],
    ['signIn:inviteErrFullName', 'Enter your full name (2–80 characters).'],
    ['signIn:inviteErrSaveFailed', 'Could not save your account details. Please retry.'],
    ['signIn:signOutStillIn', 'Could not sign out. You are still signed in on this device. Check your connection and try again.'],
    ['coachSchedule:publishFailed', "Couldn't publish. Try again."],
  ] as const

  it('are the old English in English and Greek on a Greek screen', async () => {
    for (const [key, english] of replaced) expect(i18n.t(key)).toBe(english)
    await showLanguage('el')
    for (const [key, english] of replaced) {
      expect(i18n.t(key)).not.toBe(english)
      expect(i18n.t(key)).toMatch(/[α-ωά-ώ]/)
    }
    expect(i18n.t('signIn:inviteErrExpired')).toBe('Αυτή η πρόσκληση δεν είναι διαθέσιμη ή έχει λήξει. Ζητήστε νέα πρόσκληση.')
  })
})

describe('TRAK-785: screens', () => {
  it('a wrong address lands on a page in the language showing', async () => {
    const { unmount } = render(<MemoryRouter><NotFound /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: "We can't find that page" })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to Home' })).toHaveAttribute('href', '/')
    unmount()
    await showLanguage('el')
    render(<MemoryRouter><NotFound /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Δεν βρίσκουμε αυτή τη σελίδα' })).toBeInTheDocument()
    expect(screen.getByText('Η διεύθυνση μπορεί να είναι λάθος ή η σελίδα να έχει μετακινηθεί.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Μετάβαση στην Αρχική' })).toHaveAttribute('href', '/')
  })

  it('an account still being set up sees its screen in the language showing, never the page', async () => {
    auth.profile = null
    const guarded = () => render(<MemoryRouter><RouteGuard allowedRole="player"><p>Player home</p></RouteGuard></MemoryRouter>)
    const { unmount } = guarded()
    expect(screen.getByRole('heading', { name: 'Finishing account setup' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry setup' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    unmount()
    await showLanguage('el')
    guarded()
    expect(screen.getByRole('heading', { name: 'Ολοκλήρωση ρύθμισης λογαριασμού' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Νέα προσπάθεια' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Αποσύνδεση' })).toBeInTheDocument()
    expect(screen.queryByText('Player home')).not.toBeInTheDocument()
  })

  it('the old player match page reads in the language showing', async () => {
    server.use(http.get(endpoint('matches'), () => HttpResponse.json([{
      id: 'match-1', user_id: 'player-trak785', session_id: null, opponent: 'Panionios', created_at: '2026-10-12T10:00:00Z',
      match_date: '2026-10-12', team_score: 2, opponent_score: 1, computed_rating: 8, competition: 'League', venue: 'Home',
      position: 'ST', age_group: 'U16', minutes_played: 70, goals: 1, assists: 0,
    }])))
    const page = () => render(<MemoryRouter initialEntries={['/player/match/match-1']}>
      <Routes><Route path="/player/match/:id" element={<PlayerMatchDetail />} /></Routes>
    </MemoryRouter>)

    const { unmount } = page()
    expect(await screen.findByText('MATCH INFO')).toBeInTheDocument()
    for (const words of ['Competition', 'Venue', 'Position', 'Age Group', 'Minutes', 'Goals', 'Assists', 'vs Panionios', 'W']) {
      expect(screen.getByText(words)).toBeInTheDocument()
    }
    expect(screen.getByText(new Date('2026-10-12T10:00:00Z').toLocaleDateString('en-GB', {
      weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
    }))).toBeInTheDocument()
    unmount()

    await showLanguage('el')
    page()
    expect(await screen.findByText('ΣΤΟΙΧΕΙΑ ΑΓΩΝΑ')).toBeInTheDocument()
    for (const words of ['Διοργάνωση', 'Γήπεδο', 'Θέση', 'Ηλικιακή κατηγορία', 'Λεπτά', 'Γκολ', 'Ασίστ', 'με Panionios', 'Ν']) {
      expect(screen.getByText(words)).toBeInTheDocument()
    }
    expect(screen.getByText(/Οκτωβρίου 2026/)).toBeInTheDocument()
    expect(screen.queryByText('MATCH INFO')).not.toBeInTheDocument()
  })
})
