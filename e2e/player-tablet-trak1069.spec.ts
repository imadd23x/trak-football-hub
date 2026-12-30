import { test, expect, type Page } from '@playwright/test'
import { IPAD, LAPTOP, PHONE, openPlayer } from './player-tablet'

// TRAK-1069 (Imad, 29 Dec): a page a player opens starts at its top, on a phone, an upright tablet and a laptop. Back
// returns to where the page was, a match opened over its list leaves the list where it is, and a tablet turned keeps the
// page's place. Production build, synthetic intercepted backend.
const at = (page: Page) => page.evaluate(() => (document.querySelector('[data-page-scroll]') ?? document.documentElement).scrollTop)
const scrollTo = async (page: Page, top: number) => {
  await page.evaluate(top => { (document.querySelector('[data-page-scroll]') ?? document.documentElement).scrollTop = top }, top)
  await expect.poll(() => at(page)).toBe(top)
  // The place is kept on the page's next frame.
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
}
const tab = (page: Page, name: string) => page.getByRole(page.viewportSize()!.width >= 1024 ? 'link' : 'tab', { name, exact: true }).or(page.getByRole('button', { name, exact: true })).filter({ visible: true }).first()

for (const [name, size] of [['a phone', PHONE], ['an upright iPad', IPAD], ['a laptop', LAPTOP]] as const) {
  test(`${name}: a page opens at its top, and Back returns to the place left`, async ({ page, context }) => {
    const errors = await openPlayer(page, context, size, '/player/home')
    await expect(page.getByText(/Bring both kits on Sunday 1/).first()).toBeVisible({ timeout: 15_000 })
    await scrollTo(page, 150)
    await tab(page, 'Matches').click()
    await expect(page.getByText(/Lakeside 1\b/).first()).toBeVisible()
    expect(await at(page)).toBe(0)

    // A match over the list, opened from down the page and closed: the list hasn't moved, nor the months shown (TRAK-1091).
    await page.getByRole('button', { name: 'Show more' }).click()
    const row = page.getByRole('link', { name: /Lakeside 9\b/ })
    await row.scrollIntoViewIfNeeded()
    const list = await at(page)
    expect(list).toBeGreaterThan(50)
    await row.click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await at(page)).toBe(list)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(await at(page)).toBe(list)

    await tab(page, 'Events').click()
    await expect(page.getByText(/Transition games 1/).first()).toBeVisible()
    expect(await at(page)).toBe(0)
    await page.goBack()
    await expect(page.getByText(/Lakeside 1\b/).first()).toBeVisible()
    await expect.poll(() => at(page)).toBe(list)
    expect(errors).toEqual([])
  })
}

test('a tablet turned and turned back keeps the page’s place', async ({ page, context }) => {
  await openPlayer(page, context, IPAD, '/player/matches')
  await expect(page.getByText(/Lakeside 1\b/).first()).toBeVisible({ timeout: 15_000 })
  await page.getByRole('button', { name: 'Show more' }).click()
  await scrollTo(page, 300)
  await page.setViewportSize({ width: 1180, height: 820 })
  await expect(page.locator('[data-page-scroll]')).toHaveCount(0)
  await expect.poll(() => at(page)).toBe(300)
  await page.setViewportSize(IPAD)
  await expect(page.locator('[data-page-scroll]')).toHaveCount(1)
  await expect.poll(() => at(page)).toBe(300)
})
