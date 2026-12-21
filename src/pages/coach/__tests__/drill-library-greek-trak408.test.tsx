/**
 * TRAK-408 (Languages 3/8, last part): the Drill Library's screens in Greek: the home and a drill's page (TRAK-935:
 * Change any practice is gone). The drills' own wording (names, kinds, how to play) is TRAK-409, so it stays English here. Test people
 * are named after footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { LIBRARY } from '@/lib/training/library'

const COACH = { id: 'coach-408-library' }

beforeEach(async () => {
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Otto Rehhagel', invite_code: 'ABCD' }]),
    table('coach_details', [{ user_id: COACH.id, coach_role: 'Head Coach', team: 'U14', organization_id: 'org-1' }]),
    table('organizations', [{ id: 'org-1', name: 'Rehearsal FC', logo_url: null }]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, () => HttpResponse.json([])),
    table('coach_sessions', []), table('session_attendance', []), table('event_absences', []), table('training_plans', []),
    table('training_notes', []), table('training_plan_drafts', []), table('coach_drill_bookmarks', []), table('coach_drills', []),
    table('squad_players', Array.from({ length: 12 }, (_, i) => ({ id: `sp-${i}`, coach_user_id: COACH.id, player_name: `Player ${i}`, age_group: 'U14', status: 'active' }))),
    rpc('feature_on', () => true),
  )
  await showLanguage('el')
})
afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

describe('TRAK-408: the Drill Library in Greek', { timeout: 20_000 }, () => {
  // TRAK-929: Build a session over every drill. TRAK-935: in rows with Show all; the search, the filter, Saved drills.
  it('the home: Build a session, All drills with its count, the rows, Show all, the search, the filter and Saved drills', async () => {
    const user = userEvent.setup()
    renderApp('/coach/training/drills')
    expect(await screen.findByRole('region', { name: 'Φτιάξτε μια προπόνηση' })).toBeInTheDocument()
    const list = await screen.findByRole('region', { name: new RegExp(`^Όλες οι ασκήσεις\\s*${LIBRARY.length}$`) })
    const rows = ['Προετοιμασία', 'Τεχνική', 'Δεξιότητα', 'Συνθήκες αγώνα', 'Ατομική δουλειά', 'Τερματοφύλακες']
    await waitFor(() => expect(within(list).getAllByRole('heading', { level: 3 }).map(h => h.textContent?.replace(/\d+$/, ''))).toEqual(rows))
    expect(within(list).getAllByText('Εμφάνιση όλων').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /^Αποθηκευμένες ασκήσεις/ })).toHaveAttribute('aria-pressed', 'false')
    await user.click(screen.getByRole('button', { name: 'Όλες οι ασκήσεις' }))
    expect(within(await screen.findByRole('menu')).getAllByRole('menuitem').map(item => item.textContent?.replace(/\d+$/, '')))
      .toEqual(['Όλες οι ασκήσεις', 'Για τους στόχους σας', ...rows])
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Αναζήτηση ασκήσεων' }))
    await user.type(screen.getByRole('combobox', { name: 'Αναζήτηση ασκήσεων' }), 'zzzz')
    expect((await screen.findAllByText('Καμία άσκηση δεν ταιριάζει με «zzzz»')).length).toBeGreaterThan(0)
    expect(screen.queryByText(/No results|Try a shorter/)).toBeNull()
  })

  it("a drill's page: Players today, Easier, Harder, its sections and Add to training", async () => {
    renderApp(`/coach/training/drills/d/${LIBRARY[0].id}`)
    expect(await screen.findByRole('group', { name: 'Παίκτες σήμερα' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Πιο εύκολο/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Πιο δύσκολο/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Γιατί λειτουργεί' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Πώς παίζεται' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Τι να προσέξετε' })).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Προσθήκη σε προπόνηση/ })).toBeInTheDocument()
    expect(screen.queryByText('Players today')).toBeNull()
  })

  // TRAK-409: the drill's own words too.
  it("a drill's page shows the drill's name, how to play and watch for in Greek", async () => {
    renderApp('/coach/training/drills/d/lib-keep-the-ball')
    expect(await screen.findByRole('heading', { level: 1, name: 'Κράτα τη μπάλα' })).toBeInTheDocument()
    expect(await screen.findByText('Οι επιθετικοί κρατούν τη μπάλα όσο περισσότερο μπορούν.')).toBeInTheDocument()
    expect(screen.getByText('Οι παίκτες κινούνται πριν την πάσα, όχι μετά.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Keep the ball' })).toBeNull()
  })
})
