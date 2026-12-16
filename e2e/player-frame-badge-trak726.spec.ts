import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-726 (Player look 3/15, index TRAK-723): with player_frame and player_look on, the frame carries the player. On a
// phone his shirt number opens My card and More leads with My card; on a laptop the foot of the side menu is him. Switch
// off: as today. Production build, synthetic intercepted backend.
const PLAYER = '97726000-0000-4000-8000-000000000001'
const FRAME = ['events', 'family_look', 'player_frame']

async function backend(context: BrowserContext, features: string[], unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@badge726.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-badge726-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Paolo Maldini' }])
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(false)
    // A player's switches (family_look, player_frame) are read through family_feature_on.
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Trak Test Academy', logo_url: null }])
    // TRAK-726: his roster row (number 3, U18), no number at sign-up, and the coach's position.
    if (path === '/rest/v1/squad_players') return json([{ age_group: 'U18', status: 'active', shirt_number: 3 }])
    if (path === '/rest/v1/player_details') return json(url.searchParams.get('select') === 'shirt_number' ? { shirt_number: null } : [])
    if (path === '/rest/v1/rpc/season_plan_for_player') return json([{ squad_player_id: 'sq-726', squad: 'U18', coach_name: 'Arrigo Sacchi', time_zone: 'Asia/Dubai',
      starts_on: '2026-08-01', ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Defender', also_plays: [],
      roles: [], season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z' }])
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, width: number, height: number, features: string[]) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, features, unexpected)
  await page.goto('/player/home')
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeAttached()
  return { unexpected, errors }
}

test('phone: the badge on Home opens My card, which has no badge of its own', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 390, 844, [...FRAME, 'player_look'])
  const bar = page.locator('header').first()
  const badge = bar.getByRole('link', { name: 'My card' })
  await expect(badge).toHaveText('3')
  await expect(bar).toContainText('Paolo')
  await expect(bar).toContainText('U18, Trak Test Academy')
  // Kit lettering: the number is in Big Shoulders.
  expect(await badge.locator('[data-shirt]').evaluate(el => getComputedStyle(el).fontFamily)).toMatch(/^"Big Shoulders"/)
  expect((await badge.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await badge.click()
  await expect(page).toHaveURL(/\/player\/card$/)
  await expect(page.getByRole('heading', { level: 1, name: 'My card' })).toBeVisible()
  await expect(page.locator('header').first().getByRole('link', { name: 'My card' })).toHaveCount(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('phone: More leads with My card, his position under it, then Stats, then Profile', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 390, 844, [...FRAME, 'player_look'])
  await page.getByRole('tablist', { name: 'Player' }).getByRole('tab', { name: 'More' }).click()
  const rows = page.getByRole('dialog', { name: 'More' }).getByRole('link')
  await expect(rows).toHaveCount(3)
  expect(await rows.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(['/player/card', '/player/stats', '/player/profile'])
  await expect(rows.first()).toContainText('My card')
  // No report yet: his position alone, as the season plan writes it.
  await expect(rows.first()).toContainText('Defender')
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('laptop: the foot of the side menu is the player, with his badge and squad', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 1440, 900, [...FRAME, 'player_look'])
  // The menu draws the player twice (the side and its sheet); the one on screen.
  const badge = page.locator('[data-shirt]').locator('visible=true')
  await expect(badge).toHaveText('3')
  const foot = badge.locator('xpath=ancestor::div[1]')
  await expect(foot).toContainText('Paolo Maldini')
  // TRAK-804: the menu's top names the academy, so the foot says only his squad.
  await expect(foot).toContainText('U18')
  await expect(foot).not.toContainText('Trak Test Academy')
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('switch off: the phone frame is as today, with no badge', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 390, 844, FRAME)
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page.locator('[data-shirt]')).toHaveCount(0)
  await page.getByRole('tablist', { name: 'Player' }).getByRole('tab', { name: 'More' }).click()
  const rows = page.getByRole('dialog', { name: 'More' }).getByRole('link')
  await expect(rows).toHaveCount(3)
  expect(await rows.evaluateAll(links => links.map(link => link.getAttribute('href')))).toEqual(['/player/stats', '/player/card', '/player/profile'])
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
