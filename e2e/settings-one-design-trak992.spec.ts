import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { openedReport, reportCards } from './parent-reports'

// TRAK-992 (design rules, 23 Dec): one Settings design on every role. On a phone, the person's card and a card of
// rows, each row opening its own page; on a laptop, the same rows as a list beside the opened row, in one card.
// Production build, synthetic intercepted backend. Footballers' names.
const COACH = '99200000-0000-4000-8000-000000000001'
const PARENT = '99200000-0000-4000-8000-000000000002'
const DANIEL = '99200000-0000-4000-8000-000000000003'
const CHRISTIAN = '99200000-0000-4000-8000-000000000004'

type Role = 'coach' | 'parent'
const PEOPLE: Record<Role, { id: string; name: string; email: string }> = {
  coach: { id: COACH, name: 'Jurgen Klopp', email: 'jurgen.klopp@e992.test' },
  parent: { id: PARENT, name: 'Paolo Maldini', email: 'paolo.maldini@e992.test' },
}
// What the coach shared with the family: the squad, the position and the coach's name.
const PLAN = { squad_player_id: 'sq-992', squad: 'U16', coach_name: 'Stefano Pioli', time_zone: 'Europe/Athens', starts_on: '2026-09-01',
  ends_on: '2027-06-30', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Left back', also_plays: [], roles: [],
  season_objectives: [], objectives: [], is_new: false, shared_at: '2026-09-01T10:00:00Z' }

