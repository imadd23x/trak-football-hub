import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { lightPine } from './chip-contrast'

// TRAK-712 (TRAK-711 step 1, Imad 3 Dec): on a laptop (1280 × 800), Create › New event opens in the centred pop-up with
// the page dimmed, not in a card hanging from the button. The same form; the date picker opens inside the pop-up, not
// cut off by its edge. Save draft saves and closes; Escape closes and saves nothing; focus goes back to Create.
// Matches' "Add a match" opens the same pop-up, set to Match. A phone (390 × 844) is unchanged: the form grows out of
// the "+". Production build, synthetic intercepted backend.
const COACH = '97120000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, posted: Record<string, unknown>[], unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e712.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e712-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Alex Ferguson' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-712', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/coach_calendar_events' && req.method() === 'POST') {
      posted.push(...req.postDataJSON() as Record<string, unknown>[])
      return json([{ id: 'new-712' }], 201)
    }
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function openFromCreate(page: Page) {
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'New event' }).click()
  return page.getByRole('dialog', { name: 'New event' })
}

test('on a laptop, Create › New event opens in the centred pop-up; Save draft saves; Escape saves nothing', async ({ page, context }, info) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 800 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  const dialog = await openFromCreate(page)
  await expect(dialog).toBeVisible()
  // The laptop's pop-up (TRAK-450), not hanging from the button at the top right: centred across, near the top
  // (10% down) so a picker has room below its field.
  await expect(dialog).toHaveAttribute('data-card', '')
  await page.waitForTimeout(500) // the card's grow-in
  const box = (await dialog.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(4)
  expect(Math.abs(box.y - 80)).toBeLessThan(4)
  // The same form.
  for (const name of ['Training', 'Match', 'Other', 'More details', 'Save draft']) await expect(dialog.getByRole('button', { name, exact: true })).toBeVisible()
  await expect(dialog.getByLabel('Title')).toBeVisible()
  await info.attach('laptop-dialog', { body: await page.screenshot(), contentType: 'image/png' })

  // The date picker opens inside the pop-up, over its content, and its edge doesn't cut the calendar off.
  await dialog.getByRole('button', { name: /^Date/ }).click()
  const calendar = page.getByRole('dialog', { name: 'Date calendar' })
  await expect(calendar).toBeVisible()
  await page.waitForTimeout(500)
  await expect(calendar).toBeInViewport({ ratio: 1 })
  // Nothing clips it: the calendar's own bottom row is what's on screen there, and the form hasn't scrolled away.
  const cal = (await calendar.boundingBox())!
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[aria-label="Date calendar"]'), [cal.x + cal.width / 2, cal.y + cal.height - 6])).toBe(true)
  await expect(dialog.getByRole('button', { name: 'Training', exact: true })).toBeInViewport()
  await info.attach('laptop-date-picker', { body: await page.screenshot(), contentType: 'image/png' })
  await page.keyboard.press('Escape')
  await expect(calendar).toBeHidden()
  // Escape on the calendar closes the calendar only.
  await expect(dialog).toBeVisible()

  // Save draft: saved, closed, the same toast, focus back on Create.
  // Escape on the time list closes the list only, too.
  await dialog.getByRole('button', { name: /^Start/ }).click()
  await expect(page.getByRole('listbox')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listbox')).toBeHidden()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: /^Start/ }).click()
  await page.getByRole('option', { name: '17:30' }).click()
  await dialog.getByLabel('Title').fill('Finishing in the box')
  await dialog.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByText('Draft saved. Publish it from Events.')).toBeVisible()
  await expect(dialog).toBeHidden()
  expect(posted).toHaveLength(1)
  expect(posted[0]).toMatchObject({ event_type: 'training', published: false, start_time: '17:30:00', title: 'Finishing in the box' })
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeFocused()

  // Escape closes it and saves nothing.
  const again = await openFromCreate(page)
  await expect(again).toBeVisible()
  await again.getByLabel('Title').fill('Rondos')
  await page.keyboard.press('Escape')
  await expect(again).toBeHidden()
  expect(posted).toHaveLength(1)
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeFocused()

  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

// TRAK-852 (Imad, 16 Dec; fault F5): in light Pine a pop-up is a white card, as Pen draws it, and every box in it is
// white with a line. The pop-up and its pickers were the chip colour, and the title box the page's.
test('in light Pine, the New event pop-up, its boxes and its pickers are white', async ({ page, context }, info) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 800 })
  await backend(context, [], unexpected)
  await page.goto('/coach/schedule')
  await lightPine(page)
  const dialog = await openFromCreate(page)
  await expect(dialog).toBeVisible()
  const WHITE = 'rgb(255, 255, 255)'
  await expect.soft(dialog, 'the pop-up').toHaveCSS('background-color', WHITE)
  await expect.soft(dialog.getByLabel('Title'), 'the title box').toHaveCSS('background-color', WHITE)
  await expect.soft(dialog.getByRole('button', { name: /^Date/ }), 'the date box').toHaveCSS('background-color', WHITE)
  await dialog.getByRole('button', { name: /^Date/ }).click()
  await expect.soft(page.getByRole('dialog', { name: 'Date calendar' }), 'the calendar').toHaveCSS('background-color', WHITE)
  await page.waitForTimeout(500)
  await info.attach('light-pine-date-picker', { body: await page.screenshot(), contentType: 'image/png' })
  await page.keyboard.press('Escape')
  await dialog.getByRole('button', { name: /^Start/ }).click()
  await expect.soft(page.getByRole('listbox'), 'the time list').toHaveCSS('background-color', WHITE)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await info.attach('light-pine-dialog', { body: await page.screenshot(), contentType: 'image/png' })
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test("on a laptop, Matches' Add a match opens the same pop-up, set to Match", async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 800 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/matches')
  const add = page.getByRole('button', { name: 'Add a match' }).first()
  await add.click()
  const dialog = page.getByRole('dialog', { name: 'New event' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('data-card', '')
  await expect(dialog.getByRole('button', { name: 'Match', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByLabel('Opponent')).toBeVisible()
  // Closing hands focus back to the button that opened it.
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(add).toBeFocused()
  expect(posted).toEqual([])
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('on a phone, New event still grows out of the "+"', async ({ page, context }, info) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  await page.getByRole('button', { name: 'Quick add' }).click()
  await page.getByRole('menu', { name: 'Quick add' }).getByRole('menuitem', { name: 'New event' }).click()
  const form = page.getByRole('dialog', { name: 'New event' })
  await expect(form).toBeVisible()
  await expect(form).not.toHaveAttribute('data-card', '')
  await expect(page.locator('[data-face="event"]')).toBeVisible()
  await expect(page.locator('[data-card]')).toHaveCount(0)
  await info.attach('phone-form', { body: await page.screenshot(), contentType: 'image/png' })
  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
