import { describe, expect, it } from 'vitest'
import { COACH_SCREEN_PATH, openedPage } from '@/lib/coach-places'

/* Design rules A7b (Imad, 23 Dec): Create is orange on Home and the list pages, and white on a page opened from them. */
describe('openedPage', () => {
  it('is false on every nav row page, so Create stays orange there', () => {
    for (const path of Object.values(COACH_SCREEN_PATH)) expect(openedPage(path)).toBe(false)
    expect(openedPage('/coach/home/')).toBe(false)
  })
  it('is true on a page opened from one, so Create turns white', () => {
    for (const path of ['/coach/matches/abc', '/coach/squad/player/abc', '/coach/training/drills', '/coach/season-plan', '/coach/how-trak-works'])
      expect(openedPage(path)).toBe(true)
  })
})
