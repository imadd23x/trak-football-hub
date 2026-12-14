import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-820 (IDP 10/27, index TRAK-810): in a real browser on a phone (390 × 844) and a laptop (1280 × 800), with the
// player look and the idp switch on: the coach's new report waits for the self-reflection. Home and Reports show it
// locked; opened, the lock and Start; Start opens the self-reflection for the report's day, and Send opens the report.
// Nothing scrolls sideways. Production build, synthetic intercepted backend. Test people are footballers.
const PLAYER = '97820000-0000-4000-8000-000000000001'
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const REPORT_DAY = iso(-3), LAST_DAY = iso(-45)
const report = (id: string, day: string, last: string | null) => ({
  evaluation_id: id, sent_at: `${day}T18:00:00Z`, note: 'Keep scanning before you receive.',
  report: { squad_player_id: 'sq-820', player_name: 'Pedri González', squad: 'U16', season_starts_on: iso(-60),
    period_from: last ? iso(-44) : iso(-60), report_day: day, last_report_day: last, before_season: null, matches: [], objectives: [],
    trainings: { attended: 6, total: 8 }, assessments: [] },
})
const PLAN = {
  squad: 'U16', squad_player_id: 'sq-820', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: iso(-60), ends_on: iso(200), shared_at: `${iso(-58)}T09:00:00Z`, eval_every: '6w', eval_day: null,
  last_evaluation_on: REPORT_DAY, time_zone: 'UTC', season_objectives: [], objectives: [],
}

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@gate820.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-gate820-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent: { report_day: string; sent_at: string }[] = []
  const calls: unknown[] = []
  let locked = ['ev-new']
  const rows: Record<string, unknown> = {
    '/rest/v1/squad_players': [{ id: 'sq-820', coach_user_id: 'coach-820', age_group: 'U16', status: 'active', shirt_number: 8, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/report_for_player': [report('ev-new', REPORT_DAY, LAST_DAY), report('ev-old', LAST_DAY, null)],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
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
    if (path === '/rest/v1/profiles') return json(url.search.includes('coach-820') ? [{ user_id: 'coach-820', full_name: 'Xabi Alonso' }]
      : [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Pedri González' }])
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'player_look', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/my_locked_reports') return json(locked)
    if (path === '/rest/v1/player_reflections') return json(sent)
    if (path === '/rest/v1/rpc/send_reflection') {
      const body = req.postDataJSON()
      calls.push(body)
      sent.push({ report_day: body.p_report_day, sent_at: new Date().toISOString() })
      locked = []
      return json('r-820')
    }
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return calls
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, name] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${name}: the new report waits for the self-reflection, then opens`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const calls = await backend(context, unexpected)
    await page.goto('/player/development/reports')
    const waiting = page.getByRole('link', { name: /Coach Xabi Alonso's report is here/ })
    await expect(waiting).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('list', { name: 'Reports' }).getByRole('link')).toHaveCount(1)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak820-reports-${name}.png` })

    await page.goto('/player/home')
    await expect(waiting).toBeVisible({ timeout: 15_000 })
    await expect(waiting).toContainText('Self-reflection first')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak820-home-${name}.png` })
    await waiting.click()

    await expect(page.getByRole('heading', { name: 'Self-reflection first' })).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak820-gate-${name}.png` })
    await page.getByRole('button', { name: 'Start' }).click()

    const next = () => page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'What went best?' })).toBeVisible()
    await page.getByRole('button', { name: 'Long passing' }).click()
    await next()
    await page.getByRole('button', { name: 'Going up for headers' }).click()
    await next()
    await page.getByRole('radio', { name: /Wins their headers/ }).click()
    await next()
    await page.getByRole('button', { name: 'Send to Coach Xabi Alonso' }).click()

    await expect(page).toHaveURL(/\/player\/development\/reports\/ev-new$/)
    await expect(page.getByRole('heading', { name: 'Your progress' })).toBeVisible()
    expect(calls).toEqual([{ p_squad_player_id: 'sq-820', p_report_day: REPORT_DAY, p_answers: {
      objectives: [], best: ['Long passing'], hard: ['Going up for headers'], next: { title: 'Wins their headers', band: 'physical' },
    } }])
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak820-opened-${name}.png` })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
