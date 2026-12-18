import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-714 (TRAK-711 step 3, Imad 3 Dec): on a laptop (1280 × 800), Create › Post announcement opens the New
// announcement form in Create's pop-up (TRAK-712), over the page the coach is on, and the address doesn't change. The
// Answer by reel (TRAK-880) opens fully on screen. Post posts, says "Posted to …" and closes; Announcements then lists it.
// Escape posts nothing. A phone (390 × 844) still goes to the Announcements page. Production build, synthetic
// intercepted backend. Test people are named after footballers.
const COACH = '97140000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, posted: Record<string, unknown>[], unexpected: string[]) {
  const list: Record<string, unknown>[] = []
  const user = { id: COACH, email: 'coach@e714.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e714-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-714', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([{ id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' }])
    if (path === '/rest/v1/rpc/coach_announcements') return json(list)
    if (path === '/rest/v1/rpc/publish_announcement') {
      const args = req.postDataJSON() as Record<string, unknown>
      posted.push(args)
      list.unshift({ id: `a-${list.length + 1}`, squad: args.p_squad, body: args.p_body, link: null, got_it_by: args.p_got_it_by ?? null, published_at: new Date().toISOString(), withdrawn_at: null })
      return json(`a-${list.length}`)
    }
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function openFromCreate(page: Page) {
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'Post announcement' }).click()
  return page.getByRole('dialog', { name: 'New announcement' })
}

test('on a laptop, Post announcement opens in the pop-up over the page; Post posts and closes; Escape posts nothing', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 800 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  const dialog = await openFromCreate(page)
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('data-card', '')
  await expect(page).toHaveURL(/\/coach\/schedule$/)
  await page.waitForTimeout(500) // the card's grow-in
  const box = (await dialog.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(4)
  for (const name of ['Message', 'Link (optional)']) await expect(dialog.getByRole('textbox', { name })).toBeVisible()

  // Ask for confirmation: the Answer by reel opens whole, on screen, unclipped.
  await dialog.getByText('Ask for confirmation').click()
  await dialog.getByRole('button', { name: /^Answer by/ }).click()
  const calendar = page.getByRole('dialog', { name: 'Answer by', exact: true })
  await expect(calendar).toBeVisible()
  await page.waitForTimeout(500)
  await expect(calendar).toBeInViewport({ ratio: 1 })
  const cal = (await calendar.boundingBox())!
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role="dialog"][aria-label="Answer by"]'), [cal.x + cal.width / 2, cal.y + 12])).toBe(true)
  await page.keyboard.press('Escape')
  await expect(calendar).toBeHidden()
  await expect(dialog).toBeVisible()
  await dialog.getByText('Ask for confirmation').click()

  // Post: posted, the same confirmation, closed, focus on Create, still on the same page.
  await dialog.getByRole('textbox', { name: 'Message' }).fill('No training on Friday.')
  await dialog.getByRole('button', { name: 'Post', exact: true }).click()
  await expect(page.getByText('Posted to U16')).toBeVisible()
  await expect(dialog).toBeHidden()
  expect(posted).toHaveLength(1)
  expect(posted[0]).toMatchObject({ p_squad: 'U16', p_body: 'No training on Friday.' })
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeFocused()
  await expect(page).toHaveURL(/\/coach\/schedule$/)

  // Escape posts nothing.
  const again = await openFromCreate(page)
  await again.getByRole('textbox', { name: 'Message' }).fill('Not this one')
  await page.keyboard.press('Escape')
  await expect(again).toBeHidden()
  expect(posted).toHaveLength(1)

  // Announcements lists what was posted.
  await page.getByRole('button', { name: 'Announcements', exact: true }).click()
  await expect(page.getByText('No training on Friday.')).toBeVisible()
  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('on a phone, Post announcement still goes to the Announcements page', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  await page.getByRole('button', { name: 'Quick add' }).click()
  await page.getByRole('menu', { name: 'Quick add' }).getByRole('menuitem', { name: 'Post announcement' }).click()
  await expect(page).toHaveURL(/\/coach\/announcements$/)
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'New announcement' })).toHaveCount(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
