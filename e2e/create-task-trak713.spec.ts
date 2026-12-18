import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-713 (TRAK-711 step 2, Imad 3 Dec): on a laptop (1280 × 800), Create › Send a task opens its form in Create's
// pop-up (TRAK-712), the page dimmed, not in a card hanging from the button. The To list and the Due reel (TRAK-880) open
// whole, on screen; Escape on either closes only it. Send sends, says "Sent to …" and closes. Escape sends nothing. A
// phone (390 × 844) is unchanged. Production build, synthetic intercepted backend. Test people are named after footballers.
const COACH = '97130000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, posted: Record<string, unknown>[], unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e713.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e713-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-713', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([{ id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' }])
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/rpc/create_task') { posted.push(req.postDataJSON() as Record<string, unknown>); return json('task-1') }
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const onTop = (page: Page, box: { x: number; y: number; width: number; height: number }, selector: string) =>
  page.evaluate(([x, y, s]) => !!document.elementFromPoint(x as number, y as number)?.closest(s as string), [box.x + box.width / 2, box.y + box.height - 6, selector])

async function openFromCreate(page: Page) {
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'Send a task' }).click()
  return page.getByRole('dialog', { name: 'Send a task' })
}

test('on a laptop, Send a task opens in the pop-up; its list and calendar open whole; Send sends; Escape sends nothing', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1280, height: 800 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  const dialog = await openFromCreate(page)
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('data-card', '')
  await page.waitForTimeout(500) // the card's grow-in
  const box = (await dialog.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(4)

  // To: the list opens whole; Escape closes the list only; a player can be picked.
  await dialog.getByRole('combobox', { name: 'To' }).click()
  const list = page.getByRole('listbox')
  await expect(list).toBeVisible()
  await expect(list).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
  await expect(dialog).toBeVisible()

  // Due, with the preview showing (the form at its tallest): the reel opens whole and unclipped.
  await dialog.getByRole('textbox', { name: 'What to do' }).fill('Bring your shin pads')
  await expect(dialog.getByTestId('task-preview')).toBeVisible()
  await dialog.getByRole('button', { name: /^Due/ }).click()
  const calendar = page.getByRole('dialog', { name: 'Due', exact: true })
  await expect(calendar).toBeVisible()
  await page.waitForTimeout(500)
  await expect(calendar).toBeInViewport({ ratio: 1 })
  expect(await onTop(page, (await calendar.boundingBox())!, '[role="dialog"][aria-label="Due"]')).toBe(true)
  await page.keyboard.press('Escape')
  await expect(calendar).toBeHidden()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: /^Due/ }).click()
  // The reel opens on tomorrow; Done takes it.
  const tomorrow = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA') })
  await calendar.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(calendar).toBeHidden()

  // Send: sent, the same confirmation, closed, focus on Create.
  await dialog.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByText('Sent to U16')).toBeVisible()
  await expect(dialog).toBeHidden()
  expect(posted).toHaveLength(1)
  expect(posted[0]).toMatchObject({ p_squad: 'U16', p_squad_player_id: null, p_title: 'Bring your shin pads', p_due_on: tomorrow })
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeFocused()

  // Escape sends nothing.
  const again = await openFromCreate(page)
  await again.getByRole('textbox', { name: 'What to do' }).fill('Not this one')
  await page.keyboard.press('Escape')
  await expect(again).toBeHidden()
  expect(posted).toHaveLength(1)
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeFocused()

  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

// TRAK-793 (Kostas, 10 Dec): a phone's Send a task opens Tasks, at its New task form, as Post announcement opens
// Announcements; it no longer grows out of the "+".
test('on a phone, Send a task opens Tasks at its New task form', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, posted, unexpected)
  await page.goto('/coach/schedule')
  await page.getByRole('button', { name: 'Quick add' }).click()
  await page.getByRole('menu', { name: 'Quick add' }).getByRole('menuitem', { name: 'Send a task' }).click()
  await expect(page).toHaveURL(/\/coach\/tasks$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'New task' }).getByRole('textbox', { name: 'What to do' })).toBeInViewport()
  await expect(page.locator('[data-face="task"]')).toHaveCount(0)
  await expect(page.locator('[data-card]')).toHaveCount(0)
  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
