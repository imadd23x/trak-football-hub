import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { rpc, table } from '../../../../tests/msw/supabase'
import { localTodayISO, toInstant } from '@/lib/event-time'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { describeEventKit, KIT_COLLECTIONS, snapshotKit } from '@/lib/kit-templates'

/**
 * TRAK-792 part 2 (9 Dec): after part 1 went live, the coach's Schedule cards were the one screen left showing a
 * team kit's line as Trak saves it, in English, after a Greek "Εμφάνιση:". It now reads in the coach's language, as
 * on the event's page, the player's Home, the WhatsApp text, the emails and the calendar. English, and a kit the
 * coach typed, read exactly as before.
 *
 * TRAK-913 (Kostas, 19 Dec): the day's events became rows like Coming up, and the kit left the row for the event's
 * pop-up, which shows a typed kit's words under "Kit" ("Εμφάνιση") and draws a picked one.
 */

const COACH = { id: 'coach-1' }
const today = localTodayISO()
const redWhite = snapshotKit(KIT_COLLECTIONS.find(collection => collection.id === 'red-white')!.kits, 'home')

const row = (over: Record<string, unknown>) => ({
  coach_user_id: COACH.id, event_type: 'match', starts_at: toInstant(today, '18:00'), ends_at: null,
  event_date: today, start_time: '18:00:00', venue: 'Main Venue', opponent: 'Panionios', notes: null,
  published: true, source: 'manual', meet_time: null, kit: null, kit_snapshot: null, home_away: null,
  status: 'scheduled', cancel_reason: null, series_id: null, ...over,
})
/** A kit picked from Trak's kits: the event saves its English line and the kit itself. */
const PICKED = row({ id: 'picked-1', title: 'Cup tie', kit: describeEventKit(redWhite), kit_snapshot: redWhite })
/** A kit the coach typed: only the words. */
const TYPED = row({ id: 'typed-1', title: 'Friendly', opponent: null, start_time: '20:00:00', starts_at: toInstant(today, '20:00'), kit: 'Black and gold' })

beforeEach(() => {
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    table('coach_calendar_events', [PICKED, TYPED]),
    table('coach_sessions', []),
    table('squad_players', []),
    rpc('feature_on', () => true),
  )
})
afterEach(async () => { cleanup(); await i18n.changeLanguage(SOURCE_LANGUAGE); localStorage.clear() })

describe('TRAK-792 part 2: the kit line on the coach\'s Schedule', () => {
  it('is not on the row in English; the event\'s pop-up shows it', async () => {
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByText('Friendly', { selector: 'p' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Kit')).toBeInTheDocument()
    expect(within(sheet).getByText('Black and gold')).toBeInTheDocument()
    expect(screen.queryByText(/^Kit: /)).toBeNull()
  }, 20_000)

  it('is not on the row in Greek either; the pop-up names it in Greek, a typed kit as typed', async () => {
    await showLanguage('el')
    renderApp('/coach/schedule')
    await userEvent.click(await screen.findByText('Friendly', { selector: 'p' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText('Εμφάνιση')).toBeInTheDocument()
    expect(within(sheet).getByText('Black and gold')).toBeInTheDocument()
    expect(screen.queryByText(/^Εμφάνιση: /)).toBeNull()
    expect(screen.queryByText(/Red shirt/)).toBeNull()
  }, 20_000)
})
