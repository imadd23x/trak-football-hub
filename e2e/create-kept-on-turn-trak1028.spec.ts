import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-1028: a coach's tablet turned (1180 × 820 to 820 × 1180) swaps the top bar's "+ Create" for the tab bar's "+". A
// form opened from either stays open with what was typed, both ways: one in the pop-up stays there, and one grown out of
// the "+" moves into the pop-up when the screen gets a laptop's width. The next form opens as the screen asks.
// Production build, synthetic intercepted backend. Test people are named after footballers.
const COACH = '97102800-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e1028.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e1028-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Alex Ferguson' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-1028', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements', 'awards'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([
      { id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', position: 'ST', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', position: 'CB', linked_player_id: 'u-2' },
    ])
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    // Every other read is empty; nothing here is saved.
    if (path.startsWith('/rest/v1/') && (req.method() === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill({ status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const SIDEWAYS = { width: 1180, height: 820 }, UPRIGHT = { width: 820, height: 1180 }
const pick = async (page: Page, form: Locator, player: string) => {
  await form.getByRole('combobox', { name: 'Player' }).click()
  await page.getByRole('option', { name: player }).click()
}
type Form = { row: string; title: string; fill: (page: Page, form: Locator) => Promise<void>; kept: (form: Locator) => Promise<void> }
const EVENT: Form = { row: 'New event', title: 'New event',
  fill: async (_, form) => { await form.getByRole('button', { name: 'Match', exact: true }).click(); await form.getByLabel('Opponent').fill('Palm City'); await form.getByRole('button', { name: 'Away' }).click() },
  kept: async form => { await expect(form.getByLabel('Opponent')).toHaveValue('Palm City'); await expect(form.getByRole('button', { name: 'Away' })).toHaveAttribute('aria-pressed', 'true') } }
const AWARD: Form = { row: 'Give an award', title: 'Give an award',
  fill: async (page, form) => { await pick(page, form, 'Traianos Dellas'); await form.getByLabel('Why it was given').fill('Two late headers') },
  kept: async form => { await expect(form.getByLabel('Why it was given')).toHaveValue('Two late headers'); await expect(form.getByRole('combobox', { name: 'Player' })).toContainText('Traianos Dellas') } }
const LAPTOP_ONLY: Form[] = [
  { row: 'Send a task', title: 'Send a task', fill: (_, form) => form.getByLabel('What to do').fill('Bring your shin pads'),
    kept: form => expect(form.getByLabel('What to do')).toHaveValue('Bring your shin pads') },
  { row: 'Post announcement', title: 'New announcement', fill: (_, form) => form.getByRole('textbox', { name: 'Message' }).fill('No training on Friday.'),
    kept: form => expect(form.getByRole('textbox', { name: 'Message' })).toHaveValue('No training on Friday.') },
  { row: 'Assess player', title: 'Assess player',
    fill: async (page, form) => { await pick(page, form, 'Angelos Charisteas'); await form.getByRole('button', { name: 'Next' }).click(); await form.getByLabel(/^Message to Angelos/).fill('Great runs in behind.') },
    kept: form => expect(form.getByLabel(/^Message to Angelos/)).toHaveValue('Great runs in behind.') },
]

async function open(page: Page, row: string) {
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: row }).click()
}
/** The frame did change: a laptop's width has the side menu, a narrower one the tab bar. */
const turned = async (page: Page, size: typeof SIDEWAYS) => {
  await page.setViewportSize(size)
  await expect(page.locator('[data-floating-bar]')).toHaveCount(size === SIDEWAYS ? 0 : 1)
  await page.waitForTimeout(400)
}

for (const [start, first, other, forms] of [['held sideways', SIDEWAYS, UPRIGHT, [EVENT, AWARD, ...LAPTOP_ONLY]], ['held upright', UPRIGHT, SIDEWAYS, [EVENT, AWARD]]] as const) {
  for (const { row, title, fill, kept } of forms) {
    test(`a coach's tablet ${start}, turned both ways: ${row} stays open with what was typed`, async ({ page, context }, info) => {
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.setViewportSize(first)
      await backend(context, unexpected)
      await page.goto('/coach/schedule')
      await open(page, row)
      const form = page.getByRole('dialog', { name: title })
      await fill(page, form)
      await kept(form)
      // Upright, it has grown out of the "+"; sideways, it is the pop-up.
      await expect(page.locator('[data-card]')).toHaveCount(first === SIDEWAYS ? 1 : 0)
      for (const size of [other, first]) {
        await turned(page, size)
        await expect(form).toHaveCount(1)
        await kept(form)
        // Once in the pop-up it stays there, as a card, all of it on the screen.
        await expect(form).toHaveAttribute('data-card', '')
        await expect(form).toBeInViewport({ ratio: 1 })
        await page.screenshot({ path: info.outputPath(`${title.replace(/ /g, '-')}-${start.replace(/ /g, '-')}-now-${size.width}.png`) })
      }
      // Closed, it is gone, and the next one opens as this screen asks.
      await form.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(form).toHaveCount(0)
      await open(page, 'New event')
      await expect(page.getByRole('dialog', { name: 'New event' })).toBeVisible()
      await expect(page.locator('[data-card]')).toHaveCount(first === SIDEWAYS ? 1 : 0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      expect(unexpected).toEqual([])
      expect(errors).toEqual([])
    })
  }
}

test('on a phone, a form left open by going to a page without the "+" is closed on the way back', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected)
  await page.goto('/coach/assess')
  await expect(page.locator('[data-floating-bar]')).toHaveCount(0)
  // As a link in the app does: the page changes, the app stays.
  const go = (path: string) => page.evaluate(to => { history.pushState({ idx: history.length, key: to }, '', to); dispatchEvent(new PopStateEvent('popstate', { state: history.state })) }, path)
  await go('/coach/schedule')
  await open(page, 'New event')
  await expect(page.locator('[data-face="event"]')).toBeVisible()
  await go('/coach/assess')
  await expect(page.locator('[data-floating-bar]')).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'New event' })).toHaveCount(0)
  await go('/coach/schedule')
  await expect(page.getByRole('button', { name: 'Create', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'New event' })).toHaveCount(0)
  expect(unexpected).toEqual([])
})
