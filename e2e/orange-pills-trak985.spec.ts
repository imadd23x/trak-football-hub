import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-985: on a signed-out, a parent's and an academy's page the next step is an orange pill with pine words, and it
// is the page's only orange button. A phone (390 × 844) and a laptop (1440 × 900). Production build, synthetic
// intercepted backend. Footballers' names.
const ME = '98500000-0000-4000-8000-000000000001'
const ORANGE = 'rgb(255, 107, 53)' // --t-you
const PINE_ON_ORANGE = 'rgb(15, 46, 36)' // --t-on-you

async function backend(context: BrowserContext, role: 'parent' | 'club' | null, unexpected: string[]) {
  const user = { id: ME, email: 'person@e985.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: ME, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  if (role) await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e985-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') {
      const row = { id: ME, user_id: ME, role, full_name: 'Carlo Ancelotti' }
      return json(req.headers().accept?.includes('vnd.pgrst.object') ? row : [row])
    }
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/family_feature_on') return json(req.postDataJSON()?.p_feature === 'family_look')
    if (path === '/rest/v1/rpc/get_children_awaiting_consent') return json([
      { player_user_id: '98500000-0000-4000-8000-000000000002', full_name: 'Alessandro Nesta', age_years: 12 },
      { player_user_id: '98500000-0000-4000-8000-000000000003', full_name: 'Paolo Maldini', age_years: 13 }])
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const orangeButtons = (page: Page) => page.locator('button:visible, a:visible').evaluateAll((all, orange) => all
  .filter(el => getComputedStyle(el).backgroundColor === orange).map(el => el.textContent?.trim()), ORANGE)

const PAGES = [
  { who: 'signed-out', role: null, path: '/', button: 'Sign in' },
  { who: 'parent', role: 'parent', path: '/parent/consent', button: 'Approve' },
  { who: 'academy', role: 'club', path: '/settings/details', button: 'Save' },
] as const

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  for (const { who, role, path, button } of PAGES) {
    test(`${who} on a ${label}: one orange pill, the next step`, async ({ page, context }, info) => {
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.setViewportSize({ width, height })
      await backend(context, role, unexpected)
      await page.goto(path)
      // An academy's screens to change the squad or coaches are "Coming soon"; its own details can be saved.
      if (who === 'academy') await page.getByRole('textbox', { name: 'Full name' }).fill('Pep Guardiola')
      const next = page.getByRole('button', { name: button }).first()
      await expect(next).toBeVisible()
      await page.waitForTimeout(500)
      await page.screenshot({ path: info.outputPath(`985-${who}-${label}.png`) })
      await expect(next).toHaveCSS('background-color', ORANGE)
      await expect(next).toHaveCSS('color', PINE_ON_ORANGE)
      const { radius, height: tall } = await next.evaluate(el => ({ radius: parseFloat(getComputedStyle(el).borderTopLeftRadius), height: el.getBoundingClientRect().height }))
      expect(radius).toBeGreaterThanOrEqual(tall / 2)
      expect(await orangeButtons(page)).toHaveLength(1)
      expect(unexpected).toEqual([])
      expect(errors).toEqual([])
    })
  }
}
