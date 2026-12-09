import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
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
const TYPED = row({ id: 'typed-1', title: 'Friendly', start_time: '20:00:00', starts_at: toInstant(today, '20:00'), kit: 'Black and gold' })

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
  it('reads as before in English', async () => {
    renderApp('/coach/schedule')
    expect(await screen.findByText('Kit: Home kit: Red shirt with white stripes, white trim, white shorts, red socks')).toBeInTheDocument()
    expect(screen.getByText('Kit: Black and gold')).toBeInTheDocument()
  }, 20_000)

  it('reads in Greek on a Greek screen; a kit the coach typed stays as typed', async () => {
    await showLanguage('el')
    renderApp('/coach/schedule')
    expect(await screen.findByText(
      'Εμφάνιση: Εμφάνιση εντός: Φανέλα σε κόκκινο με ρίγες σε λευκό, τελείωμα σε λευκό, σορτς σε λευκό, κάλτσες σε κόκκινο',
    )).toBeInTheDocument()
    expect(screen.getByText('Εμφάνιση: Black and gold')).toBeInTheDocument()
    expect(screen.queryByText(/Red shirt/)).toBeNull()
  }, 20_000)
})
