import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-806 (Kostas, 13 Dec): "+" › New event asks Repeats weekly, so a coach sees it before publishing. On a laptop
// (Create's pop-up) and a phone (the "+" in the tab bar), the longer form stays whole on screen, and Save makes every
// week as drafts in one series, in one write. Synthetic intercepted backend. Test people are named after footballers.
const COACH = '98060000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, posted: Record<string, unknown>[][], unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e806.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e806-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-806', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([{ id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' }])
    if (path === '/rest/v1/coach_calendar_events' && req.method() === 'POST') {
      const rows = req.postDataJSON() as Record<string, unknown>[]
      posted.push(rows)
      return json(rows.map((_, i) => ({ id: `e806-${posted.length}-${i + 1}` })), 201)
    }
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** `days` after today, as YYYY-MM-DD in the browser's own calendar. */
const inDays = (page: Page, days: number) => page.evaluate(n => {
  const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() + n)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}, days)

async function pickDay(page: Page, label: string, day: string) {
  await page.getByRole('button', { name: new RegExp(`^${label}\\b`) }).click()
  const calendar = page.getByRole('dialog', { name: `${label} calendar` })
  for (let step = 0; step < 4; step++) {
    const cell = calendar.locator(`[data-present] [data-date="${day}"]`)
    if (await cell.count()) { await cell.click(); break }
    await calendar.getByRole('button', { name: 'Next month' }).click()
    await page.waitForTimeout(400)
  }
  await expect(calendar).toBeHidden()
}

async function makeWeekly(page: Page, open: () => Promise<void>) {
  await open()
  await page.waitForTimeout(500) // the shape's grow-in
  await page.getByRole('textbox', { name: 'Title' }).fill('Finishing in the box')
  await page.getByRole('button', { name: /^Start/ }).click()
  await page.getByRole('option', { name: '18:00' }).click()
  const repeat = page.getByRole('switch', { name: 'Repeats weekly' })
  await expect(repeat).toBeVisible()
  await repeat.click()
  await pickDay(page, 'Ends on', await inDays(page, 14))
  const save = page.getByRole('button', { name: 'Save 3 drafts' })
  // The longer form is still whole on screen: its last button can be reached without scrolling the page.
  await expect(save).toBeInViewport({ ratio: 1 })
  await save.click()
  await expect(page.getByText('Saved 3 events as drafts. Tap Publish when they’re ready.')).toBeVisible()
}

for (const [device, size, open] of [
  ['laptop', { width: 1280, height: 800 }, async (page: Page) => {
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'New event' }).click()
  }],
  ['phone', { width: 390, height: 844 }, async (page: Page) => {
    await page.getByRole('button', { name: 'Quick add' }).click()
    await page.getByRole('menu', { name: 'Quick add' }).getByRole('menuitem', { name: 'New event' }).click()
  }],
] as const) {
  test(`on a ${device}, New event's Repeats weekly makes every week as drafts in one write`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[][] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize(size)
    await backend(context, posted, unexpected)
    await page.goto('/coach/schedule')
    await makeWeekly(page, () => open(page))
    expect(posted).toHaveLength(1)
    const rows = posted[0]
    expect(rows.map(row => row.event_date)).toEqual([await inDays(page, 0), await inDays(page, 7), await inDays(page, 14)])
    expect(new Set(rows.map(row => row.series_id)).size).toBe(1)
    expect(rows[0].series_id).toEqual(expect.any(String))
    for (const row of rows) expect(row).toMatchObject({ event_type: 'training', published: false, title: 'Finishing in the box' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

// TRAK-807 (Kostas's live check, 13 Dec): an off switch could only be seen with the mouse over it, as its track was the
// pop-up's own grey; it now has an outline at least 3:1 against what is behind it.
for (const [device, size, open] of [
  ['laptop', { width: 1280, height: 800 }, (page: Page) => page.getByRole('button', { name: 'Create', exact: true }).click()
    .then(() => page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'New event' }).click())],
  ['phone', { width: 390, height: 844 }, (page: Page) => page.getByRole('button', { name: 'Quick add' }).click()
    .then(() => page.getByRole('menu', { name: 'Quick add' }).getByRole('menuitem', { name: 'New event' }).click())],
] as const) {
  test(`on a ${device}, an off Repeats weekly switch is visible without hovering`, async ({ page, context }) => {
    const unexpected: string[] = []
    await page.setViewportSize(size)
    await backend(context, [], unexpected)
    await page.goto('/coach/schedule')
    await open(page)
    const repeat = page.getByRole('switch', { name: 'Repeats weekly' })
    await expect(repeat).not.toBeChecked()
    await page.mouse.move(0, 0)
    const contrast = await repeat.evaluate(button => {
      const track = button.firstElementChild as HTMLElement
      const rgb = (text: string) => (text.match(/rgba?\(([^)]+)\)/)?.[1] ?? '').split(',').slice(0, 3).map(Number)
      // What is behind the switch: the nearest box with a background of its own.
      let behind: Element | null = button.parentElement
      while (behind && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement
      const light = ([r, g, b]: number[]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
      const edge = rgb(getComputedStyle(track).boxShadow)
      if (edge.length < 3) return 0
      const [a, b] = [light(edge), light(rgb(getComputedStyle(behind!).backgroundColor))].sort((x, y) => y - x)
      return (a + 0.05) / (b + 0.05)
    })
    expect(contrast).toBeGreaterThanOrEqual(3)
    expect(unexpected).toEqual([])
  })
}

// TRAK-807: on a short laptop screen the New event pop-up, made tall by the repeat, scrolls so Save can be reached.
test('on a short laptop, the New event pop-up scrolls to Save once Repeats weekly is on', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[][] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 600 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'New event' }).click()
  const dialog = page.getByRole('dialog', { name: 'New event' })
  await page.waitForTimeout(500)
  await dialog.getByRole('textbox', { name: 'Title' }).fill('Finishing in the box')
  await dialog.getByRole('button', { name: /^Start/ }).click()
  await page.getByRole('option', { name: '18:00' }).click()
  await dialog.getByRole('switch', { name: 'Repeats weekly' }).click()
  // The coach scrolls with the mouse over the pop-up, as a person would.
  const box = (await dialog.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, Math.min(box.y + box.height / 2, 600))
  await page.mouse.wheel(0, 1200)
  await page.waitForTimeout(400)
  await expect(dialog.getByRole('button', { name: /^Save/ })).toBeInViewport({ ratio: 1 })
  await expect(dialog.getByRole('button', { name: /^Ends on/ })).toBeInViewport({ ratio: 1 })
  // The end date's calendar still opens whole, on screen.
  await dialog.getByRole('button', { name: /^Ends on/ }).click()
  const calendar = page.getByRole('dialog', { name: 'Ends on calendar' })
  await page.waitForTimeout(600)
  await expect(calendar).toBeInViewport({ ratio: 1 })
  await calendar.getByRole('button', { name: 'Next month' }).click()
  await page.waitForTimeout(600)
  await calendar.locator('[data-present] [data-date]').last().click()
  await expect(calendar).toBeHidden()
  const save = dialog.getByRole('button', { name: /^Save \d+ drafts$/ })
  await save.scrollIntoViewIfNeeded()
  await expect(save).toBeInViewport({ ratio: 1 })
  await save.click()
  await expect.poll(() => posted.length).toBe(1)
  expect(posted[0].length).toBeGreaterThan(3)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
