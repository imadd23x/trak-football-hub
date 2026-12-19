import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-862 (Coach look extras 1/4, Pen): on a coach's screens Create and a page's main button are orange with pine words
// on them, every button is a pill, and the tab in use has a heavier icon and a bold label as well as its colour. A
// phone (390 × 844) and a laptop (1440 × 900), in English and Greek. Production build, synthetic intercepted backend.
const COACH = '98620000-0000-4000-8000-000000000001'
const ORANGE = 'rgb(255, 107, 53)' // --t-you
const PINE_ON_ORANGE = 'rgb(15, 46, 36)' // --t-on-you, 5.2:1 on the orange

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e862.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => { if (!sessionStorage.getItem('e862')) { sessionStorage.setItem('e862', '1'); localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)) } },
    { access_token: token, refresh_token: 'synthetic-e862-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Carlo Ancelotti' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-862', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** A pill: rounded ends at least half its height, on it or on the box that clips it (Create's shape). */
const pill = async (target: Locator) => {
  const { radius, height } = await target.evaluate(start => {
    let el: Element | null = start
    while (el && el !== document.body && parseFloat(getComputedStyle(el).borderTopLeftRadius) === 0) el = el.parentElement
    const at = el ?? start
    return { radius: parseFloat(getComputedStyle(at).borderTopLeftRadius), height: at.getBoundingClientRect().height }
  })
  expect(radius).toBeGreaterThanOrEqual(height / 2)
}
/** Every word on it shows: nothing cut off. */
const whole = (target: Locator) => target.evaluate(el => el.scrollWidth <= el.clientWidth + 1)
const icon = (target: Locator) => target.locator('svg').first().evaluate(el => ({ stroke: getComputedStyle(el).strokeWidth, fill: getComputedStyle(el).fill }))

async function openNewEvent(page: Page, phone: boolean, words: { quickAdd: string; create: string; newEvent: string }) {
  if (phone) {
    await page.getByRole('button', { name: words.quickAdd }).click()
    await page.getByRole('menu', { name: words.quickAdd }).getByRole('menuitem', { name: words.newEvent }).click()
  } else {
    await page.getByRole('button', { name: words.create, exact: true }).click()
    await page.getByRole('menu', { name: words.create }).getByRole('menuitem', { name: words.newEvent }).click()
  }
  const dialog = page.getByRole('dialog', { name: words.newEvent })
  await expect(dialog).toBeVisible()
  return dialog
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: Create and the main button are orange pills; the tab in use is heavier and bold`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/coach/home')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    // Create: orange with pine words, at the top of a laptop and in a phone's bar.
    const create = label === 'phone' ? page.getByRole('button', { name: 'Quick add' }) : page.getByRole('button', { name: 'Create', exact: true })
    await expect(create).toHaveCSS('background-color', ORANGE)
    await expect(create).toHaveCSS('color', PINE_ON_ORANGE)
    await pill(create)

    // The tab in use: its colour, and a heavier, filled icon; on a phone a bold label too (the side menu's already is).
    const tab = label === 'phone' ? page.getByRole('tab', { name: 'Home' }) : page.getByRole('button', { name: 'Home', exact: true })
    await expect(tab).toHaveAttribute(label === 'phone' ? 'aria-selected' : 'aria-current', label === 'phone' ? 'true' : 'page')
    expect(await icon(tab)).toEqual({ stroke: '2.25px', fill: expect.stringMatching(/^(color-mix|oklab|rgba?)\(/) })
    const other = label === 'phone' ? page.getByRole('tab', { name: 'Squad' }) : page.getByRole('button', { name: 'Squad', exact: true })
    expect((await icon(other)).stroke).not.toBe('2.25px')
    if (label === 'phone') {
      await expect(tab.getByText('Home', { exact: true })).toHaveCSS('font-weight', '600')
      await expect(other.getByText('Squad', { exact: true })).not.toHaveCSS('font-weight', '600')
    }
    // Icon buttons are round: the bell, and a phone's Events.
    await pill(page.getByRole('button', { name: 'Alerts' }))
    if (label === 'phone') await pill(page.getByRole('link', { name: 'Events', exact: true }))
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`862-home-${label}.png`) })

    // New event: its Save draft is the orange pill; More details a quiet one.
    const dialog = await openNewEvent(page, label === 'phone', { quickAdd: 'Quick add', create: 'Create', newEvent: 'New event' })
    const save = dialog.getByRole('button', { name: 'Save draft' })
    await expect(save).toHaveCSS('background-color', ORANGE)
    await expect(save).toHaveCSS('color', PINE_ON_ORANGE)
    await pill(save)
    const more = dialog.getByRole('button', { name: 'More details' })
    await expect(more).not.toHaveCSS('background-color', ORANGE)
    await pill(more)
    await page.waitForTimeout(500)
    await page.screenshot({ path: info.outputPath(`862-new-event-${label}.png`) })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('Greek, on a phone and a laptop: the words on the orange show whole', async ({ page, context }, info) => {
  const unexpected: string[] = []
  await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
  await backend(context, unexpected)
  for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/coach/home')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (label === 'laptop') {
      const create = page.getByRole('button', { name: 'Δημιουργία', exact: true })
      await expect(create).toHaveCSS('background-color', ORANGE)
      expect(await whole(create)).toBe(true)
    }
    const dialog = await openNewEvent(page, label === 'phone', { quickAdd: 'Γρήγορη προσθήκη', create: 'Δημιουργία', newEvent: 'Νέα δραστηριότητα' })
    const save = dialog.getByRole('button', { name: 'Αποθήκευση πρόχειρου' })
    await expect(save).toHaveCSS('background-color', ORANGE)
    expect(await whole(save)).toBe(true)
    await page.waitForTimeout(500)
    await page.screenshot({ path: info.outputPath(`862-new-event-el-${label}.png`) })
    await page.keyboard.press('Escape')
  }
  expect(unexpected).toEqual([])
})
