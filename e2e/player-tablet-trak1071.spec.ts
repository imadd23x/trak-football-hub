import { test, expect } from '@playwright/test'
import { IPAD, openPlayer } from './player-tablet'

// TRAK-1071 (Imad, 29 Dec): the way back above an opened page stays on one line on a tablet held upright. The pages before
// it are whole; its own name is the one cut short. Production build, synthetic intercepted backend.
const SMALL = { width: 768, height: 1024 }

for (const size of [IPAD, SMALL]) for (const path of ['development/play-it-right/topic/tec05', 'profile/notifications', 'profile/calendar']) {
  test(`${size.width} px, ${path}: one line, the pages before it whole`, async ({ page, context }) => {
    await openPlayer(page, context, size, `/player/${path}`)
    const trail = page.locator('[data-trail] ol')
    await expect(trail).toBeVisible({ timeout: 15_000 })
    // A name far too long for the row, as a match or a plan can have.
    for (const name of [null, 'Receive on the half-turn and play forward early when their midfield line steps out to press']) {
      const now = await trail.evaluate((list, name) => {
        const words = [...list.querySelectorAll<HTMLElement>('li > a, li > span, li > button')]
        if (name) { words.at(-1)!.textContent = name; words.at(-1)!.dataset.label = name }
        const header = list.closest('header')!.getBoundingClientRect()
        return {
          lines: new Set([...list.children].map(li => Math.round(li.getBoundingClientRect().top))).size,
          whole: words.slice(0, -1).every(word => word.scrollWidth <= word.clientWidth), short: words.at(-1)!.scrollWidth > words.at(-1)!.clientWidth,
          inside: words.at(-1)!.getBoundingClientRect().right <= header.right,
          sideways: document.documentElement.scrollWidth - innerWidth,
        }
      }, name)
      expect(now).toEqual({ lines: 1, whole: true, short: !!name, inside: true, sideways: 0 })
    }
  })
}