async function backend(context: BrowserContext, role: Role, unexpected: string[], writes: string[], language: string | null = null) {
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
    if (path === '/rest/v1/profiles') {
      const rows = role === 'coach' || url.searchParams.get('user_id') === `eq.${who.id}`
        ? [{ user_id: who.id, id: who.id, role, full_name: who.name, language }]
        : [{ user_id: DANIEL, full_name: 'Daniel Maldini' }, { user_id: CHRISTIAN, full_name: 'Christian Maldini' }]
      return json(req.headers().accept?.includes('vnd.pgrst.object') ? rows[0] : rows)
    }
    if (role === 'parent') {
      if (path === '/rest/v1/player_parent_links') return json([{ player_user_id: DANIEL }, { player_user_id: CHRISTIAN }])
      if (path === '/rest/v1/parental_consents') return json([{ id: '99200000-0000-4000-8000-00000000000a', relationship_declared: 'legal_guardian',
        purposes: { coaching_records: true, recognition: true }, notice_version: '2026-10-09.1', consent_text: 'Synthetic approval wording.' }])
      if (path === '/rest/v1/squad_players') return json([{ id: 'sq-992', coach_user_id: COACH }])
      // Two reports sent, except in the Greek cases: the children's list with nothing beside it.
      const sent = language ? [] : ['2026-10-25', '2026-11-29'].map(report_day => ({
        evaluation_id: `ev-${report_day}`, sent_at: `${report_day}T18:00:00Z`, note: '',
        report: { squad_player_id: 'sq-992', player_name: 'Christian Maldini', squad: 'U16', season_starts_on: '2026-09-01', period_from: '2026-09-01',
          report_day, last_report_day: null, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments: [] } }))
      if (path === '/rest/v1/report_for_family') return json(reportCards(sent))
      if (path === '/rest/v1/rpc/open_family_report') return json(openedReport(sent, req.postDataJSON()))
      if (path === '/rest/v1/rpc/family_feature_on') return json(req.postDataJSON()?.p_feature === 'family_look')
      if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Trak Test Academy', logo_url: null }])
      if (path === '/rest/v1/rpc/guardian_consent_applies') return json(true)
      if (path === '/rest/v1/rpc/season_plan_for_player') return json([PLAN])
      if (path === '/rest/v1/rpc/my_calendar_link') return json([{ created_at: '2026-11-01T10:00:00Z', last_fetched_at: '2026-12-20T10:00:00Z' }])
      // The guardian made Daniel's login; Christian signed up with his own email.
      if (path === '/rest/v1/rpc/get_my_child_credentials') return json([{ roster_child_id: '99200000-0000-4000-8000-00000000000b', first_name: 'Daniel', username: 'daniel11' }])
    }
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

async function open(page: Page, context: BrowserContext, role: Role, path: string, width: number, height: number, language: string | null = null) {
  const unexpected: string[] = [], writes: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, role, unexpected, writes, language)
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
  await page.getByRole('link', { name: 'Settings', exact: true }).click()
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

// A parent's Settings are on their Profile: who they are, their children (each opening that child's page), then the
// same rows as every role. The page is still named Profile.
const PARENT_ROWS = [/^Your details$/, /^LanguageEnglish$/, /^NotificationsOn$/, /^CalendarIn your calendar$/, /^How Trak works$/, /^Account$/]

test("parent, phone: who they are, their children, then the Settings rows; a row and a child each open their own page", async ({ page, context }, info) => {
  const seen = await open(page, context, 'parent', '/parent/profile', 390, 844)
  await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Paolo Maldini').first()).toBeVisible()
  await expect(page.getByText('Trak Test Academy')).toBeVisible()

  const children = page.getByRole('region', { name: 'Your children' })
  const daniel = children.getByRole('link', { name: /Daniel Maldini/ })
  await expect(daniel).toContainText('U16, Left back')
  await expect(daniel).toContainText('Consent given')
  await expect(children.getByRole('link', { name: /Christian Maldini/ })).toBeVisible()
  // On a phone the status sits under the name, so the name keeps its line.
  const [name, status] = await Promise.all([daniel.getByText('Daniel Maldini').boundingBox(), daniel.getByText('Consent given').boundingBox()])
  expect(status!.y).toBeGreaterThan(name!.y + name!.height)

  const rows = page.getByRole('region', { name: 'Settings' }).getByRole('link')
  await expect(rows).toHaveText(PARENT_ROWS)
  for (const gone of ['Consent', 'Family', 'Sign out']) await expect(page.getByRole('button', { name: gone, exact: true })).toHaveCount(0)
  expect(await fits(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('parent-profile-390.png'), fullPage: true })

  // A row opens its own page, with the way back to Profile.
  await rows.filter({ hasText: 'Account' }).click()
  await expect(page).toHaveURL(/\/parent\/profile\/account$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible()
  await expect(page.getByText('paolo.maldini@e992.test')).toBeVisible()
  for (const button of ['Send reset email', 'Sign out', 'Delete my account']) await expect(page.getByRole('button', { name: button })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Your children' })).toHaveCount(0)
  expect(await fits(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('parent-profile-account-390.png'), fullPage: true })
  await page.getByRole('link', { name: 'Profile' }).first().click()
  await expect(page).toHaveURL(/\/parent\/profile$/)

  // A child opens their page: squad, position and coach; this guardian's consent; the login the guardian made.
  await page.getByRole('region', { name: 'Your children' }).getByRole('link', { name: /Daniel Maldini/ }).click()
  await expect(page).toHaveURL(new RegExp(`/parent/profile/child/${DANIEL}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Daniel Maldini' })).toBeVisible()
  for (const value of ['U16', 'Left back', 'Stefano Pioli']) await expect(page.getByText(value, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Withdraw consent for Daniel Maldini' })).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Recognition awards' })).toBeChecked() // TRAK-768: the awards answer
  const login = page.getByRole('region', { name: "Daniel's login" })
  await expect(login.getByText('daniel11')).toBeVisible()
  expect(await fits(page)).toBe(true)
  await page.screenshot({ path: info.outputPath('parent-child-390.png'), fullPage: true })
  // The password form opens in the card and closes again; nothing is saved.
  await login.getByRole('button', { name: 'Set a new password' }).click()
  await expect(login.getByLabel("Daniel's new password", { exact: true })).toBeVisible()
  await expect(login.getByLabel("Confirm Daniel's password", { exact: true })).toBeVisible()
  await page.screenshot({ path: info.outputPath('parent-child-password-390.png'), fullPage: true })
  await login.getByRole('button', { name: 'Cancel' }).click()
  await expect(login.getByRole('button', { name: 'Set a new password' })).toBeVisible()

  expect(seen.writes).toEqual([])
  expect(seen.unexpected).toEqual([])
  expect(seen.errors).toEqual([])
})

for (const [width, height] of [[1024, 768], [1440, 900]] as const) {
  test(`parent, laptop ${width}: the rows as a list beside the opened row, under their children`, async ({ page, context }, info) => {
    // An old link to Settings opens Profile.
    const seen = await open(page, context, 'parent', '/settings', width, height)
    await expect(page).toHaveURL(/\/parent\/profile$/, { timeout: 15_000 })
    const list = page.getByRole('navigation', { name: 'Settings', exact: true })
    await expect(list.getByRole('link')).toHaveText(PARENT_ROWS)
    await expect(list.getByRole('link', { name: 'Your details' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByLabel('Full name')).toHaveValue('Paolo Maldini')
    const daniel = page.getByRole('region', { name: 'Your children' }).getByRole('link', { name: /Daniel Maldini/ })
    await expect(daniel).toContainText('Consent given')
    // On a laptop the status sits at the end of the child's row.
    const [name, status] = await Promise.all([daniel.getByText('Daniel Maldini').boundingBox(), daniel.getByText('Consent given').boundingBox()])
    expect(status!.x).toBeGreaterThan(name!.x + name!.width)
    // The child's reports sit beside the children where both have room, and under them where they don't.
    const reports = page.getByRole('region', { name: 'Christian’s reports' })
    await expect(reports.getByRole('link')).toHaveCount(2)
    const [kids, sent] = await Promise.all([page.getByRole('region', { name: 'Your children' }).boundingBox(), reports.boundingBox()])
    if (width >= 1280) expect(sent!.x).toBeGreaterThanOrEqual(kids!.x + kids!.width)
    else expect(sent!.y).toBeGreaterThanOrEqual(kids!.y + kids!.height)

    const boxes = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Settings"]')!, card = nav.parentElement!, pane = card.querySelector('section')!
      const box = (el: Element) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width } }
      return { nav: box(nav), pane: box(pane), card: box(card) }
    })
    expect(boxes.nav.width).toBe(280)
    expect(boxes.pane.left).toBeGreaterThanOrEqual(boxes.nav.right - 1)
    expect(boxes.pane.right).toBeLessThanOrEqual(boxes.card.right)
    expect(await fits(page)).toBe(true)
    // Daniel's login is on his page, not here.
    await expect(page.getByRole('region', { name: /login/ })).toHaveCount(0)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`parent-profile-${width}.png`), fullPage: true })

    await list.getByRole('link', { name: /Calendar/ }).click()
    await expect(page).toHaveURL(/\/parent\/profile\/calendar$/)
    await expect(list.getByRole('link', { name: /Calendar/ })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 2, name: 'Calendar' })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`parent-profile-calendar-${width}.png`), fullPage: true })

    await page.goto(`/parent/profile/child/${CHRISTIAN}`)
    await expect(page.getByRole('button', { name: 'Withdraw consent for Christian Maldini' })).toBeVisible()
    // Christian has his own email, so there is no login here for the guardian to reset.
    await expect(page.getByRole('region', { name: /login/ })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`parent-child-${width}.png`), fullPage: true })

    expect(seen.writes).toEqual([])
    expect(seen.unexpected).toEqual([])
    expect(seen.errors).toEqual([])
  })
}

// English and Greek fit: Greek words run longer, so the rows and their statuses are checked in it too.
for (const [width, height] of [[1440, 900], [1024, 768], [820, 1180], [390, 844]] as const) {
  test(`parent, Greek at ${width} px: every row and its status fit`, async ({ page, context }, info) => {
    const seen = await open(page, context, 'parent', '/parent/profile', width, height, 'el')
    const list = page.getByRole('navigation', { name: 'Ρυθμίσεις' })
    await expect(list.getByText('Στο ημερολόγιό σου')).toBeVisible({ timeout: 15_000 })
    await expect(list.getByText('Ελληνικά')).toBeVisible()
    await expect(page.getByRole('link', { name: /Daniel Maldini/ })).toBeVisible()
    expect(await list.locator('span').evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))).toEqual([])
    expect(await fits(page)).toBe(true)
    await page.screenshot({ path: info.outputPath(`parent-profile-el-${width}.png`), fullPage: true })
    expect(seen.unexpected).toEqual([])
    expect(seen.errors).toEqual([])
  })
}
