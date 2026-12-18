import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-733 (Player look 10/15, index TRAK-723): with player_frame on, a report in a real browser. On a
// phone (390×844) it is a story of four steps: Your level, Your game, What you did, From your coach; a tap on the
// right half goes on, on the left half back; the arrow keys too; ticks across the top. TRAK-764: the story covers the
// whole screen, × closes it, and its last step has Full report and See my card. On a laptop (1440×900) the same report
// is one page in one column (TRAK-752) ending with Full report and See my card side by side; Full report is a page of
// its own.
// Production build, synthetic intercepted backend. Footballers' names.
const PLAYER = '97733000-0000-4000-8000-000000000001'
const COACH = '97733000-0000-4000-8000-000000000002'
const ORIGIN = 'http://127.0.0.1:4189'
const rated = (day: string, score: number, physical = score) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical, coachability: score })
const OCT = rated('2026-10-25', 5), NOV = rated('2026-11-29', 8, 3)
const REPORTS = [{
  evaluation_id: 'ev-nov', sent_at: '2026-11-30T09:00:00Z', note: 'You have made the right wing yours this month. Keep scanning before the ball comes.',
  report: {
    squad_player_id: 'sq-733', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-25',
    report_day: '2026-11-29', last_report_day: '2026-10-25', before_season: null, assessments: [OCT, NOV],
    matches: [
      { event_id: 'm1', day: '2026-11-08', opponent: 'Palm City', home_away: 'away', our_score: 0, their_score: 1, job: 'Hold the left', played: true, did_job: 'yes', against_expectation: 'met' },
      { event_id: 'm2', day: '2026-11-22', opponent: 'Marina United', home_away: 'away', our_score: 2, their_score: 2, job: 'Press', played: true, did_job: 'partly', against_expectation: 'met' },
    ],
    objectives: [{ id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track' },
      { id: 'po-2', title: 'Weak-foot passing', at_last_report: 'not_yet', now: 'some_progress' }],
    trainings: { attended: 11, total: 12 },
  },
}]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@story733.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-story733-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame', 'games']
  const rows: Record<string, unknown> = {
    '/rest/v1/squad_players': [{ id: 'sq-733', coach_user_id: COACH, age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === ORIGIN) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const one = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json',
      body: JSON.stringify(one && Array.isArray(body) ? body[0] ?? null : body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    // The coach's name is read from profiles by user_id; the player's own profile otherwise.
    if (path === '/rest/v1/profiles') return json(url.search.includes(COACH)
      ? [{ user_id: COACH, full_name: 'Xabi Alonso' }] : [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }])
    if (path in rows) return json(rows[path])
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, width: number, height: number, path = '/player/development/reports/ev-nov') {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await backend(context, unexpected)
  await page.goto(path)
  return { unexpected, errors }
}

test('phone: the report as a story over the whole screen; taps, keys, ticks, Full report, See my card and ×', async ({ page, context }, info) => {
  const { unexpected, errors } = await open(page, context, 390, 844)
  const pop = page.getByRole('dialog')
  const ticks = pop.getByRole('list', { name: /^Step \d of 4$/ })
  await expect(ticks).toHaveAccessibleName('Step 1 of 4', { timeout: 15_000 })
  // TRAK-764: the story covers the screen: no sheet, nothing behind it, the tab bar under it.
  expect(await pop.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 })
  expect(await page.evaluate(() => {
    const [x, y] = [195, 830]
    return !!document.elementFromPoint(x, y)?.closest('[data-story-screen]')
  })).toBe(true)
  const level = pop.locator('[data-story="level"]')
  await expect(level.getByText('Good', { exact: true })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  expect(await level.getByText('Good', { exact: true }).evaluate(el => getComputedStyle(el).fontFamily)).toContain('Big Shoulders')
  await expect(level).toContainText('Up from Steady in October')
  await expect(level).toContainText('From Coach Xabi Alonso, Mon 30 Nov')
  await page.screenshot({ path: info.outputPath('story-1-level.png') })

  const body = pop.getByTestId('story-body')
  const box = (await body.boundingBox())!
  const tap = (side: 'left' | 'right') => body.click({ position: { x: side === 'right' ? box.width * 0.8 : box.width * 0.2, y: box.height / 2 } })
  await tap('right')
  await expect(pop.getByRole('heading', { name: 'Your game' })).toBeVisible()
  await expect(ticks).toHaveAccessibleName('Step 2 of 4')
  await expect(pop.getByRole('img', { name: 'Physical: Developing, down' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('story-2-game.png') })

  await page.keyboard.press('ArrowRight')
  await expect(pop.getByRole('heading', { name: 'What you did' })).toBeVisible()
  await expect(pop.getByRole('img', { name: /^Scan before you receive: On track/ })).toBeVisible()
  await page.screenshot({ path: info.outputPath('story-3-did.png') })

  await tap('right')
  await expect(pop.getByRole('heading', { name: 'From your coach' })).toBeVisible()
  await expect(pop).toContainText('Keep scanning before the ball comes.')
  await expect(ticks).toHaveAccessibleName('Step 4 of 4')
  await expect(pop.getByRole('button', { name: 'See my card' })).toBeVisible()
  await expect(pop.getByRole('button', { name: 'Full report' })).toBeVisible()
  await expect(pop.getByRole('button', { name: 'Done' })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('story-4-coach.png') })

  await tap('left')
  await expect(pop.getByRole('heading', { name: 'What you did' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await pop.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/player\/development\/reports$/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

test('laptop: the same report as one page in one column', async ({ page, context }, info) => {
  const { unexpected, errors } = await open(page, context, 1440, 900)
  const pop = page.getByRole('dialog')
  await expect(pop.locator('[data-story="level"]').getByText('Good', { exact: true })).toBeVisible({ timeout: 15_000 })
  await expect(pop.getByRole('list', { name: /^Step / })).toHaveCount(0)
  const parts = ['level', 'game', 'did', 'coach']
  const boxes = await Promise.all(parts.map(p => pop.locator(`[data-story="${p}"]`).boundingBox()))
  // One column: each part under the one before.
  for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.y + boxes[i - 1]!.height - 1)
  // TRAK-764: Full report and See my card side by side at the foot.
  const [full, card] = [pop.getByRole('button', { name: 'Full report' }), pop.getByRole('button', { name: 'See my card' })]
  const [f, c] = [(await full.boundingBox())!, (await card.boundingBox())!]
  expect(Math.round(f.y)).toBe(Math.round(c.y))
  expect(c.x).toBeGreaterThan(f.x + f.width - 1)
  await page.screenshot({ path: info.outputPath('story-laptop.png') })
  await card.click()
  await expect(page).toHaveURL(/\/player\/card$/)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: Full report, the coach's report as sent, as coaches and families see it; Back returns to Reports`, async ({ page, context }, info) => {
    const { unexpected, errors } = await open(page, context, width, height)
    const pop = page.getByRole('dialog')
    if (label === 'phone') {
      await expect(pop.getByRole('list', { name: 'Step 1 of 4' })).toBeVisible({ timeout: 15_000 })
      for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
    }
    await pop.getByRole('button', { name: 'Full report' }).click({ timeout: 15_000 })
    await expect(page).toHaveURL(/\/player\/development\/reports\/ev-nov\/full$/)
    const full = page.getByRole('article', { name: 'November report' })
    await expect(full).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // TRAK-901: the same report (ReportBody) as the coach's and the family pages: tiles, Rating bands, then the cards.
    await expect(full.getByRole('heading', { level: 3 }).first()).toHaveText('Overall')
    await expect(full.getByRole('heading', { name: 'Rating bands', exact: true })).toBeVisible()
    await expect(full.getByRole('heading', { name: 'From your coach', level: 3 })).toBeVisible()
    await expect(full.getByRole('heading', { name: 'Match by match', level: 3 })).toBeVisible()
    for (const gone of ['Then and now', 'Match jobs done']) await expect(full.getByText(gone, { exact: true })).toHaveCount(0)
    await expect(full.getByRole('list', { name: 'This season' })).toHaveCount(0)
    // Band words in ink, the colour on the chart's dots only.
    const ink = await full.locator('h1').evaluate(h => getComputedStyle(h).color)
    const words = await full.getByRole('tab').evaluateAll(ts => ts.map(t => getComputedStyle(t.lastElementChild!).color))
    expect(words.length).toBeGreaterThan(0)
    for (const c of words) expect(c).toBe(ink)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: info.outputPath(`full-report-${label}.png`), fullPage: true })
    await page.getByRole('link', { name: 'Reports', exact: true }).last().click()
    await expect(page).toHaveURL(/\/player\/development\/reports$/)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

test('the old address opens the Full report', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 390, 844, '/player/report/ev-nov')
  await expect(page.getByRole('article', { name: 'November report' })).toBeVisible({ timeout: 15_000 })
  await expect(page).toHaveURL(/\/player\/development\/reports\/ev-nov\/full$/)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
