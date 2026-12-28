import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { atMorningToday } from '../../../../tests/support/clock'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { addDays, format } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { formatEventDay } from '@/lib/coach-events'
import { localTodayISO, toInstant } from '@/lib/event-time'

/**
 * TRAK-182 (Imad's 6e/6l): Events has a dot per event. Each day's label carries the count, so a screen reader hears
 * which days are busy. TRAK-876 (Imad, 17 Dec): the week (Home's week picker) in place of TRAK-574's month strip, and
 * "Coming up" under the picked day.
 */
const COACH = { id: 'coach-182-cal' }
const today = localTodayISO()
const base = new Date(`${today}T12:00:00`)
// In today's week (Monday to Sunday), so both days show on load.
const other = format(addDays(base, base.getDay() === 0 ? -1 : 1), 'yyyy-MM-dd')
const later = format(addDays(base, 14), 'yyyy-MM-dd')
const row = (id: string, date: string, over: Record<string, unknown>) => ({
  id, coach_user_id: COACH.id, event_type: 'training', title: 'Training', starts_at: toInstant(date, '17:00'), ends_at: null,
  event_date: date, start_time: '17:00:00', venue: null, opponent: null, notes: null, published: true, source: 'manual',
  meet_time: null, kit: null, home_away: null, status: 'scheduled', cancel_reason: null, series_id: null, ...over,
})
const dayName = (iso: string) => format(new Date(`${iso}T12:00:00`), 'EEEE d MMMM')
const day = (iso: string) => document.querySelector(`[data-day][data-date="${iso}"]`) as HTMLElement
// The picked day's own list. On a Sunday the other day is yesterday, so today's events are under Coming up as well.
const dayList = (iso: string) => screen.findByRole('region', { name: formatEventDay(iso) })

// TRAK-255: today's 17:00 and 19:00 events are still to come, so no day reads "needs you" yet.
afterEach(() => vi.useRealTimers())
beforeEach(() => {
  atMorningToday()
  signInAs(COACH)
  server.use(
    table('profiles', [{ id: 'p', user_id: COACH.id, role: 'coach', full_name: 'Coach', invite_code: 'ABCD' }]),
    http.get(`${SUPABASE_URL}/rest/v1/coach_calendar_events`, () => HttpResponse.json([
      row('a', today, { title: 'Finishing' }),
      row('b', today, { event_type: 'match', title: 'vs Rovers', opponent: 'Rovers', starts_at: toInstant(today, '19:00'), start_time: '19:00:00' }),
      row('c', other, { title: 'Recovery', status: 'cancelled', cancel_reason: 'Pitch closed' }),
      row('d', later, { title: 'Set pieces', venue: 'Main pitch' }),
    ])),
    table('coach_sessions', []),
    table('squad_players', []),
    rpc('feature_on', () => true),
  )
})

describe('TRAK-182, TRAK-876: the week on Events', () => {
  it('shows a hollow ring for cancelled events, while scheduled events stay filled', async () => {
    renderApp('/coach/schedule')
    const busy = await screen.findByRole('button', { name: `${dayName(today)}, today, 2 events` })
    const cancelled = screen.getByRole('button', { name: `${dayName(other)}, 1 event, 1 cancelled` })
    expect(cancelled.querySelector('[aria-hidden="true"] > i')).toHaveAttribute('data-hollow')
    expect(busy.querySelectorAll('[aria-hidden="true"] > i[data-hollow]')).toHaveLength(0)
    expect(within(screen.getByRole('group', { name: 'Colour key' })).getByText('Cancelled')).toBeInTheDocument()
  })

  it('shows the week of the picked day, lists a tapped day, and moves a week at a time', async () => {
    renderApp('/coach/schedule')
    const busy = await screen.findByRole('button', { name: `${dayName(today)}, today, 2 events` })
    expect(busy).toHaveAttribute('aria-pressed', 'true')
    // Monday to Sunday.
    const days = [...document.querySelectorAll<HTMLElement>('[data-day]')]
    expect(days).toHaveLength(7)
    expect(new Date(`${days[0].dataset.date}T12:00:00`).getDay()).toBe(1)
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled()

    await userEvent.click(day(other))
    const tapped = await dayList(other)
    expect(await within(tapped).findByText('Recovery')).toBeInTheDocument()
    expect(within(tapped).queryByText('Finishing')).toBeNull()

    // A week on, the same weekday is picked; Today brings it back.
    await userEvent.click(screen.getByRole('button', { name: 'Next week' }))
    const weekOn = format(addDays(new Date(`${other}T12:00:00`), 7), 'yyyy-MM-dd')
    expect(day(weekOn)).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(day(today)).toHaveAttribute('aria-pressed', 'true')
    expect(await within(await dayList(today)).findByText('Finishing')).toBeInTheDocument()
  })

  it('lists what comes after the picked day under it, each opening its page; nothing cancelled', async () => {
    renderApp('/coach/schedule')
    const coming = await screen.findByRole('region', { name: 'Coming up' })
    const link = within(coming).getByRole('link', { name: /Set pieces/ })
    expect(link).toHaveAttribute('href', '/coach/training/d')
    expect(link.closest('li')).toHaveTextContent('Main pitch')
    expect(within(coming).queryByText('Recovery')).toBeNull()
  })
})
