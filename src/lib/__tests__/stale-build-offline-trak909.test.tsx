import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { lazy, Suspense } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { ErrorBoundary } from '@/components/trak/ErrorBoundary'
import { page, reloadForNewBuild, forgetStaleBuildReload } from '@/lib/stale-build'

/**
 * TRAK-909, found in the TRAK-899 pre-live check (19 Dec), scenario 14 (J6):
 * offline, a player who opened a section not loaded yet (Development, Matches,
 * Stats, Events, My card) was reloaded onto the browser's own no-connection
 * page, with no Retry and no way back into Trak. The screen's file failed for
 * want of signal, not because of a new release, so Trak must not reload: it
 * says the phone is offline and offers Retry, which reloads once the signal is
 * back.
 */

const capture = vi.hoisted(() => vi.fn())
vi.mock('@sentry/react', () => ({ captureException: capture }))

const OFFLINE_LINE = "You're offline. Try again when you're back online."

let reloads: number
let online: boolean
beforeEach(() => {
  reloads = 0
  page.reload = () => { reloads++ }
  online = false
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  sessionStorage.clear()
  forgetStaleBuildReload()
  capture.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

/** A section whose file can't be fetched: Chrome's words for a failed lazy import. */
function SectionNotLoadedYet() {
  const Section = lazy(() => Promise.reject(new TypeError(
    'Failed to fetch dynamically imported module: https://trakfootball.com/assets/PlayerDevelopment-a1.js')))
  return <ErrorBoundary><Suspense fallback={null}><Section /></Suspense></ErrorBoundary>
}

describe('offline, a section that is not loaded yet', () => {
  it('says the phone is offline and offers Retry, without reloading', async () => {
    render(<SectionNotLoadedYet />)
    expect(await screen.findByText(OFFLINE_LINE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(screen.queryByText('Trak has just been updated')).toBeNull()
    expect(reloads).toBe(0)
    // No signal isn't a fault to report.
    expect(capture).not.toHaveBeenCalled()
  })

  it('Retry does nothing while still offline, and reloads once the signal is back', async () => {
    render(<SectionNotLoadedYet />)
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))
    expect(reloads).toBe(0)
    online = true
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(reloads).toBe(1)
  })
})

describe('the reload for a new release (also run by Vite when a file fails)', () => {
  it('is refused offline and leaves no mark, so a real new release still reloads once back online', () => {
    expect(reloadForNewBuild()).toBe(false)
    expect(sessionStorage.getItem('trak:stale-build-reload')).toBeNull()
    expect(reloads).toBe(0)
    online = true
    expect(reloadForNewBuild()).toBe(true)
    expect(reloads).toBe(1)
  })
})
