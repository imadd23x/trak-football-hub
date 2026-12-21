import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-938 (Tarek's live run, 20 Dec): in New event › Repeats weekly › Ends on, pressing the month title or an arrow
// closed the calendar in Safari, whose clicks leave a button unfocused. It now stays open and moves to the month, in
// Chrome and Safari's engine, on a laptop (Create's pop-up) and a phone (the "+"). Synthetic intercepted backend.
const COACH = '98380000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e938.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e938-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-938', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([{ id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' }])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Layout only: every other read is empty, and nothing is saved.
    if (path.startsWith('/rest/v1/') && (req.method() === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** The month `add` months after the calendar's, as the calendar names it ("February 2027"). */
const monthAfter = (page: Page, shown: string, add: number) => page.evaluate(([shown, add]) => {
  const date = new Date(`1 ${shown}`); date.setMonth(date.getMonth() + Number(add))
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(date)
}, [shown, add] as const)

for (const engine of ['chromium', 'webkit'] as const) {
  for (const [device, size, opener, menu] of [
    ['laptop', { width: 1280, height: 800 }, 'Create', 'Create'],
    ['phone', { width: 390, height: 844 }, 'Quick add', 'Quick add'],
  ] as const) {
    test(`${engine}, ${device}: Ends on's month title and arrows change the month without closing it`, async ({ playwright, baseURL }) => {
      const browser = await playwright[engine].launch()
      const context = await browser.newContext({ baseURL, viewport: size, serviceWorkers: 'block' })
      context.setDefaultTimeout(10_000)
      const page = await context.newPage()
      try {
      const unexpected: string[] = [], errors: string[] = []
      // WebKit reports the pop-up's own height watcher (TRAK-807) as this notice once Repeats weekly grows the form,
      // before any calendar opens; Sentry drops it too. Any other page error still fails the test.
      page.on('pageerror', error => { if (!error.message.startsWith('ResizeObserver loop')) errors.push(error.message) })
      await backend(context, unexpected)
      await page.goto('/coach/schedule')
      await page.getByRole('button', { name: opener, exact: true }).click()
      await page.getByRole('menu', { name: menu }).getByRole('menuitem', { name: 'New event' }).click()
      await page.waitForTimeout(500) // the shape's grow-in
      await page.getByRole('switch', { name: 'Repeats weekly' }).click()
      await page.getByRole('button', { name: /^Ends on\b/ }).click()

      const calendar = page.getByRole('dialog', { name: 'Ends on calendar' })
      const title = calendar.getByRole('button', { name: /, choose month and year$/ })
      const shown = (await title.getAttribute('aria-label'))!.replace(', choose month and year', '')
      const [later, after] = [await monthAfter(page, shown, 2), await monthAfter(page, shown, 3)]

      await title.click()
      await expect(calendar.getByRole('group', { name: 'Choose a month' })).toBeVisible()
      await calendar.getByRole('button', { name: later, exact: true }).click()
      await expect(title).toHaveAccessibleName(`${later}, choose month and year`)
      await calendar.getByRole('button', { name: 'Next month' }).click()
      await expect(title).toHaveAccessibleName(`${after}, choose month and year`)
      await calendar.getByRole('button', { name: 'Previous month' }).click()
      await expect(title).toHaveAccessibleName(`${later}, choose month and year`)
      await expect(calendar).toBeVisible()

      expect(errors).toEqual([])
      expect(unexpected).toEqual([])
      } finally { await browser.close() }
    })
  }
}
