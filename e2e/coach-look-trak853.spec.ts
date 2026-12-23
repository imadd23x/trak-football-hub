import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-853 (Light Pine 3/9): a coach's pages are in light Pine: the mist ground, pine words, and pop-ups portalled to
// <body> in the same colours. There is no switch. Since TRAK-858 it is the base colours: nothing is added to <html>,
// and signing out keeps the look. A phone
// (390 × 844) and a laptop (1440 × 900). Production build, synthetic intercepted backend. Footballers' names.
const COACH = '98530000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e853.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => { if (!sessionStorage.getItem('e853')) { sessionStorage.setItem('e853', '1'); localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)) } },
    { access_token: token, refresh_token: 'synthetic-e853-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Carlo Ancelotti' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-853', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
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
const PINE_INK = 'rgb(20, 61, 48)' // #143D30

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: a coach's page and its pop-up are in light Pine; signing out takes it off`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/coach/home')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect.poll(() => look(page)).toEqual(DAY)
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(238, 242, 236)')
    await page.screenshot({ path: info.outputPath(`coach-home-${label}.png`), fullPage: true })

    // New event: on a laptop a pop-up in <body>, outside the frame, that takes the look from <html>; on a phone the form
    // grows out of the "+" (TRAK-712).
    if (label === 'phone') {
      await page.getByRole('button', { name: 'Create' }).click()
      await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'New event' }).click()
    } else {
      await page.getByRole('button', { name: 'Create', exact: true }).click()
      await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'New event' }).click()
    }
    const dialog = page.getByRole('dialog', { name: 'New event' })
    await expect(dialog).toBeVisible()
    if (label === 'laptop') expect(await dialog.evaluate(el => el.closest('#root') === null)).toBe(true)
    await expect(dialog).toHaveCSS('color', PINE_INK)
    await page.waitForTimeout(500)
    await page.screenshot({ path: info.outputPath(`coach-new-event-${label}.png`) })
    await page.keyboard.press('Escape')

    await page.goto('/settings/account')
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).not.toHaveURL(/\/(coach|settings)/)
    await expect.poll(() => look(page)).toEqual(DAY)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
