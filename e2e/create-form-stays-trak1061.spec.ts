import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1061 (Kostas, 29 Dec): on a phone, "+"'s forms stay whole on screen when the page scrolls under them. An iPhone
// scrolls the page when its keyboard opens; the tab bar then shrank and took the form off the left edge. The keyboard
// itself can't be opened here, so the scroll is made by hand. Synthetic intercepted backend; test people are footballers.
const COACH = '98060000-0000-4000-8000-000000001061'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e1061.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e1061-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Alex Ferguson' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-1061', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'awards'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([{ id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' }])
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** The page moves up in small steps, as under a thumb or an opening keyboard. */
const scrollDown = async (page: Page) => {
  await page.evaluate(async () => { for (let y = 25; y <= 200; y += 25) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)) } })
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100)
  await page.waitForTimeout(700)
}
const bar = (page: Page) => page.locator('[data-floating-bar] nav')

async function open(page: Page, context: BrowserContext, width: number) {
  const unexpected: string[] = []
  await page.setViewportSize({ width, height: 700 })
  await backend(context, unexpected)
  await page.goto('/coach/schedule')
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeVisible()
  // An empty test page is too short to scroll; a phone with its keyboard up scrolls any page.
  await page.addStyleTag({ content: 'body { padding-bottom: 600px !important }' })
  return unexpected
}
async function choose(page: Page, row: string) {
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menuitem', { name: row }).click()
  await page.waitForTimeout(700)
}
async function close(page: Page, face: string) {
  await page.locator(`[data-face="${face}"]`).getByRole('button', { name: 'Close create' }).click()
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeVisible()
  await page.waitForTimeout(500)
}
async function whole(page: Page, face: string, width: number) {
  const box = (await page.locator(`[data-face="${face}"]`).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
  return box
}

for (const width of [360, 393, 440]) {
  test(`at ${width} px, New event and Give an award stay where they opened when the page scrolls`, async ({ page, context }) => {
    const unexpected = await open(page, context, width)
    for (const [row, face] of [['New event', 'event'], ['Give an award', 'award']]) {
      await page.evaluate(() => scrollTo(0, 0))
      await choose(page, row)
      const before = await whole(page, face, width)
      await scrollDown(page)
      const after = await whole(page, face, width)
      expect(Math.abs(after.x - before.x)).toBeLessThan(1)
      await close(page, face)
    }
    expect(unexpected).toEqual([])
  })
}

test('"+" pressed on a scrolled page: the small bar grows back, the form is whole, and the bar shrinks again after', async ({ page, context }) => {
  const unexpected = await open(page, context, 393)
  await scrollDown(page)
  await expect(bar(page)).toHaveAttribute('data-compact')
  await choose(page, 'New event')
  await expect(bar(page)).not.toHaveAttribute('data-compact')
  await whole(page, 'event', 393)
  await close(page, 'event')
  await page.evaluate(() => scrollTo(0, 0))
  await page.waitForTimeout(300)
  await scrollDown(page)
  await expect(bar(page)).toHaveAttribute('data-compact')
  expect(unexpected).toEqual([])
})
