import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-869, found in TRAK-855's live check (17 Dec). On a laptop a parent's Settings was 640 px wide, under the 720 px
// the Arc settings block needs for its side menu, so it showed a phone's row of tabs: "Calendar" cut at the card's
// edge, How Trak works and Account hidden beyond it with no scrollbar. And the side menu cut a long name mid-word.
// Production build, synthetic intercepted backend. Footballers' names.
const PARENT = '98690000-0000-4000-8000-000000000001'
const CHILD = '98690000-0000-4000-8000-000000000002'
const NAME = 'Giovanni van Bronckhorst'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PARENT, email: 'parent@e869.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PARENT, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e869-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') {
      const rows = url.searchParams.get('user_id') === `eq.${PARENT}`
        ? [{ id: PARENT, user_id: PARENT, role: 'parent', full_name: NAME }] : [{ user_id: CHILD, full_name: 'Paolo Maldini' }]
      return json(req.headers().accept?.includes('vnd.pgrst.object') ? rows[0] : rows)
    }
    if (path === '/rest/v1/player_parent_links') return json([{ player_user_id: CHILD }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/guardian_consent_applies') return json(false)
    if (path === '/rest/v1/rpc/family_feature_on') return json(req.postDataJSON()?.p_feature === 'family_look')
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Trak Test Academy', logo_url: null }])
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** Each section button's top and right edge, and the right edge of the menu that holds them. */
async function sectionMenu(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Settings sections' })
  await expect(nav.getByRole('button', { name: 'Account' })).toBeAttached()
  return nav.evaluate(el => ({
    right: el.getBoundingClientRect().right,
    items: [...el.querySelectorAll('button')].map(b => ({ label: b.textContent?.trim(), top: Math.round(b.getBoundingClientRect().top), right: b.getBoundingClientRect().right })),
  }))
}

for (const [width, height] of [[1440, 900], [2560, 1440]] as const) {
  test(`laptop ${width}: Settings has its menu beside the sections, and the side menu ends a long name in "…"`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/settings')

    // Every section is in the menu's view, one under another (before: a row wider than the card).
    // The frame widens the page after its first paint, so wait for the column rather than read once.
    await expect.poll(async () => {
      const { items } = await sectionMenu(page)
      return new Set(items.map(item => item.top)).size === items.length
    }, { message: 'the section menu never became a column' }).toBe(true)
    const menu = await sectionMenu(page)
    expect(menu.items.length).toBeGreaterThan(5)
    for (const item of menu.items) expect(item.right, `${item.label} is cut or hidden`).toBeLessThanOrEqual(menu.right + 0.5)

    // The side menu's foot: the name is too long for it, so it ends in "…" and says itself in full on hover.
    const name = page.locator('[id$="-sidebar"] strong', { hasText: NAME })
    await expect(name).toHaveCSS('text-overflow', 'ellipsis')
    expect(await name.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true)
    await expect(name).toHaveAttribute('title', NAME)

    await page.screenshot({ path: info.outputPath(`settings-${width}.png`) })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('phone: Settings keeps its row of section tabs', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected)
  await page.goto('/settings')
  const menu = await sectionMenu(page)
  expect(new Set(menu.items.map(item => item.top)).size).toBe(1)
  expect(unexpected).toEqual([])
})
