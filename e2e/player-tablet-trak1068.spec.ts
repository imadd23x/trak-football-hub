import { test, expect, type Page } from '@playwright/test'
import { IPAD, MINI, PHONE, openPlayer } from './player-tablet'

// TRAK-1068 (Imad, 29 Dec): a player's tablet held upright, an iPad and an iPad mini. Every page has 640 px of content,
// as Play It Right's questions; the page scrolls in its own box and the bar sits under it, so it never covers the page
// and never moves. A phone keeps its floating bar. Production build, synthetic intercepted backend.
const PAGES: [path: string, ready: RegExp][] = [
  ['home', /Bring both kits on Sunday 1/], ['events', /Transition games 1/], ['development', /Scan before you receive 1/], ['development/reports', /report/],
  ['development/play-it-right', /All topics/], ['development/play-it-right/topic/tec05', /What good looks like/], ['matches', /Lakeside 1/],
  ['stats', /Season so far/], ['card', /Next up/], ['profile', /Appearance/],
]

const measure = (page: Page, at: number) => page.evaluate(async at => {
  const box = document.querySelector('[data-page-scroll]')!
  box.scrollTop = at * (box.scrollHeight - box.clientHeight)
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
  const column = document.querySelector('[data-page-scroll] .min-h-screen')!, css = getComputedStyle(column)
  const bar = document.querySelector('[data-floating-bar] [role="tablist"]')!.getBoundingClientRect()
  return {
    content: column.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
    sideways: Math.max(document.documentElement.scrollWidth - innerWidth, box.scrollWidth - box.clientWidth),
    documentScrolls: document.documentElement.scrollHeight - innerHeight,
    bar: Math.round(bar.top), clear: box.getBoundingClientRect().bottom <= bar.top && bar.bottom <= innerHeight,
  }
}, at)

for (const [name, size] of [['iPad', IPAD], ['iPad mini', MINI]] as const) {
  test(`${name} held upright: every page is 640 px wide, and the bar stays under it`, async ({ page, context }) => {
    const errors = await openPlayer(page, context, size, '/player/home')
    let bar: number | undefined
    for (const [path, ready] of PAGES) {
      await page.goto(`/player/${path}`)
      await expect(page.getByText(ready).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 })
      for (const at of [0, .5, 1]) {
        const now = await measure(page, at)
        bar ??= now.bar
        expect.soft(now, `${path} at ${at}`).toEqual({ content: 640, sideways: 0, documentScrolls: 0, bar, clear: true })
      }
    }
    expect(errors).toEqual([])
  })
}

test('a phone: the page scrolls as before, with the bar floating over it', async ({ page, context }) => {
  const errors = await openPlayer(page, context, PHONE, '/player/matches')
  await expect(page.getByText('Lakeside 1', { exact: false }).first()).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('[data-page-scroll]')).toHaveCount(0)
  await expect(page.locator('[data-floating-bar]')).toHaveCSS('position', 'fixed')
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeGreaterThan(200)
  expect(errors).toEqual([])
})
