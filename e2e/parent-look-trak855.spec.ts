import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-855 (Light Pine 5/9): a parent's pages are in light Pine: the mist ground, and pop-ups portalled to <body> in
// its white card. There is no switch. Since TRAK-858 it is the base colours: nothing is added to <html>, and signing
// out keeps the look. A
// phone (390 × 844) and a laptop (1440 × 900). Production build, synthetic intercepted backend. Footballers' names.
const PARENT = '98550000-0000-4000-8000-000000000001'
const ALEX = '98550000-0000-4000-8000-000000000002', ZARA = '98550000-0000-4000-8000-000000000003'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PARENT, email: 'parent@e855.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PARENT, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => { if (!sessionStorage.getItem('e855')) { sessionStorage.setItem('e855', '1'); localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)) } },
    { access_token: token, refresh_token: 'synthetic-e855-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/auth/v1/logout') return route.fulfill({ status: 204, body: '' })
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') {
      const filter = url.searchParams.get('user_id') ?? ''
      const rows = filter === `eq.${PARENT}` ? [{ id: PARENT, user_id: PARENT, role: 'parent', full_name: 'Carlo Ancelotti' }]
        : [{ user_id: ALEX, full_name: 'Alessandro Nesta' }, { user_id: ZARA, full_name: 'Paolo Maldini' }]
      return json(req.headers().accept?.includes('vnd.pgrst.object') ? rows[0] : rows)
    }
    if (path === '/rest/v1/player_parent_links') return json([{ player_user_id: ALEX }, { player_user_id: ZARA }])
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

const look = (page: Page) => page.evaluate(() => {
  const root = document.documentElement
  return { pine: root.classList.contains('trak-pine'), theme: root.dataset.theme ?? null, ground: getComputedStyle(root).getPropertyValue('--t-ground').trim() }
})
const DAY = { pine: false, theme: null, ground: '238 242 236' } // #EEF2EC, with nothing added (TRAK-858)

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: a parent's page and its pop-up are in light Pine; signing out takes it off`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/parent/home')
    await expect.poll(() => look(page)).toEqual(DAY)
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(238, 242, 236)')

    // The child's name at the top of Home: with two children, a menu portalled to <body>, outside the frame, that takes
    // the look from <html>: a white card (TRAK-852, F5). On a laptop the side menu's child switcher does the same job.
    if (label === 'phone') {
      await page.getByRole('group', { name: 'Following' }).getByRole('button').click()
      const menu = page.getByRole('menu')
      await expect(menu).toBeVisible()
      expect(await menu.evaluate(el => el.closest('#root') === null)).toBe(true)
      await expect(menu).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      await page.waitForTimeout(300)
      await page.screenshot({ path: info.outputPath(`parent-home-menu-${label}.png`) })
      await page.keyboard.press('Escape')
    } else {
      await expect(page.getByRole('navigation', { name: 'Trak' })).toBeVisible()
      await page.screenshot({ path: info.outputPath(`parent-home-${label}.png`), fullPage: true })
    }

    // Account, a row on the parent's Profile (TRAK-992), has the look; so does the page after signing out.
    await page.goto('/parent/profile/account')
    await expect.poll(() => look(page)).toEqual(DAY)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).not.toHaveURL(/\/(parent|settings)/)
    await expect.poll(() => look(page)).toEqual(DAY)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
