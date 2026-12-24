import { test, expect, type Page } from '@playwright/test'

// TRAK-858 (Light Pine 8/9): light Pine is Trak's base colours. A screen nothing adds a look to (signed out: sign-in,
// "page not found") has the mist page, pine words and Instrument Sans, and the browser bar takes the page colour. The
// rules that fit light Pine only (white pop-ups, the dark event photo, Can't make it as a pale red pill) hold there and
// in the player's Light Trak, and give way to the player's Dark and to the Next-gen themes, which bring their own.
// Production build; every request off this machine is refused, as signed-out pages need none.

/** The page's own look, and what the light-only rules give a pop-up, an event photo, Can't make it on it and kit lettering. */
const read = (page: Page, look?: { theme: string, mode: string }) => page.evaluate(look => {
  const root = document.documentElement
  root.classList.remove('trak-pine', 'trak-nextgen'); delete root.dataset.theme
  if (look) { root.classList.add(look.theme); root.dataset.theme = look.mode }
  document.getElementById('e858')?.remove()
  const box = document.createElement('div'); box.id = 'e858'
  box.innerHTML = '<div class="arc" style="background: var(--surface-raised)"></div><section data-event-photo><button data-cant-make-it>x</button></section>'
    + '<span class="font-kit">7</span>'
  document.body.append(box)
  const [arc, photo, kit] = [...box.children].map(el => getComputedStyle(el)), cant = getComputedStyle(box.querySelector('[data-cant-make-it]')!)
  return {
    ground: getComputedStyle(root).getPropertyValue('--t-ground').trim(),
    popUp: arc.backgroundColor,
    photo: photo.getPropertyValue('--t-ground').trim(),
    cantMakeIt: cant.color,
    kit: `${kit.fontFamily.split(',')[0]} ${kit.fontWeight}`,
  }
}, look)

const BASE = { ground: '238 242 236', popUp: 'rgb(255, 255, 255)', photo: '20 61 48', cantMakeIt: 'rgb(185, 28, 28)', kit: '"Big Shoulders" 800' }

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: signed out, every screen is light Pine with nothing added`, async ({ page, context }, info) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
    await page.setViewportSize({ width, height })
    for (const path of ['/', '/no-such-page']) {
      await page.goto(path)
      await expect(page.locator('h1, h2').first()).toBeVisible()
      expect(await page.evaluate(() => [document.documentElement.className, document.documentElement.dataset.theme ?? null])).toEqual(['', null])
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(238, 242, 236)')
      await expect(page.locator('body')).toHaveCSS('color', 'rgb(20, 61, 48)')
      expect(await page.locator('body').evaluate(el => getComputedStyle(el).fontFamily)).toMatch(/^"Instrument Sans", Inter/)
      await page.screenshot({ path: info.outputPath(`${path === '/' ? 'sign-in' : 'not-found'}-${label}.png`), fullPage: true })
    }
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#EEF2EC')
    expect(errors).toEqual([])
  })
}

test('the light-only rules hold with no class and in Light Trak, and give way to Dark and the Next-gen themes', async ({ page, context }) => {
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  await page.goto('/no-such-page')
  await expect(page.locator('h1, h2').first()).toBeVisible()

  expect(await read(page)).toEqual(BASE)
  expect(await read(page, { theme: 'trak-pine', mode: 'light' })).toEqual(BASE)

  const dark = await read(page, { theme: 'trak-pine', mode: 'dark' })
  expect(dark).toMatchObject({ ground: '20 61 48', photo: '20 61 48', kit: BASE.kit })
  expect(dark.popUp).not.toBe(BASE.popUp)
  expect(dark.cantMakeIt).not.toBe(BASE.cantMakeIt)

  for (const mode of ['dark', 'light']) {
    const nextgen = await read(page, { theme: 'trak-nextgen', mode })
    // Its own ground, its own dark photo, its own pop-up colour; Can't make it is red only where its own Light says so.
    expect([mode, nextgen.ground, nextgen.photo, nextgen.kit]).toEqual([mode, mode === 'dark' ? '14 17 22' : '243 246 250', '14 17 22', BASE.kit])
    expect([mode, nextgen.popUp === BASE.popUp]).toEqual([mode, false])
    expect([mode, nextgen.cantMakeIt === BASE.cantMakeIt]).toEqual([mode, mode === 'light'])
  }
})
