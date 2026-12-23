import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-695 (Player frame 1/14, index TRAK-690; Imad, 2 Dec): the player app's seven sections in one frame, behind the
// academy's player_frame switch, in a real browser at four sizes: a laptop (1440×900) and a tablet held sideways
// (1024×768) get the side menu, the tablet starting folded to its rail; a tablet held upright (834×1112) and a phone
// (390×844) get Home, Events, Development, Matches and More. Switch off: today's four tabs. Nothing scrolls sideways.
// Production build, synthetic intercepted backend.
const PLAYER = '97695000-0000-4000-8000-000000000001'
// TRAK-992: the player's last section is Settings; the player's card is the profile.
const SECTIONS = ['Home', 'Events', 'Development', 'Matches', 'Stats', 'My card', 'Settings']

async function backend(context: BrowserContext, features: string[], unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@frame695.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-frame695-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Synthetic Player' }])
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(false)
    // A player's switches (family_look, player_frame) are read through family_feature_on.
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Trak Test Academy', logo_url: null }])
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function open(page: Page, context: BrowserContext, width: number, height: number, path: string, features = ['events', 'family_look', 'player_frame']) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, features, unexpected)
  await page.goto(path)
  return { unexpected, errors }
}

for (const [width, height, label, folded] of [[1440, 900, 'laptop', false], [1024, 768, 'tablet held sideways', true]] as const) {
  test(`the side menu with the seven sections, on a ${label}`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height, '/player/home')
    const menu = page.getByRole('navigation', { name: 'Player' })
    for (const section of SECTIONS) await expect(menu.getByRole('button', { name: new RegExp(`^${section}`) })).toBeAttached()
    await expect(menu.getByRole('button', { name: /^Home/ })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByText('Trak Test Academy').first()).toBeAttached()
    await expect(page.getByText('Synthetic Player').first()).toBeAttached()
    await expect(page.getByRole('tablist')).toHaveCount(0)
    // A tablet held sideways starts on the icon rail; it still opens.
    const fold = page.getByRole('button', { name: folded ? 'Expand sidebar' : 'Collapse sidebar' })
    await expect(fold).toHaveAttribute('aria-expanded', folded ? 'false' : 'true')
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--rail-w').trim())).toBe(folded ? '68px' : '192px')
    await menu.getByRole('button', { name: /^Development/ }).click()
    // TRAK-856: the player look is always on, so Development opens on Objectives.
    await expect(page).toHaveURL(/\/player\/development\/objectives$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Development' })).toBeAttached()
    await expect(menu.getByRole('button', { name: /^Development/ })).toHaveAttribute('aria-current', 'page')
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

for (const [width, height, label] of [[834, 1112, 'tablet held upright'], [390, 844, 'phone']] as const) {
  test(`four tabs and More, on a ${label}`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height, '/player/events')
    const bar = page.getByRole('tablist', { name: 'Player' })
    await expect(bar.getByRole('tab')).toHaveText(['Home', 'Events', 'Development', 'Matches', 'More'])
    await expect(bar.getByRole('tab', { name: 'Events' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible()
    await expect(page.getByRole('button', { name: /sidebar/ })).toHaveCount(0)
    await bar.getByRole('tab', { name: 'More' }).click()
    const sheet = page.getByRole('dialog', { name: 'More' })
    // TRAK-726: in the look, My card leads More.
    await expect(sheet.getByRole('link')).toHaveText(['My card', 'Stats', 'Settings'])
    await sheet.getByRole('link', { name: 'Stats' }).click()
    await expect(page).toHaveURL(/\/player\/stats$/)
    await expect(page.getByRole('dialog', { name: 'More' })).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: 'Stats' })).toBeVisible()
    await expect(bar.getByRole('tab', { name: 'More' })).toHaveAttribute('aria-selected', 'true')
    await bar.getByRole('tab', { name: 'Matches' }).click()
    await expect(page).toHaveURL(/\/player\/matches$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Matches' })).toBeVisible()
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

test('switch off: today\'s four tabs, and a new section\'s link opens Home', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 390, 844, '/player/stats', ['events'])
  await expect(page).toHaveURL(/\/player\/home$/)
  await expect(page.getByRole('tablist', { name: 'Player' }).getByRole('tab')).toHaveText(['Home', 'Matches', 'Trainings', 'Profile'])
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
