import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-992 (design rules, 23 Dec): one Settings design on every role. On a phone, the person's card and a card of
// rows, each row opening its own page; on a laptop, the same rows as a list beside the opened row, in one card.
// Production build, synthetic intercepted backend. Footballers' names.
const COACH = '99200000-0000-4000-8000-000000000001'

type Role = 'coach'
const PEOPLE: Record<Role, { id: string; name: string; email: string }> = {
  coach: { id: COACH, name: 'Jurgen Klopp', email: 'jurgen.klopp@e992.test' },
}

async function backend(context: BrowserContext, role: Role, unexpected: string[], writes: string[]) {
  const who = PEOPLE[role]
  const user = { id: who.id, email: who.email, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: who.id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e992-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (req.method() !== 'GET' && !path.startsWith('/rest/v1/rpc/') && path !== '/rest/v1/telemetry_events') writes.push(`${req.method()} ${path}`)
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: who.id, id: who.id, role, full_name: who.name }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-992', coach_role: 'Head coach', team: 'U18, U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-992', name: 'Trak Test Academy', logo_url: null }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(true)
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, role: Role, path: string, width: number, height: number) {
  const unexpected: string[] = [], writes: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, role, unexpected, writes)
  await page.goto(path)
  return { unexpected, writes, errors }
}

/** Nothing runs past the window's right edge. */
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

const COACH_ROWS = ['Your details', 'Club', 'Language', 'Notifications', 'How Trak works', 'Account']

test("coach, phone: the person's card, then rows that each open their own page", async ({ page, context }, info) => {
  const seen = await open(page, context, 'coach', '/settings', 390, 844)
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  const main = page.locator('main, #root').first()
  await expect(main.getByText('Jurgen Klopp').first()).toBeVisible()
  await expect(main.getByText('Head coach')).toBeVisible()

  // The one order, each row with what it is set to now.
  const rows = page.getByRole('list').filter({ has: page.getByRole('link', { name: /Your details/ }) }).getByRole('link')
  await expect(rows).toHaveText([/^Your details$/, /^ClubTrak Test Academy$/, /^LanguageEnglish$/, /^NotificationsOn$/, /^How Trak works$/, /^Account$/])
  // Settings has the phone's tab bar, and Create is white on it: Settings is an opened page.
  await expect(page.getByRole('tablist', { name: 'Coach' })).toBeVisible()
  expect(await fits(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('coach-settings-390.png'), fullPage: true })

  // A row opens its own page, under its own name, with the way back to Settings.
  await rows.filter({ hasText: 'Language' }).click()
  await expect(page).toHaveURL(/\/settings\/language$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Language' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'English' })).toBeChecked()
  await expect(page.getByRole('link', { name: /Your details/ })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('coach-settings-language-390.png'), fullPage: true })
  await page.getByRole('link', { name: 'Back' }).click()
  await expect(page).toHaveURL(/\/settings$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()

  // Your details: the name, and a save bar only while there is something to save.
  await page.getByRole('link', { name: /Your details/ }).click()
  const name = page.getByLabel('Full name')
  await expect(name).toHaveValue('Jurgen Klopp')
  await expect(page.getByRole('group', { name: 'Unsaved changes' })).toHaveCount(0)
  await name.fill('Jurgen Norbert Klopp')
  await expect(page.getByRole('group', { name: 'Unsaved changes' })).toContainText('1 unsaved change')
  await page.screenshot({ path: info.outputPath('coach-settings-details-390.png'), fullPage: true })
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(name).toHaveValue('Jurgen Klopp')
  await expect(page.getByRole('group', { name: 'Unsaved changes' })).toHaveCount(0)

  expect(seen.writes).toEqual([])
  expect(seen.unexpected).toEqual([])
  expect(seen.errors).toEqual([])
})

test('coach, phone: Account has the email, the password, sign out and delete', async ({ page, context }, info) => {
  const seen = await open(page, context, 'coach', '/settings/account', 390, 844)
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible()
  await expect(page.getByText('jurgen.klopp@e992.test')).toBeVisible()
  for (const name of ['Send reset email', 'Sign out', 'Delete my account']) await expect(page.getByRole('button', { name })).toBeVisible()
  expect(await fits(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('coach-settings-account-390.png'), fullPage: true })
  expect(seen.unexpected).toEqual([])
  expect(seen.errors).toEqual([])
})

for (const [width, height] of [[1024, 768], [1440, 900]] as const) {
  test(`coach, laptop ${width}: the rows as a list beside the opened row, in one card`, async ({ page, context }, info) => {
    const seen = await open(page, context, 'coach', '/settings', width, height)
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    const list = page.getByRole('navigation', { name: 'Settings', exact: true })
    await expect(list.getByRole('link')).toHaveText([/^Your details$/, /^ClubTrak Test Academy$/, /^LanguageEnglish$/, /^NotificationsOn$/, /^How Trak works$/, /^Account$/])
    // The first row is open until another is picked.
    await expect(list.getByRole('link', { name: 'Your details' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 2, name: 'Your details' })).toBeVisible()
    await expect(page.getByLabel('Full name')).toHaveValue('Jurgen Klopp')

    // The list and the opened row share one card, side by side.
    const boxes = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Settings"]')!, card = nav.parentElement!, pane = card.querySelector('section')!
      const box = (el: Element) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, width: r.width } }
      return { nav: box(nav), pane: box(pane), card: box(card), radius: getComputedStyle(card).borderRadius }
    })
    expect(boxes.radius).toBe('16px')
    expect(boxes.nav.width).toBe(280)
    expect(boxes.pane.left).toBeGreaterThanOrEqual(boxes.nav.right - 1)
    expect(boxes.pane.right).toBeLessThanOrEqual(boxes.card.right)
    expect(Math.abs(boxes.pane.top - boxes.nav.top)).toBeLessThanOrEqual(1)
    expect(await fits(page)).toBe(true)
    await page.screenshot({ path: info.outputPath(`coach-settings-${width}.png`) })

    // Another row swaps the pane; the top bar says where the coach is.
    await list.getByRole('link', { name: /Account/ }).click()
    await expect(page).toHaveURL(/\/settings\/account$/)
    await expect(page.getByRole('heading', { level: 2, name: 'Account' })).toBeVisible()
    await expect(list.getByRole('link', { name: 'Account' })).toHaveAttribute('aria-current', 'page')
    const bar = page.locator('header').filter({ has: page.getByRole('button', { name: /Create/ }) })
    await expect(bar.getByRole('link', { name: 'Settings' })).toBeVisible()
    await expect(bar).toContainText('Account')
    await list.getByRole('link', { name: /Notifications/ }).click()
    await expect(page.getByRole('switch', { name: "Can't make it" })).toBeChecked()
    await expect(bar).not.toContainText('Account')
    await page.screenshot({ path: info.outputPath(`coach-settings-notifications-${width}.png`) })
    // Back leaves the row for Settings, whichever rows were looked at on the way.
    await page.goBack()
    await expect(page).toHaveURL(/\/settings$/)

    expect(seen.writes).toEqual([])
    expect(seen.unexpected).toEqual([])
    expect(seen.errors).toEqual([])
  })
}

test('an old link to a section opens that row', async ({ page, context }) => {
  await open(page, context, 'coach', '/settings#language', 1440, 900)
  await expect(page).toHaveURL(/\/settings\/language$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Language' })).toBeVisible()
})
