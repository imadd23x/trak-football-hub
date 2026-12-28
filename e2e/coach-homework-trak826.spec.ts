import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-826 (IDP 16/27, index TRAK-810): in a real browser on a laptop and a phone, with the season plan and idp on. Report
// day: Pedri's Technical rated low offers Give homework; a drill and 3× a week go with his report, and Preview shows it;
// last time's Physical homework shows how much was done. Tasks: the homework given, running and ended. Production
// build, synthetic intercepted backend. Test people are footballers. TRAK-841: or the coach's own, a name and what to do,
// sent as written; Tasks names it. TRAK-1004: the drills are the topics' practices, those Pedri (15, a midfielder) may see.
const coachId = '97826000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
const DAY = 86_400_000
const dayFromNow = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(Date.now() + n * DAY))
const at = (iso: string, n: number) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10)
// The season's report days, counted back from its last every four weeks, as the app counts them.
const starts = dayFromNow(-120), ends = dayFromNow(200)
const reportDays: string[] = []
for (let d = ends; (Date.parse(d) - Date.parse(starts)) / DAY > 14; d = at(d, -28)) reportDays.unshift(d)
const past = reportDays.filter(d => d <= dayFromNow(0))
const [lastDay, dueDay] = [past.at(-2)!, past.at(-1)!]
const nextDay = reportDays.find(d => d > dueDay)!

