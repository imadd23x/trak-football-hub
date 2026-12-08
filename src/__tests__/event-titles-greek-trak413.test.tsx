/**
 * TRAK-413: when the coach leaves a title empty, Trak saves its own, in English: "Training", or "vs <opponent>" for a
 * match. A Greek screen shows them in Greek ("Προπόνηση", "εναντίον …"); an English screen shows them exactly as
 * before; a title the coach typed shows as typed. Also in the language showing now: the coach's bell ("… can't make
 * it") and the match an award names on the player's side. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { i18n, showLanguage, SOURCE_LANGUAGE } from '@/lib/i18n'
import { shownTitle, UNTITLED_TRAINING } from '@/lib/event-title'
import { eventHeading, type PlayerEvent } from '@/lib/player-events'
import { coachWeek } from '@/lib/coach-week'
import { draftClashes, eventTitle, blankForm, type EventRow } from '@/lib/coach-events'
import { fetchPlayerAwards } from '@/lib/player-awards'
import { CoachAlertsBell } from '@/components/coach/CoachAlertsBell'
import { AuthProvider } from '@/contexts/AuthContext'
import { signInAs } from '../../tests/support/session'
import { server } from '../../tests/msw/server'
import { rpc, rpcRows, table } from '../../tests/msw/supabase'

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage(SOURCE_LANGUAGE)
  localStorage.clear()
})

describe('TRAK-413: Trak\'s own titles in the language showing', () => {
  it('are the very titles Trak saves', () => {
    expect(eventTitle({ ...blankForm('2026-12-12'), kind: 'training', title: '' })).toBe(UNTITLED_TRAINING)
    expect(eventTitle({ ...blankForm('2026-12-12'), kind: 'match', title: '', opponent: 'Panionios' })).toBe('vs Panionios')
  })

  it('show as before in English', () => {
    expect(shownTitle({ title: 'Training' })).toBe('Training')
    expect(shownTitle({ title: 'vs Panionios', opponent: 'Panionios' })).toBe('vs Panionios')
    expect(shownTitle({ title: 'Finishing' })).toBe('Finishing')
    expect(shownTitle({ title: null })).toBeNull()
  })

  it('show in Greek on a Greek screen; the coach\'s own titles stay as typed', async () => {
    await showLanguage('el')
    expect(shownTitle({ title: 'Training' })).toBe('Προπόνηση')
    expect(shownTitle({ title: 'vs Panionios', opponent: 'Panionios' })).toBe('εναντίον Panionios')
    expect(shownTitle({ title: 'Τελειώματα' })).toBe('Τελειώματα')
    expect(shownTitle({ title: 'Training games' })).toBe('Training games')
    // Typed by the coach, not Trak's: it names another team than the match's.
    expect(shownTitle({ title: 'vs Panionios', opponent: 'AEK' })).toBe('vs Panionios')
    expect(shownTitle({ title: 'vs Panionios' })).toBe('vs Panionios')
  })

  it('head a family\'s and a player\'s event in Greek', async () => {
    const training = { kind: 'training', opponent: null, homeAway: null, title: 'Training', time: null } as PlayerEvent
    expect(eventHeading(training)).toBe('Training')
    await showLanguage('el')
    expect(eventHeading(training)).toBe('Προπόνηση')
    expect(eventHeading({ ...training, title: 'Τελειώματα' })).toBe('Τελειώματα')
  })

  it('name the match a draft clashes with, in Greek', async () => {
    const DAY = '2026-12-12'
    const row = (over: Partial<EventRow>): EventRow => ({ id: 'x', title: 'x', event_type: 'training', starts_at: `${DAY}T14:00:00Z`,
      ends_at: null, event_date: DAY, start_time: '18:00:00', end_time: '19:30:00', published: false, status: 'scheduled', squad: null, ...over } as EventRow)
    const game = row({ id: 'g', title: 'vs Panionios', opponent: 'Panionios', event_type: 'match', published: true, start_time: '17:00:00', end_time: '18:30:00' })
    const draft = row({ id: 'd', title: 'Τελειώματα' })
    expect(draftClashes([game, draft]).get('d')).toEqual({ title: 'vs Panionios', opponent: 'Panionios', start: '17:00', end: '18:30' })
    const note = () => [...coachWeek({ dates: [DAY], events: [game, draft], sessions: [], inView: () => true, now: new Date('2026-12-08T12:00:00Z') }).values()]
      .flat().find(item => item.id === 'd')?.note
    expect(note()).toContain('vs Panionios 17:00')
    await showLanguage('el')
    expect(note()).toContain('εναντίον Panionios 17:00')
  })
})

describe('TRAK-413: the coach\'s bell in the language showing', () => {
  const COACH = 'coach-413'
  beforeEach(() => {
    signInAs({ id: COACH })
    server.use(
      table('profiles', [{ id: 'p', user_id: COACH, role: 'coach', full_name: 'Mikel Arteta' }]),
      rpc('feature_on', ({ p_feature }) => p_feature === 'events'),
      table('notification_settings', []),
      table('event_absences', [
        { event_id: 'ev-t', squad_player_id: 'sp-1', reported_at: '2026-12-08T09:00:00Z' },
        { event_id: 'ev-m', squad_player_id: 'sp-2', reported_at: '2026-12-08T08:00:00Z' },
      ]),
      table('coach_calendar_events', [
        { id: 'ev-t', title: 'Training', opponent: null, event_date: '2030-12-10', status: 'scheduled' },
        { id: 'ev-m', title: 'vs Panionios', opponent: 'Panionios', event_date: '2030-12-10', status: 'scheduled' },
      ]),
      table('squad_players', [{ id: 'sp-1', player_name: 'Bukayo Saka' }, { id: 'sp-2', player_name: '' }]),
    )
  })
  const bell = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AuthProvider><MemoryRouter><CoachAlertsBell coachId={COACH} /></MemoryRouter></AuthProvider>
  </QueryClientProvider>)
  const open = async (name: RegExp) => {
    await userEvent.click(await screen.findByRole('button', { name }))
    return screen.findByRole('dialog', { name })
  }

  it('says who can\'t make it in English, as before', async () => {
    bell()
    const panel = await open(/^Alerts/)
    expect(await within(panel).findByText("Bukayo can't make it")).toBeInTheDocument()
    expect(within(panel).getByText('Training, Tue 10 Dec')).toBeInTheDocument()
    expect(within(panel).getByText("A player can't make it")).toBeInTheDocument()
    expect(within(panel).getByText('vs Panionios, Tue 10 Dec')).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: /^Bukayo can't make it/ }))
    expect(within(panel).getByRole('button', { name: 'Open event' })).toBeInTheDocument()
  })

  it('and in Greek, with the day and Trak\'s own titles in Greek', async () => {
    await showLanguage('el')
    bell()
    const panel = await open(/^Ειδοποιήσεις/)
    expect(await within(panel).findByText('Δεν μπορεί να έρθει: Bukayo')).toBeInTheDocument()
    expect(within(panel).getByText('Προπόνηση, Τρί 10 Δεκ')).toBeInTheDocument()
    expect(within(panel).getByText('Δεν μπορεί να έρθει: Ένας παίκτης')).toBeInTheDocument()
    expect(within(panel).getByText('εναντίον Panionios, Τρί 10 Δεκ')).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: /^Δεν μπορεί να έρθει: Bukayo/ }))
    expect(within(panel).getByRole('button', { name: 'Άνοιγμα δραστηριότητας' })).toBeInTheDocument()
  })
})

describe('TRAK-413: the match an award names, in the language showing', () => {
  const LAKESIDE = { id: 'ev-lak', event_type: 'match', title: 'vs Lakeside Athletic', event_date: '2026-11-28', start_time: '15:00',
    starts_at: '2026-11-28T11:00:00Z', opponent: 'Lakeside Athletic', home_away: 'home', status: 'scheduled' }
  const awards = (event: Record<string, unknown>) => {
    server.use(
      table('recognition_awards', [{ id: 'aw-1', award_type: 'player_of_match', awarded_for: null, created_at: '2026-11-29T19:00:00Z',
        event_id: event.id, coach_name_snapshot: null }]),
      rpcRows('child_events', [event]),
    )
    return fetchPlayerAwards('player-413', new AbortController().signal).then(list => list.map(award => award.match))
  }

  it('in English, as before', async () => {
    expect(await awards(LAKESIDE)).toEqual(['vs Lakeside Athletic, 28 Nov'])
    expect(await awards({ ...LAKESIDE, home_away: 'away' })).toEqual(['at Lakeside Athletic, 28 Nov'])
    expect(await awards({ ...LAKESIDE, opponent: null, title: '' })).toEqual(['Match, 28 Nov'])
  })

  it('in Greek', async () => {
    await showLanguage('el')
    expect(await awards(LAKESIDE)).toEqual(['με Lakeside Athletic, 28 Νοε'])
    expect(await awards({ ...LAKESIDE, home_away: 'away' })).toEqual(['στην έδρα: Lakeside Athletic, 28 Νοε'])
    expect(await awards({ ...LAKESIDE, opponent: null, title: '' })).toEqual(['Αγώνας, 28 Νοε'])
  })
})
