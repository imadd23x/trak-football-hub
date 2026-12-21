import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { PlayerAlertsBell } from '@/components/player/PlayerAlertsBell'
import { eventAlert, parentAlerts } from '@/lib/parent-data'
import type { PlayerEvent } from '@/lib/player-events'

/**
 * Fix 6 of the coach → player review (TRAK-681, Kostas 1 Dec): a changed event's bell line says what moved, as the
 * event's page does ("Time: 18:00 → 19:00"), instead of "Now Tue 1 Dec, 19:00". With no copy on this device to compare,
 * or when something else changed (the kit), it keeps "Now …".
 */

const training = (over: Partial<PlayerEvent> = {}): PlayerEvent => ({
  id: 'ev-1', kind: 'training', title: 'Finishing', date: '2026-12-08', time: '19:00', meetTime: null, venue: 'Pitch 2',
  kit: null, opponent: null, homeAway: null, status: 'scheduled', cancelReason: null, sequence: 3,
  updatedAt: '2026-12-01T16:00:00Z', familyNote: null, startsAt: null, ...over,
})
// This device first listed the event at change 2, at 18:00 on Pitch 2.
const seenAt18 = () => {
  localStorage.setItem('trak:player-alerts-events:player-1', JSON.stringify({ 'ev-1': 2 }))
  localStorage.setItem('trak:event-snapshots:player-1', JSON.stringify({ 'ev-1': { sequence: 2, date: '2026-12-08', time: '18:00', venue: 'Pitch 2', startsAt: null } }))
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Fix 6: the bell says what changed', () => {
  it('a moved time reads "Time: 18:00 → 19:00" in the player\'s bell', async () => {
    seenAt18()
    render(<MemoryRouter><PlayerAlertsBell userId="player-1" events={[training()]} /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: /^Alerts/ }))
    const panel = await screen.findByRole('dialog', { name: 'Alerts' })
    expect(within(panel).getByText('Changed: Finishing')).toBeInTheDocument()
    expect(within(panel).getByText('Time: 18:00 → 19:00')).toBeInTheDocument()
    expect(within(panel).queryByText(/^Now /)).toBeNull()
  })

  it('several moves read as one line; a change with nothing to compare keeps "Now …"', () => {
    const moved = eventAlert(training({ venue: 'Pitch 1' }), { 'ev-1': 2 }, ['Time: 18:00 → 19:00', 'Venue: Pitch 2 → Pitch 1'])
    expect(moved.description).toBe('Time: 18:00 → 19:00. Venue: Pitch 2 → Pitch 1')
    expect(eventAlert(training(), { 'ev-1': 2 }, []).description).toMatch(/^Now .*19:00, Pitch 2$/)
    // A new event never says what moved.
    expect(eventAlert(training(), {}, ['Time: 18:00 → 19:00']).description).not.toContain('→')
  })

  it("the parent's bell says what moved too", () => {
    const [alert] = parentAlerts([], undefined, { events: [training()], eventsFirstSeen: { 'ev-1': 2 }, eventChanges: () => ['Time: 18:00 → 19:00'] })
    expect(alert).toMatchObject({ title: 'Changed: Finishing', description: 'Time: 18:00 → 19:00' })
  })
})