async function backend(context: BrowserContext, unexpected: string[], extra: Row[] = []) {
  const players: Row[] = [['pedri', 'Pedri González', 'Midfielder'], ['gavi', 'Gavi Páez', 'Midfielder']]
    .map(([id, name, position], i) => ({ id, coach_user_id: coachId, player_name: name, position, age_group: 'U16', shirt_number: i + 8,
      status: 'active', linked_player_id: `child-${id}`, created_at: '2026-08-01T08:00:00Z' }))
  const shared = new Date(Date.now() - 90 * DAY).toISOString()
  const plan: Row = { id: 'plan-1', squad: 'U16', starts_on: starts, ends_on: ends, shared_at: shared, last_shared_at: shared,
    positions_known: 'yes', watch_rule: 't2', unshared_parts: [], unshared_players: [], eval_every: '4w' }
  const assessments = players.map(p => ({ squad_player_id: p.id, coach_rating: 6, created_at: `${lastDay}T10:00:00Z`, published_at: `${lastDay}T10:00:00Z`,
    technical: 6, tactical: 6, physical: 6, attitude: 6, work_rate: null, coachability: null, scale: 'bands' }))
  // Last time's: Pedri's Physical, done 3 of 12; a running one from today's day for Gavi on Tasks.
  const homework: Row[] = [
    { id: 'hw-run', squad_player_id: 'gavi', area: 'tactical', drill: 'spot-the-six', per_week: 2, starts_on: dueDay, ends_on: nextDay,
      homework_done: [{ week: Math.floor((Date.parse(dayFromNow(0)) - Date.parse(dueDay)) / DAY / 7) }], squad_players: { player_name: 'Gavi Páez', age_group: 'U16' } },
    { id: 'hw-last', squad_player_id: 'pedri', area: 'physical', drill: 'skipping', per_week: 3, starts_on: lastDay, ends_on: dueDay,
      homework_done: [{ week: 0 }, { week: 1 }, { week: 3 }], squad_players: { player_name: 'Pedri González', age_group: 'U16' } },
    ...extra,
  ]
  const published: Row[] = []
  const user = { id: coachId, email: 'coach@homework826.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-homework826-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Xabi Alonso' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-826', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-826', name: 'Crescent Park', time_zone: 'Asia/Dubai' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['season_plan', 'idp', 'tasks'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/rpc/coach_player_birth_dates') return json([{ squad_player_id: 'pedri', date_of_birth: dayFromNow(-15.5 * 365) }])
    if (path === '/rest/v1/season_plans' && method === 'GET') return json([plan])
    if (path === '/rest/v1/season_evaluations' && method === 'GET') return json([{ id: 'ev-0', plan_id: 'plan-1', due_on: lastDay, closed_at: `${lastDay}T12:00:00Z` }])
    if (path === '/rest/v1/coach_assessments' && method === 'GET') return json(assessments)
    if (path === '/rest/v1/player_homework') return json(homework)
    if (path === '/rest/v1/rpc/coach_player_report') return json({ squad_player_id: 'pedri', player_name: 'Pedri González', squad: 'U16',
      season_starts_on: starts, period_from: at(lastDay, 1), report_day: dueDay, last_report_day: lastDay, assessments: [], before_season: null,
      matches: [], objectives: [], trainings: { attended: 8, total: 10 }, scale: 'bands', next_period: { from: at(dueDay, 1), to: nextDay },
      next_objectives: [], homework: [], last_homework: [] })
    if (path === '/rest/v1/rpc/publish_evaluation_with_objectives') {
      const args = req.postDataJSON()
      published.push(args)
      return json({ evaluation_id: 'ev-1', due_on: args.p_due_on,
        assessments: (args.p_players as Row[]).map((p, i) => ({ squad_player_id: p.squad_player_id, assessment_id: `as-${i}` })) })
    }
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return { published }
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const shortDay = (iso: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  .format(new Date(`${iso}T12:00:00Z`)).replace(',', '')

for (const [width, height, name] of [[1280, 800, 'laptop'], [390, 844, 'phone']] as const) {
  test(`${name}: report day gives homework on a low band, and Tasks lists it`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const { published } = await backend(context, unexpected)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/evaluation')

    await page.getByRole('list', { name: 'Players' }).getByRole('button', { name: /^Pedri González/ }).click({ timeout: 15_000 })
    await expect(page.getByText('Last homework: Skipping, 3 × 1 minute, done 3 of 12')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Give homework/ })).toHaveCount(0)
    const technical = page.getByRole('slider', { name: 'Technical' })
    await technical.focus()
    await page.keyboard.press('Home')
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
    await page.getByRole('button', { name: 'Give homework for Technical' }).click()
    const sheet = page.getByRole('dialog', { name: 'Homework: Technical' })
    await expect(sheet.getByText('5 min: Stand three big steps from a wall')).toBeVisible()
    // From age 10, so offered; the goalkeepers' one isn't.
    await expect(sheet.getByRole('radio', { name: 'Receive and turn' })).toHaveCount(1)
    await expect(sheet.getByRole('radio', { name: 'Goalkeeper hands and feet' })).toHaveCount(0)
    await sheet.getByRole('radio', { name: 'Passing', exact: true }).click()
    await sheet.getByRole('button', { name: '3× a week' }).click()
    await page.waitForTimeout(300)
    await page.screenshot({ path: `test-results/trak826-sheet-${name}.png` })
    await sheet.getByRole('button', { name: 'Set homework' }).click()
    await expect(page.getByText(`3× a week until ${shortDay(nextDay)}`)).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.getByRole('slider', { name: 'Technical' }).scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    await page.screenshot({ path: `test-results/trak826-review-${name}.png` })

    await page.getByRole('button', { name: 'Preview' }).click()
    await expect(page.getByRole('list', { name: 'Homework' })).toContainText('Passing')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // TRAK-908: Preview is a pop-up over the sheet, the whole screen on a phone; Close returns to the sheet as it was.
    const preview = page.getByRole('dialog', { name: /^Pedri’s \w+ report$/ })
    await expect(preview).toBeVisible()
    if (name === 'phone') expect((await preview.boundingBox())!.height).toBeGreaterThan(height * 0.95)
    await page.waitForTimeout(500)
    await page.screenshot({ path: `test-results/trak908-preview-${name}.png` })
    await preview.getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText(`3× a week until ${shortDay(nextDay)}`)).toBeVisible()
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    // TRAK-905: Done opens the next still to do; Reports is the list.
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click()
    // TRAK-906: Send asks first, in a pop-up.
    await page.getByRole('button', { name: 'Send 1 ready report' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Send 1 report' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => published.length).toBe(1)
    expect(published[0].p_objectives).toEqual([{ squad_player_id: 'pedri', progress: [], add: [],
      homework: [{ area: 'technical', drill: 'tec04', per_week: 3 }] }])

    await page.goto('/coach/tasks')
    const list = page.getByRole('region', { name: 'Homework' })
    await expect(list.getByRole('listitem').first()).toContainText('Gavi Páez, Tactical')
    await expect(list.getByRole('listitem').first()).toContainText('This week 1 of 2')
    await expect(list.getByRole('listitem').nth(1)).toContainText('Pedri González, Physical')
    await expect(list.getByRole('listitem').nth(1)).toContainText('Done 3 of 12')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await list.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `test-results/trak826-tasks-${name}.png` })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`${name}: report day takes the coach's own homework, and Tasks names it`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const own = { id: 'hw-own', squad_player_id: 'gavi', area: 'attitude', drill: null, title: 'Talk to the keeper', steps: 'Call every ball.',
      per_week: 1, starts_on: dueDay, ends_on: nextDay, homework_done: [], squad_players: { player_name: 'Gavi Páez', age_group: 'U16' } }
    const { published } = await backend(context, unexpected, [own])
    await page.setViewportSize({ width, height })
    await page.goto('/coach/evaluation')

    await page.getByRole('list', { name: 'Players' }).getByRole('button', { name: /^Pedri González/ }).click({ timeout: 15_000 })
    const technical = page.getByRole('slider', { name: 'Technical' })
    await technical.focus()
    await page.keyboard.press('Home')
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
    await page.getByRole('button', { name: 'Give homework for Technical' }).click()
    const sheet = page.getByRole('dialog', { name: 'Homework: Technical' })
    await sheet.getByRole('radio', { name: /^Your own/ }).click()
    await sheet.getByLabel('Name').fill('  Juggling against the garage door ')
    const set = sheet.getByRole('button', { name: 'Set homework' })
    await expect(set).toBeDisabled()
    await sheet.getByLabel('What to do').fill('Weaker foot only.\nCount your best run.')
    await sheet.getByRole('button', { name: '2× a week' }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `test-results/trak841-sheet-${name}.png` })
    await set.click()
    await expect(page.getByText('Juggling against the garage door')).toBeVisible()
    await expect(page.getByText(`2× a week until ${shortDay(nextDay)}`)).toBeVisible()

    await page.getByRole('button', { name: 'Preview' }).click()
    await expect(page.getByRole('list', { name: 'Homework' })).toContainText('Juggling against the garage door')
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    // TRAK-905: Done opens the next still to do; Reports is the list.
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click()
    // TRAK-906: Send asks first, in a pop-up.
    await page.getByRole('button', { name: 'Send 1 ready report' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Send 1 report' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => published.length).toBe(1)
    expect(published[0].p_objectives).toEqual([{ squad_player_id: 'pedri', progress: [], add: [],
      homework: [{ area: 'technical', title: 'Juggling against the garage door', steps: 'Weaker foot only.\nCount your best run.', per_week: 2 }] }])

    await page.goto('/coach/tasks')
    await expect(page.getByRole('region', { name: 'Homework' })).toContainText('Talk to the keeper')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
