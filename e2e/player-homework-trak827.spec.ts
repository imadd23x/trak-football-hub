import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-827 (IDP 17/27, index TRAK-810): in a real browser on a phone (390 × 844) and a laptop (1280 × 800), with the
// player look and the idp switch on: the homework given with the last report waits on Home with this week's count;
// Done counts it; the drill opens its page with the steps, and its last Done of the week says "Done for this week".
// Back on Home it has gone until next week. Nothing scrolls sideways. Production build, synthetic intercepted backend
// that remembers each Done. Test people are footballers. TRAK-841: the coach's own shows its name and the coach's words.
const PLAYER = '97827000-0000-4000-8000-000000000001'
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const PLAN = {
  squad: 'U16', squad_player_id: 'sq-827', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: iso(-60), ends_on: iso(80), shared_at: `${iso(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null,
  last_evaluation_on: iso(-4), time_zone: 'UTC', season_objectives: [], objectives: [],
}

async function backend(context: BrowserContext, unexpected: string[], own = false) {
  const user = { id: PLAYER, email: 'player@homework827.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-homework827-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const homework = { id: 'hw-827', area: 'physical', drill: 'hop-and-stick', per_week: 2, starts_on: iso(-4), ends_on: iso(24), homework_done: [] as { week: number }[],
    ...(own ? { drill: null, title: 'Juggling against the garage door', steps: 'Weaker foot only.\nCount your best run.' } : {}) }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Pedri González' }],
    '/rest/v1/squad_players': [{ id: 'sq-827', coach_user_id: 'coach-827', age_group: 'U16', status: 'active', shirt_number: 8, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/player_homework': [homework],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/mark_homework_done') {
      homework.homework_done.push({ week: 0 })
      return json(homework.homework_done.length)
    }
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return homework
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, name] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${name}: homework waits on Home, Done counts it, the drill page says Done for this week`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const homework = await backend(context, unexpected)
    await page.goto('/player/home')
    const row = page.locator('article').filter({ has: page.getByRole('link', { name: 'Hop and stick' }) })
    await expect(row).toContainText('Homework: 0 of 2 this week', { timeout: 15_000 })
    await expect(page.locator('#home-from-coach')).toContainText('From Coach Xabi Alonso')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await row.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `test-results/trak827-home-${name}.png` })
    await row.getByRole('button', { name: 'Done: Hop and stick' }).click()
    await expect(row).toContainText('Homework: 1 of 2 this week')

    await row.getByRole('link', { name: 'Hop and stick' }).click()
    await expect(page).toHaveURL(/\/player\/home\/homework\/hw-827$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Hop and stick' })).toBeVisible()
    await expect(page.getByText('Homework: Physical')).toBeVisible()
    await expect(page.getByText('Hold it still for 3 seconds')).toBeVisible()
    await expect(page.getByRole('region', { name: 'This week' })).toContainText('1 of 2')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak827-drill-${name}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Done: Hop and stick' }).click()
    await expect(page.getByText('Done for this week')).toBeVisible()
    await expect(page.getByRole('region', { name: 'This week' })).toContainText('2 of 2')
    await page.screenshot({ path: `test-results/trak827-done-${name}.png`, fullPage: true })
    expect(homework.homework_done).toHaveLength(2)

    // TRAK-982: the way back: the chevron on a phone, the top bar's trail on a laptop.
    await page.getByRole('link', { name: 'Home', exact: true }).click()
    await expect(page).toHaveURL(/\/player\/home$/)
    await expect(page.getByRole('heading', { name: 'Working on' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Hop and stick' })).toHaveCount(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`${name}: the coach's own homework shows its name and the coach's words`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const homework = await backend(context, unexpected, true)
    await page.goto('/player/home')
    const row = page.locator('article').filter({ has: page.getByRole('link', { name: 'Juggling against the garage door' }) })
    await expect(row).toContainText('Homework: 0 of 2 this week', { timeout: 15_000 })
    await row.getByRole('link', { name: 'Juggling against the garage door' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Juggling against the garage door' })).toBeVisible()
    await expect(page.getByText('Homework: Physical')).toBeVisible()
    await expect(page.getByText('Weaker foot only.')).toBeVisible()
    await expect(page.getByText('Count your best run.')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak841-own-${name}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Done: Juggling against the garage door' }).click()
    await expect(page.getByRole('region', { name: 'This week' })).toContainText('1 of 2')
    expect(homework.homework_done).toHaveLength(1)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
