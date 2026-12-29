import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-696 (Player frame 2/14, R6 on TRAK-690; Imad, 2 Dec): a detail opens over its list at a link of its own, in a
// real browser, on the test list /player/detail-check (40 rows) inside the player frame. A cold link draws the list with
// the pop-up open. Back, Escape, Close and a click outside each return to the list at its scroll, with focus back on the
// row that opened it. A laptop and a tablet held sideways get the centred pop-up; a tablet held upright and a phone the
// 92% sheet. Production build, synthetic intercepted backend (as e2e/player-frame.spec.ts).
const PLAYER = '97696000-0000-4000-8000-000000000001'
const LIST = '/player/detail-check'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@detail696.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-detail696-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Trak Test Academy', logo_url: null }])
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, width: number, height: number, path: string) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, unexpected)
  await page.goto(path)
  return { unexpected, errors }
}

// TRAK-1068: on an upright tablet the page scrolls in the frame's own box.
const scrollTop = (page: Page) => page.evaluate(() => (document.querySelector('[data-page-scroll]') ?? document.scrollingElement!).scrollTop)
const popUp = (page: Page, row: string) => page.getByRole('dialog', { name: `Row ${row}` })

/** Where the pop-up sits once it has settled: centred in the screen, or a sheet whose top is 8% down (92%). */
async function settledBox(page: Page, row: string) {
  const dialog = popUp(page, row)
  let last = ''
  await expect.poll(async () => { const box = JSON.stringify(await dialog.boundingBox()); const same = box === last; last = box; return same }, { intervals: [150] }).toBe(true)
  return (await dialog.boundingBox())!
}

const SIZES = [[1440, 900, 'laptop', true], [1024, 768, 'tablet held sideways', true], [834, 1112, 'tablet held upright', false], [390, 844, 'phone', false]] as const

for (const [width, height, label, centred] of SIZES) {
  test(`a cold link on a ${label}: the list with the pop-up open, its title focused`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height, `${LIST}/7`)
    const dialog = popUp(page, '7')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading', { name: 'Row 7' })).toBeFocused()
    await expect(page.getByRole('link', { name: 'Row 40', exact: true, includeHidden: true })).toBeAttached()
    const box = await settledBox(page, '7')
    if (centred) {
      await expect(dialog).toHaveAttribute('data-card', '')
      expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThanOrEqual(2)
    } else {
      expect(Math.abs(box.y - height * 0.08)).toBeLessThanOrEqual(2)
    }
    await page.keyboard.press('Escape')
    await expect(page).toHaveURL(new RegExp(`${LIST}$`))
    await expect(dialog).toHaveCount(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

  test(`opened from a row on a ${label}: Back, Escape, Close and a click outside return to the list at its scroll, focus on the row`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height, LIST)
    const row = page.getByRole('link', { name: 'Row 30', exact: true })
    await row.scrollIntoViewIfNeeded()
    const scrolled = await scrollTop(page)
    expect(scrolled).toBeGreaterThan(0)
    for (const close of ['Back', 'Escape', 'Close', 'a click outside'] as const) {
      await row.focus()
      await page.keyboard.press('Enter')
      const dialog = popUp(page, '30')
      await expect(page).toHaveURL(new RegExp(`${LIST}/30$`))
      await expect(dialog.getByRole('heading', { name: 'Row 30' })).toBeFocused()
      if (close === 'Back') await page.goBack()
      if (close === 'Escape') await page.keyboard.press('Escape')
      if (close === 'Close') await dialog.getByRole('button', { name: 'Close' }).click()
      if (close === 'a click outside') { await settledBox(page, '30'); await page.mouse.click(8, 8) }
      await expect(page, close).toHaveURL(new RegExp(`${LIST}$`))
      await expect(dialog, close).toHaveCount(0)
      await expect(row, close).toBeFocused()
      expect(await scrollTop(page), close).toBe(scrolled)
    }
    // Each close stepped Back: one more Back leaves the list, it never reopens a pop-up.
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
