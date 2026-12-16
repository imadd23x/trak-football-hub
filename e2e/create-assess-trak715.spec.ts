import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { lightPine } from './chip-contrast'

// TRAK-715 (TRAK-711 step 4, Imad 3 Dec): on a laptop (1280 × 800), Create › Assess player opens the 3 steps in
// Create's pop-up, centred, over the page the coach is on; the address doesn't change. A long step scrolls inside
// the pop-up and the buttons stay in view. Publish saves and closes. Escape publishes nothing. The page itself, and
// a phone, are unchanged. Production build, synthetic intercepted backend. Test people are named after footballers.
const COACH = '97150000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, posted: Record<string, unknown>[], unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e715.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e715-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-715', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([
      { id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', position: 'ST', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', position: 'CB', linked_player_id: 'u-2' },
    ])
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/coach_assessments' && req.method() === 'POST') {
      posted.push({ table: 'coach_assessments', ...(req.postDataJSON() as Record<string, unknown>) })
      const row = { id: 'as-715' }
      return json(/vnd\.pgrst\.object/.test(req.headers().accept ?? '') ? row : [row], 201)
    }
    if ((path === '/rest/v1/coach_shared_feedback' || path === '/rest/v1/coach_assessment_notes') && req.method() === 'POST') {
      posted.push({ table: path.split('/').pop(), ...(req.postDataJSON() as Record<string, unknown>) })
      return route.fulfill({ status: 201, body: '' })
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
const inView = (page: Page, locator: import('@playwright/test').Locator) => locator.evaluate(el => {
  const box = el.getBoundingClientRect()
  return !!document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button') && box.bottom <= innerHeight
})

async function openFromCreate(page: Page) {
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'Assess player' }).click()
  return page.getByRole('dialog', { name: 'Assess player' })
}

test('on a laptop, Assess player opens its 3 steps in the pop-up over the page; Publish saves and closes', async ({ page, context }, info) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 800 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  const dialog = await openFromCreate(page)
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('data-card', '')
  await expect(page).toHaveURL(/\/coach\/schedule$/)
  const steps = dialog.getByRole('navigation', { name: 'Assessment steps' })
  await expect(steps).toBeVisible()
  await page.waitForTimeout(500) // the card's grow-in
  const box = (await dialog.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(4)
  // No page furniture inside: no trail, no menus.
  await expect(dialog.getByRole('navigation', { name: 'Coach' })).toHaveCount(0)
  await info.attach('assess-start', { body: await page.screenshot(), contentType: 'image/png' })

  // Step 1: the player, then the bands. The step is long: it scrolls inside, and Next stays in view.
  await dialog.getByRole('combobox', { name: 'Player' }).click()
  await page.getByRole('option', { name: 'Angelos Charisteas' }).click()
  await expect(dialog.getByRole('slider', { name: 'Work Rate' })).toBeVisible()
  const next = dialog.getByRole('button', { name: 'Next' })
  expect(await inView(page, next)).toBe(true)
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/assess-step1.png` : info.outputPath('assess-step1.png') })
  await next.click()

  // Step 2: the message and the private note.
  await dialog.getByLabel(/^Message to Angelos/).fill('Great runs in behind today.')
  await dialog.getByLabel(/^Private note/).fill('Watch his left foot.')
  expect(await inView(page, dialog.getByRole('button', { name: 'Next' }))).toBe(true)
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/assess-step2.png` : info.outputPath('assess-step2.png') })
  await dialog.getByRole('button', { name: 'Next' }).click()

  // Review: Publish saves, says so, and closes; the coach is still on their page.
  await expect(dialog.getByText('Great runs in behind today.')).toBeVisible()
  await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/assess-review.png` : info.outputPath('assess-review.png') })
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByText('Saved. Angelos can read your message now.')).toBeVisible()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(/\/coach\/schedule$/)
  expect(posted.map(row => row.table)).toEqual(['coach_assessments', 'coach_assessment_notes', 'coach_shared_feedback'])
  expect(posted[0]).toMatchObject({ squad_player_id: 'sp-1' })
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeFocused()

  // Escape publishes nothing.
  const again = await openFromCreate(page)
  await again.getByRole('combobox', { name: 'Player' }).click()
  await page.getByRole('option', { name: 'Traianos Dellas' }).click()
  await page.keyboard.press('Escape')
  await expect(again).toBeHidden()
  expect(posted).toHaveLength(3)
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeFocused()

  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('on a laptop, the Assessment page itself is unchanged', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 800 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/assess')
  await expect(page.getByRole('navigation', { name: 'Assessment steps' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Player' })).toBeVisible()
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('on a phone, Assess player still goes to the Assessment page', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  await page.getByRole('button', { name: 'Quick add' }).click()
  await page.getByRole('menu', { name: 'Quick add' }).getByRole('menuitem', { name: 'Assess player' }).click()
  await expect(page).toHaveURL(/\/coach\/assess$/)
  await expect(page.getByRole('navigation', { name: 'Assessment steps' })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

// TRAK-852 (Imad, 16 Dec; faults F1 and F2): the overall band is a plain row on a card, not a yellow box, and the
// private note has a heading with the lock and a white box, not red capitals over a tan box. Today and in light Pine.
for (const look of ['today', 'light Pine'] as const) {
  test(`Assess, ${look}: the overall band is a plain row, and the private note a heading with a lock over a white box`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 1280, height: 800 })
    await backend(context, posted, unexpected)
    await page.goto('/coach/assess')
    if (look === 'light Pine') await lightPine(page)
    await page.getByRole('combobox', { name: 'Player' }).click()
    await page.getByRole('option', { name: 'Angelos Charisteas' }).click()
    const card = 'rgb(255, 255, 255)', ink = await page.evaluate(() => `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--t-ink').trim().split(/\s+/).join(', ')})`)

    const overall = page.getByRole('group', { name: 'Overall band' })
    await expect.soft(overall).toHaveCSS('background-color', card)
    await expect.soft(overall).toHaveCSS('box-shadow', 'none')
    await expect.soft(overall.getByText('Overall band', { exact: true })).toHaveCSS('text-transform', 'none')
    await expect.soft(overall).toContainText(/Steady · 5\.0/)
    await page.screenshot({ path: info.outputPath(`assess-overall-${look}.png`) })

    await page.getByRole('button', { name: 'Next' }).click()
    const label = page.locator('label[for="assess-note"]'), note = page.getByLabel(/^Private note/)
    await expect.soft(label).toHaveCSS('text-transform', 'none')
    await expect.soft(label).toHaveCSS('color', ink)
    await expect.soft(note).toHaveCSS('background-color', card)
    const lock = page.getByRole('button', { name: 'Who sees the private note' })
    await expect.soft(lock).toHaveAccessibleDescription('Only you can see this')
    await expect.soft(page.locator('label[for="assess-message"]')).toHaveCSS('text-transform', 'none')
    await expect.soft(page.getByLabel(/^Message to Angelos/)).toHaveCSS('background-color', card)
    await page.screenshot({ path: info.outputPath(`assess-note-${look}.png`) })
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
