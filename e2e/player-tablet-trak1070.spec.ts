import { test, expect, type Page } from '@playwright/test'
import { IPAD, MINI, PHONE, openPlayer } from './player-tablet'

// TRAK-1070 (Imad, 29 Dec): on a player's tablet held upright every pop-up is a card in the middle of the screen, as wide
// as the page (640 px), never a sheet from the bottom. A badge is centred on a phone too; a phone's other pop-ups stay
// sheets. Production build, synthetic intercepted backend.
/** The open pop-up once it has stopped moving, and how far its middle is from the screen's. */
async function settled(page: Page) {
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  let box = await dialog.boundingBox(), last
  do { last = box; await page.waitForTimeout(120); box = await dialog.boundingBox() } while (JSON.stringify(box) !== JSON.stringify(last))
  const { width, height } = page.viewportSize()!
  return { width: box!.width, x: Math.abs(box!.x + box!.width / 2 - width / 2), y: Math.abs(box!.y + box!.height / 2 - height / 2), top: box!.y, foot: height - box!.y - box!.height }
}
const middle = (box: Awaited<ReturnType<typeof settled>>, width: number) => {
  expect(Math.round(box.width)).toBe(width)
  expect(box.x).toBeLessThanOrEqual(1)
  expect(box.y).toBeLessThanOrEqual(1)
  expect(Math.min(box.top, box.foot)).toBeGreaterThanOrEqual(20)
}

for (const [name, size] of [['iPad', IPAD], ['iPad mini', MINI]] as const) {
  test(`${name} held upright: an event, a match, an objective, a badge and More open in the middle, 640 px wide`, async ({ page, context }) => {
    const errors = await openPlayer(page, context, size, '/player/events')
    const opens: [path: string, press: (page: Page) => Promise<void>][] = [
      ['events', page => page.getByRole('link', { name: /Transition games 2|Palm City/ }).first().click()],
      ['matches', page => page.getByRole('link', { name: /Lakeside 1\b/ }).first().click()],
      ['development/objectives', page => page.getByRole('link', { name: /Scan before you receive 1/ }).first().click()],
      ['home', page => page.getByRole('button', { name: /First goal/ }).click()],
      ['home', page => page.locator('[data-floating-bar]').getByText('More').click()],
    ]
    for (const [path, press] of opens) {
      await page.goto(`/player/${path}`)
      await press(page)
      middle(await settled(page), 640)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    }
    expect(errors).toEqual([])
  })
}

test('a phone: a new badge opens in the middle, an event still rises from the bottom', async ({ page, context }) => {
  const errors = await openPlayer(page, context, PHONE, '/player/home')
  await page.getByRole('button', { name: /First goal/ }).click()
  middle(await settled(page), PHONE.width - 40)
  await page.keyboard.press('Escape')
  await page.goto('/player/events')
  await page.getByRole('link', { name: /Transition games 2|Palm City/ }).first().click()
  expect((await settled(page)).foot).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})
