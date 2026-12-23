import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-735 (Player look 12/15, index TRAK-723), TRAK-992 (one Settings design): with player_frame on, the player's
// Settings in a real browser on a laptop (1440×900 and 1024×768) and a phone (390×844): the card with the shirt badge
// in kit lettering and the coach by name, then the rows with their state. On a phone each row opens its own page; on a
// laptop the rows are a list beside the opened row, in one card, one column of 860 px. Who can see your Trak is part of
// How Trak works. A player's /settings opens it. Nothing scrolls sideways. Production build, synthetic intercepted
// backend.
const PLAYER = '97735000-0000-4000-8000-000000000001'
const PLAN = {
  squad_player_id: 'sq-735', squad: 'U16', coach_name: 'Luis Enrique', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Right wing', also_plays: [], roles: [],
  season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
}

async function backend(context: BrowserContext, unexpected: string[], language: string | null = null) {
  const user = { id: PLAYER, email: 'player@profile735.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-profile735-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/squad_players': [{ id: 'sq-735', coach_user_id: 'coach-735', linked_player_id: PLAYER, age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/player_parent_links': [{ parent_user_id: 'parent-735' }],
    '/rest/v1/rpc/my_calendar_link': [{ created_at: '2026-10-02T10:00:00Z', last_fetched_at: null }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    // The player's own profile, or the names of his coach and parent.
    if (path === '/rest/v1/profiles') return json((url.searchParams.get('user_id') ?? '').startsWith('in.')
      ? [{ user_id: 'coach-735', full_name: 'Luis Enrique' }, { user_id: 'parent-735', full_name: 'Sheila Ebana' }]
      : [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal', language }])
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const ROWS = ['Your details', 'Your parentLinked', 'AppearanceTrak, Light', 'LanguageEnglish', 'NotificationsOn', 'CalendarIn your calendar', 'How Trak works', 'Account']
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

for (const [width, height, label] of [[1440, 900, 'laptop'], [1024, 768, 'small laptop'], [390, 844, 'phone']] as const) {
  test(`A player's Settings on a ${label}: the card, the rows with their state, each row's page, and who can see in How Trak works`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/player/profile')
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeAttached({ timeout: 15_000 })

    // The card: the badge opens My card; the coach by name, never "Linked".
    await expect(page.getByText('Right wing, U16')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Crescent Park, Coach Luis Enrique, 2026/27')).toBeVisible()
    const badge = page.getByRole('link', { name: 'My card' }).locator('[data-shirt="10"]')
    await expect(badge).toHaveText('10')
    await expect(badge).toHaveCSS('font-family', /Big Shoulders/)
    expect((await badge.boundingBox())!.width).toBe(64)
    await expect(page.getByRole('region', { name: 'Parent invitations' })).toHaveCount(0)
    await expect(page.getByText('Who can see your Trak')).toHaveCount(0)

    const list = page.getByRole('navigation', { name: 'Settings' })
    if (width >= 1024) {
      // The rows as a list, 280 px wide, beside the opened row in one card; Your details shows until a row is picked.
      await expect(list).toContainText(ROWS.join(''))
      const pane = page.getByRole('region', { name: 'Your details' })
      await expect(pane).toContainText('Lamine Yamal')
      await expect(pane).toContainText('10, from your coach')
      await expect(list.getByRole('link', { name: 'Your details' })).toHaveAttribute('aria-current', 'page')
      const [menu, shown] = [(await list.boundingBox())!, (await pane.boundingBox())!]
      expect(Math.round(menu.width)).toBe(280)
      expect(Math.round(shown.x)).toBe(Math.round(menu.x + menu.width))
      // One column, 860 px at most.
      expect(Math.round(menu.width + shown.width)).toBeLessThanOrEqual(860)
      await page.screenshot({ path: info.outputPath(`player-settings-${width}.png`), fullPage: true })

      await list.getByRole('link', { name: /Appearance/ }).click()
      await expect(page).toHaveURL(/\/player\/profile\/appearance$/)
      const look = page.getByRole('region', { name: 'Appearance' })
      await expect(look.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: /^Trak/ })).toHaveAttribute('aria-checked', 'true')
      await expect(look.getByRole('group', { name: 'Dark or light' }).getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true')
      // The top bar names the row and leads back to Settings.
      await expect(page.getByRole('heading', { level: 1, name: 'Appearance' })).toBeAttached()
      await page.screenshot({ path: info.outputPath(`player-settings-appearance-${width}.png`), fullPage: true })
      await list.getByRole('link', { name: /Account/ }).click()
      await expect(page).toHaveURL(/\/player\/profile\/account$/)
      await expect(page.getByRole('region', { name: 'Account' }).getByRole('button', { name: 'Sign out' })).toBeVisible()
    } else {
      await expect(list.getByRole('listitem')).toHaveText(ROWS)
      await page.screenshot({ path: info.outputPath('player-settings-390.png'), fullPage: true })

      // A row opens its own page: the header names it and leads back to Settings.
      await list.getByRole('link', { name: /Your details/ }).click()
      await expect(page).toHaveURL(/\/player\/profile\/details$/)
      await expect(page.getByRole('heading', { level: 1, name: 'Your details' })).toBeVisible()
      await expect(page.getByText('10, from your coach')).toBeVisible()
      await expect(list).toHaveCount(0)
      await page.screenshot({ path: info.outputPath('player-settings-details-390.png'), fullPage: true })
      await page.getByRole('link', { name: 'Settings' }).first().click()
      await expect(page).toHaveURL(/\/player\/profile$/)

      await list.getByRole('link', { name: /Appearance/ }).click()
      await expect(page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio')).toHaveCount(4)
      await expect(page.getByRole('group', { name: 'Dark or light' })).toBeVisible()
      await page.screenshot({ path: info.outputPath('player-settings-appearance-390.png'), fullPage: true })

      await page.goto('/player/profile/account')
      await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByText('This device')).toBeVisible()
      for (const name of ['Send reset email', 'Sign out', 'Delete my account']) await expect(page.getByRole('button', { name })).toBeVisible()
      await page.screenshot({ path: info.outputPath('player-settings-account-390.png'), fullPage: true })
    }
    expect(await fits(page)).toBe(true)

    // How Trak works starts with who can see the player's Trak, each with what they see (TRAK-756).
    await page.goto('/player/profile')
    await list.getByRole('link', { name: 'How Trak works' }).click()
    await expect(page).toHaveURL(/\/how-it-works$/)
    await expect(page.getByRole('heading', { level: 1, name: 'How Trak works' })).toBeAttached()
    await expect(page.getByRole('region', { name: 'Who can see your Trak' }).getByRole('listitem')).toHaveText(['YouEverything your coaches share with you',
      'Your coachesWhat they write about you, and your repliesLuis Enrique',
      'Your parentYour reports, objectives, events and attendanceSheila Ebana',
      'Your teammatesThe line-up and what the squad is working on'])
    expect(await fits(page)).toBe(true)
    await page.screenshot({ path: info.outputPath(`player-how-${width}.png`), fullPage: true })

    // A player's /settings is this page; an old link to a section opens that row.
    await page.goto('/settings#language')
    await expect(page).toHaveURL(/\/player\/profile\/language$/, { timeout: 15_000 })
    await expect(page.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// English and Greek fit: Greek words run longer, so the rows and their statuses are checked in it too.
for (const [width, height] of [[1024, 768], [820, 1180], [390, 844]] as const) {
  test(`A player's Settings in Greek at ${width} px: every row and its status fit`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, 'el')
    await page.goto('/player/profile')
    const list = page.getByRole('navigation', { name: 'Ρυθμίσεις' })
    await expect(list.getByText('Στο ημερολόγιό σου')).toBeVisible({ timeout: 15_000 })
    await expect(list.getByText('Ελληνικά')).toBeVisible()
    // No word in the list is cut short, and nothing runs past the window.
    expect(await list.locator('span').evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))).toEqual([])
    expect(await fits(page)).toBe(true)
    await page.screenshot({ path: info.outputPath(`player-settings-el-${width}.png`), fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
