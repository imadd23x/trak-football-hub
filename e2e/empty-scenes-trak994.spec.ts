import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-994 (Imad, 23 Dec): with nothing coming up, Matches and Training show the same card, Arc's Empty states block: a
// line drawing (a pitch, a cone), the title, the orange next-step button. Going from one to the other inside the app
// morphs the drawing; with reduced motion it is drawn at once. Home's date line has no time. Phone and laptop.
// Production build, synthetic intercepted backend with no events.
const COACH = '97120000-0000-4000-8000-000000000994'
const ORANGE = 'rgb(255, 107, 53)'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e994.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e994-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-994', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    // Nothing coming up, nothing played: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** The drawing's morphing body (Arc's third shape). */
const body = (page: Page) => page.locator('svg[aria-hidden="true"][viewBox="0 0 320 216"] path').nth(2)

async function emptyCard(page: Page, title: string, action: string) {
  await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 15_000 })
  const drawing = page.locator('svg[viewBox="0 0 320 216"]')
  await expect(drawing).toHaveAttribute('aria-hidden', 'true')
  await expect(drawing.locator('path')).toHaveCount(10)
  const button = page.getByRole('button', { name: action, exact: true })
  await expect(button).toBeVisible()
  await expect(button).toHaveCSS('background-color', ORANGE)
  // The drawing sits above the title, centred on it.
  const [art, heading] = [(await drawing.boundingBox())!, (await page.getByRole('heading', { name: title }).boundingBox())!]
  expect(art.y + art.height).toBeLessThan(heading.y)
  expect(Math.abs(art.x + art.width / 2 - (heading.x + heading.width / 2))).toBeLessThan(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
}

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`${width} px: Matches and Training show the same empty card, and one drawing morphs into the other`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)

    await page.goto('/coach/matches')
    await emptyCard(page, 'No match coming up', 'Add a match')
    await page.waitForTimeout(1200)
    const pitch = await body(page).getAttribute('d')
    await info.attach(`matches-${width}`, { body: await page.screenshot(), contentType: 'image/png' })

    // Inside the app (no reload), so the drawing starts from the pitch and springs into the cone.
    await page.getByText('Training', { exact: true }).locator('visible=true').first().click()
    await expect(page.getByRole('heading', { name: 'No training coming up' })).toBeVisible()
    const early = await body(page).getAttribute('d')
    await page.waitForTimeout(1500)
    const cone = await body(page).getAttribute('d')
    expect(early).not.toBe(cone)
    expect(cone).not.toBe(pitch)
    await page.waitForTimeout(300)
    expect(await body(page).getAttribute('d')).toBe(cone) // settled
    await emptyCard(page, 'No training coming up', 'Add a training')
    await info.attach(`training-${width}`, { body: await page.screenshot(), contentType: 'image/png' })

    // Home: the day, no time.
    await page.goto('/coach/home')
    const line = page.locator('section[aria-labelledby="home-greeting"] p').first()
    await expect(line).toHaveText(/^[A-Z][a-z]+day \d{1,2} [A-Z][a-z]+$/, { timeout: 15_000 })

    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

test('reduced motion: the drawing is there at once, nothing moves', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await backend(context, [])
  await page.goto('/coach/training')
  await expect(page.getByRole('heading', { name: 'No training coming up' })).toBeVisible({ timeout: 15_000 })
  const first = await body(page).getAttribute('d')
  await page.waitForTimeout(600)
  expect(await body(page).getAttribute('d')).toBe(first)
})
