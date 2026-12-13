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
