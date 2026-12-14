import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-819 (IDP 9/27, index TRAK-810): in a real browser on a phone (390 × 844) and a laptop (1280 × 800), with the
// player look and the idp switch on: Home asks for the self-reflection five days before a report day; Start opens it,
// one question a screen, and Send keeps it; Home then says it's sent. Nothing scrolls sideways on any screen. Production
// build, synthetic intercepted backend that remembers what's sent. Test people are footballers.
const PLAYER = '97819000-0000-4000-8000-000000000001'
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const REPORT_DAY = iso(5)
const objective = (id: string, title: string) => ({ id, slot: 1, title, status: 'open', current: null, supports: null, history: [] })
const PLAN = {
  squad: 'U16', squad_player_id: 'sq-819', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: iso(-60), ends_on: REPORT_DAY, shared_at: `${iso(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null,
  last_evaluation_on: iso(-23), time_zone: 'UTC', season_objectives: [],
  objectives: [objective('o1', 'Scans before receiving'), objective('o2', 'Holds the line together')],
}

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@reflect819.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-reflect819-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent: { report_day: string; sent_at: string }[] = []
  const calls: unknown[] = []
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Pedri González' }],
    '/rest/v1/squad_players': [{ id: 'sq-819', coach_user_id: 'coach-819', age_group: 'U16', status: 'active', shirt_number: 8 }],
    '/rest/v1/player_details': { shirt_number: null },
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'player_look', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/player_reflections') return json(sent)
    if (path === '/rest/v1/rpc/send_reflection') {
      const body = req.postDataJSON()
      calls.push(body)
      sent.push({ report_day: body.p_report_day, sent_at: new Date().toISOString() })
      return json('r-819')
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
  test(`${name}: Home asks for the self-reflection, every question one a screen, Send keeps it`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const calls = await backend(context, unexpected)
    await page.goto('/player/home')
    const ask = page.getByRole('region', { name: 'Your self-reflection' })
    await expect(ask).toBeVisible({ timeout: 15_000 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak819-home-${name}.png` })
    await ask.getByRole('button', { name: 'Start' }).click()

    const question = (title: string) => expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    const next = () => page.getByRole('button', { name: 'Next' }).click()
    await question('Scans before receiving')
    await page.getByRole('radio', { name: /On track/ }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak819-word-${name}.png` })
    await next()
    await question('Holds the line together')
    await page.getByRole('radio', { name: /Not yet/ }).click()
    await next()
    await question('What went best?')
    await page.getByRole('button', { name: 'Long passing' }).click()
    await page.getByRole('button', { name: 'Reading the game' }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(600) // the chips' check settles
    await page.screenshot({ path: `test-results/trak819-best-${name}.png` })
    await next()
    await question('What did you find hard, or stay away from?')
    await page.getByRole('button', { name: 'Going up for headers' }).click()
    await page.getByLabel('Why?').fill('Taller players')
    await next()
    await question('What do you want to work on next?')
    await page.getByRole('radio', { name: /Wins their headers/ }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await next()
    await question('Send it to Coach Xabi Alonso')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `test-results/trak819-send-${name}.png` })
    await page.getByRole('button', { name: 'Send to Coach Xabi Alonso' }).click()

    await expect(page).toHaveURL(/\/player\/home$/)
    await expect(page.getByText('Self-reflection sent')).toBeVisible()
    expect(calls).toEqual([{ p_squad_player_id: 'sq-819', p_report_day: REPORT_DAY, p_answers: {
      objectives: [{ objective_id: 'o1', word: 'on_track' }, { objective_id: 'o2', word: 'not_yet' }],
      best: ['Long passing', 'Reading the game'], hard: ['Going up for headers'], next: { title: 'Wins their headers', band: 'physical' }, why: 'Taller players',
    } }])
    await page.screenshot({ path: `test-results/trak819-sent-${name}.png` })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
