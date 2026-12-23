import { describe, expect, it } from 'vitest'
import { COACH_SCREEN_PATH, openedPage } from '@/lib/coach-places'

/* Design rules A7b (Imad, 23 Dec): Create is orange on Home and the list pages, and white on a page opened from them. */
describe('openedPage', () => {
  it('is false on every nav row page but Settings, so Create stays orange there', () => {
    for (const path of Object.values(COACH_SCREEN_PATH)) expect(openedPage(path)).toBe(path === '/settings')
    expect(openedPage('/coach/home/')).toBe(false)
  })
  // TRAK-992: Settings has its own orange button (Save), so it is an opened page, and so is each row's page.
  it('is true on Settings and its rows, so Create is white there', () => {
    for (const path of ['/settings', '/settings/', '/settings/account']) expect(openedPage(path)).toBe(true)
  })
  it('is true on a page opened from one, so Create turns white', () => {
    for (const path of ['/coach/matches/abc', '/coach/squad/player/abc', '/coach/training/drills', '/coach/season-plan', '/coach/how-trak-works'])
      expect(openedPage(path)).toBe(true)
  })
})
