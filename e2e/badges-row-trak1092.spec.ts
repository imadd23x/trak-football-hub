import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { IPAD, PHONE, openPlayer } from './player-tablet'

// TRAK-1092 (Imad, 29 Dec): on a phone, an upright tablet and a laptop, My card's Badges are one row that swipes, and a
// keyboard reaches all of it; "See all" opens every badge on a page of its own, at its top, and Back returns. In Greek the
// names fit a phone. Production build, synthetic intercepted backend.
const award = (id: string, award_type: string, created_at: string) => ({ id, award_type, awarded_for: 'Never stopped pressing', created_at, event_id: null })
const AWARDS = ['player_of_month', 'player_of_week', 'most_improved', 'top_scorer', 'player_of_season', 'player_of_week', 'player_of_month', 'most_improved']
  .map((type, i) => award(`aw-${i}`, type, `2026-11-${28 - i}T18:00:00Z`))

async function open(page: Page, context: BrowserContext, size: { width: number; height: number }, language = 'en') {
  await context.addInitScript(lang => localStorage.setItem('trak.language', lang), language)
  const errors = await openPlayer(page, context, size, '/player/home')
  await context.route('**/rest/v1/recognition_awards*', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(AWARDS) }))
  await context.route('**/rest/v1/rpc/family_feature_on', route => route.request().postDataJSON()?.p_feature === 'awards'
    ? route.fulfill({ contentType: 'application/json', body: 'true' }) : route.fallback())
  await page.goto('/player/card')
  const row = page.getByRole('region', { name: language === 'el' ? 'Διακριτικά' : 'Badges' })
  await expect(row.getByRole('listitem')).toHaveCount(12, { timeout: 15_000 }) // eight awards, and the four badges earned
  return { errors, row }
}
const sideways = (page: Page) => page.evaluate(() => Math.max(...[document.documentElement, document.querySelector('[data-page-scroll]')]
  .map(box => box ? box.scrollWidth - box.clientWidth : 0)))
const top = (page: Page) => page.evaluate(() => (document.querySelector('[data-page-scroll]') ?? document.documentElement).scrollTop)

for (const [name, size, across] of [['phone', PHONE, 3], ['upright tablet', IPAD, 5], ['laptop', { width: 1280, height: 800 }, 6]] as const) {
  test(`${name}: one row that swipes, and a page with ${across} badges to a row`, async ({ page, context }) => {
    const { errors, row } = await open(page, context, size)
    const list = row.getByRole('list')
    await list.scrollIntoViewIfNeeded()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(await list.evaluate(el => el.scrollWidth - el.clientWidth)).toBeGreaterThan(100)
    expect(new Set(await list.locator('li > *').evaluateAll(tiles => tiles.map(tile => Math.round(tile.getBoundingClientRect().top)))).size).toBe(1)

    // A finger moves the row, not the page.
    const box = (await list.boundingBox())!
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.synthesizeScrollGesture', { x: box.x + box.width / 2, y: box.y + 60, xDistance: -240, gestureSourceType: 'touch' })
    await expect.poll(() => list.evaluate(el => el.scrollLeft)).toBeGreaterThan(50)
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // Tab goes through every one, and brings each into the row.
    const tiles = list.locator('li > *')
    await tiles.first().focus()
    for (let i = 1; i < 12; i++) await page.keyboard.press('Tab')
    await expect(tiles.last()).toBeFocused()
    await expect.poll(async () => { const last = (await tiles.last().boundingBox())!; return last.x >= box.x && last.x + last.width <= box.x + box.width + 1 }).toBe(true)

    await row.getByRole('link', { name: 'See all' }).click()
    await expect(page).toHaveURL(/\/player\/card\/badges$/)
    await expect(page.getByRole('heading', { name: 'Badges', level: 1 })).toBeVisible()
    expect(await top(page)).toBe(0)
    const grid = page.getByRole('region', { name: 'Matches' }).getByRole('button').first().locator('..')
    expect(await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(across)
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    await page.goBack()
    await expect(page).toHaveURL(/\/player\/card$/)
    await expect(row).toBeVisible()
    await row.getByRole('link', { name: 'See all' }).click()
    await page.getByRole('link', { name: 'My card' }).filter({ visible: true }).last().click()
    await expect(page).toHaveURL(/\/player\/card$/)
    expect(errors).toEqual([])
  })
}

test('an award in the row opens on the badge page; closed, the page is at its Awards', async ({ page, context }) => {
  const { errors, row } = await open(page, context, PHONE)
  await row.getByRole('link', { name: 'Player of the Season' }).click()
  const detail = page.getByRole('dialog', { name: 'Awards' })
  await expect(detail).toContainText('Awarded 24 November 2026')
  await page.keyboard.press('Escape')
  await expect(detail).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Awards' })).toBeInViewport()
  expect(errors).toEqual([])
})

test('Greek on a phone: every name fits, in the row and on the page', async ({ page, context }) => {
  const { errors, row } = await open(page, context, PHONE, 'el')
  const spill = () => page.locator('.text-meta').evaluateAll(all => all.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))
  expect(await spill()).toEqual([])
  await row.getByRole('link', { name: 'Δες τα όλα' }).click()
  await expect(page.getByRole('region', { name: 'Αγώνες' })).toBeVisible()
  expect(await spill()).toEqual([])
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})
