import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-870, found in TRAK-869's live check (17 Dec). In Settings the Email row's value had no way to wrap, and an
// email has no spaces, so a long one ran past the section's edge (about 8 px at 1,440 for a real parent's email).
// A long email now goes onto a second line, after its "@"; one that fits stays on one line.
// Production build, synthetic intercepted backend. Footballers' names.
const PARENT = '98700000-0000-4000-8000-000000000001'
const CHILD = '98700000-0000-4000-8000-000000000002'
const LONG = 'giovanni.van.bronckhorst.family@parents.example-football-academy.test'
const SHORT = 'parent@e870.test'

async function backend(context: BrowserContext, email: string, unexpected: string[]) {
  const user = { id: PARENT, email, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PARENT, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e870-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
        ? [{ id: PARENT, user_id: PARENT, role: 'parent', full_name: 'Giovanni van Bronckhorst' }] : [{ user_id: CHILD, full_name: 'Paolo Maldini' }]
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

/** On a laptop the frame widens the page after its first paint: wait for Settings' side menu before measuring. */
async function settled(page: Page, width: number) {
  if (width < 1024) return
  await expect.poll(() => page.getByRole('navigation', { name: 'Settings sections' }).evaluate(nav => {
    const tops = [...nav.querySelectorAll('button')].map(button => Math.round(button.getBoundingClientRect().top))
    return tops.length > 5 && new Set(tops).size === tops.length
  }), { message: 'the Settings menu never moved beside the sections' }).toBe(true)
}

/** The Email row: its value's box, the label's box, the right edge of the rows' line, and where the domain starts. */
async function emailRow(page: Page, email: string) {
  await expect(page.getByText(email.split('@')[0], { exact: false }).first()).toBeVisible()
  return page.evaluate(() => {
    const label = [...document.querySelectorAll('span')].find(span => span.textContent === 'Email' && span.nextElementSibling)!
    const value = label.nextElementSibling as HTMLElement
    const rows = label.parentElement!.parentElement!
    const texts = [...value.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
    const top = (node: Node) => { const range = document.createRange(); range.selectNodeContents(node); return range.getClientRects()[0]?.top ?? 0 }
    return {
      text: value.textContent, valueRight: value.getBoundingClientRect().right, rowsRight: rows.getBoundingClientRect().right,
      overflowing: value.scrollWidth > value.clientWidth, height: value.getBoundingClientRect().height, labelHeight: label.getBoundingClientRect().height,
      domainOnNextLine: texts.length === 2 && top(texts[1]) > top(texts[0]),
    }
  })
}

for (const [label, width, height] of [['laptop 1440', 1440, 900], ['phone 390', 390, 844]] as const) {
  test(`${label}: a long email goes onto a second line after its "@" and stays inside the section`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, LONG, unexpected)
    await page.goto('/settings')
    await settled(page, width)

    const row = await emailRow(page, LONG)
    expect(row.text).toBe(LONG)
    expect(row.overflowing).toBe(false)
    expect(row.valueRight).toBeLessThanOrEqual(row.rowsRight + 0.5)
    expect(row.domainOnNextLine).toBe(true)
    await page.screenshot({ path: info.outputPath(`settings-long-email-${width}.png`) })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('laptop 1440: an email that fits stays on one line', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 1440, height: 900 })
  await backend(context, SHORT, unexpected)
  await page.goto('/settings')
  await settled(page, 1440)

  const row = await emailRow(page, SHORT)
  expect(row.text).toBe(SHORT)
  expect(row.height).toBeLessThanOrEqual(row.labelHeight + 1)
  expect(unexpected).toEqual([])
})
