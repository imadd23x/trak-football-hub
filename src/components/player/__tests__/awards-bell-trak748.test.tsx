/**
 * TRAK-748 (Awards 5/5, index TRAK-743): a new award rings the player's bell in the player frame ("New award: Player of the
 * match", from Coach Alonso), opening My card's Awards. Read and unread as the bell's other alerts; outside the frame,
 * no award. The switches and the parents' bell, through the app: awards-bell-app-trak748.test.tsx (a file of its own:
 * the bell's seen marks live in the module, so a bell rendered alone here would carry into the app's). Test people are
 * footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { PlayerAlertsBell } from '@/components/player/PlayerAlertsBell'
import type { PlayerAward } from '@/lib/player-awards'

const AWARDS: PlayerAward[] = [
  { id: 'aw-2', type: 'player_of_match', why: 'Two assists', match: 'vs Lakeside Athletic, 28 Nov', at: '2026-12-02T16:00:00Z', coach: 'Xabi Alonso' },
  { id: 'aw-1', type: 'player_of_week', why: 'Best in training all week', match: null, at: '2026-12-01T16:00:00Z', coach: null },
]
function Where() { const { pathname, hash, state } = useLocation(); return <output data-testid="at" data-award-id={state?.awardId}>{pathname + hash}</output> }
function bell(frame: boolean) {
  render(<MemoryRouter initialEntries={['/player/home']}>
    <PlayerAlertsBell userId="player-748" events={[]} frame={frame} awards={AWARDS} />
    <Where />
  </MemoryRouter>)
}
const openBell = async (name = /^Alerts/) => {
  await userEvent.click(await screen.findByRole('button', { name }))
  return screen.findByRole('dialog', { name: 'Alerts' })
}
const titles = (panel: HTMLElement) => within(panel).queryAllByRole('button', { name: /Show details$/ }).map(b => b.getAttribute('aria-label'))

beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

describe("TRAK-748: the player's bell", () => {
  it('in the frame: each award, newest first, with its match or why; it opens My card at its Awards', async () => {
    bell(true)
    const panel = await openBell(/^Alerts, 2 unread$/)
    // The award leads: a bell title is one line. Who gave it and its match (or why) under it.
    expect(titles(panel)).toEqual(['New award: Player of the match, unread. Show details', 'New award: Player of the Week, unread. Show details'])
    expect(within(panel).getByText('From Coach Xabi Alonso: vs Lakeside Athletic, 28 Nov')).toBeInTheDocument()
    expect(within(panel).getByText('From Coach: Best in training all week')).toBeInTheDocument()
    await userEvent.click(within(panel).getByRole('button', { name: /^New award: Player of the match.*Show details$/ }))
    await userEvent.click(within(panel).getByRole('button', { name: 'See your awards' }))
    expect(screen.getByTestId('at')).toHaveTextContent('/player/card/badges#awards')
    expect(screen.getByTestId('at')).toHaveAttribute('data-award-id', 'aw-2')
    expect(screen.queryByRole('dialog', { name: 'Alerts' })).toBeNull()
  })

  it('read and unread as the other alerts: Mark all read clears the count', async () => {
    bell(true)
    const panel = await openBell(/^Alerts, 2 unread$/)
    await userEvent.click(within(panel).getByRole('button', { name: 'Mark all read' }))
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: 'Alerts' })).toBeInTheDocument()
  })

  it('outside the frame: no award', async () => {
    bell(false)
    const panel = await openBell()
    expect(titles(panel).filter(t => /New award/.test(t ?? ''))).toEqual([])
  })
})
