import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-732 (Player look 9/15, index TRAK-723): with player_frame on, Development › Reports in a real
// browser on a phone (390×844) and a laptop (1440×900): Your level (the band in kit lettering, "Up from Steady in
// October", five steps), This season (a column per report, oldest first, the band key), Reports newest first with New;
// a row opens its report. One column at both sizes (TRAK-752). Production build, synthetic
// intercepted backend. Footballers' names. TRAK-775: Your level and This season moved to Stats; Reports is the list.
const PLAYER = '97732000-0000-4000-8000-000000000001'
const ORIGIN = 'http://127.0.0.1:4189'
const SEASON = [{
  squad_player_id: 'sq-732', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Attacker', also_plays: [], roles: [],
  season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
}]
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const SEP = rated('2026-09-27', 5), OCT = rated('2026-10-25', 5), NOV = rated('2026-11-29', 7)
const report = (report_day: string, last_report_day: string | null, assessments: unknown[]) => ({
  squad_player_id: 'sq-732', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, matches: [], objectives: [], trainings: { attended: 0, total: 0 }, assessments })
const REPORTS = [
  { evaluation_id: 'ev-sep', sent_at: '2026-09-27T18:00:00Z', note: '', report: report('2026-09-27', null, [SEP]) },
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', '2026-09-27', [SEP, OCT]) },
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: 'Your pressing set the tone.', report: report('2026-11-29', '2026-10-25', [SEP, OCT, NOV]) },
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@reports732.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-reports732-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame', 'games']
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-732', coach_user_id: 'coach-732', age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/rpc/season_plan_for_player': SEASON,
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
    // One row asked for (maybeSingle, single) comes back as an object.
    const one = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json',
      body: JSON.stringify(one && Array.isArray(body) ? body[0] ?? null : body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, width: number, height: number) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  // Sections grow with a spring as their reads answer, clipping while they move: still, for the pictures.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await backend(context, unexpected)
  await page.goto('/player/development/reports')
  return { unexpected, errors }
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  // TRAK-775: Your level and This season moved to Stats (TRAK-774); Reports is the list alone.
  test(`${label}: Reports alone, no level; a row opens its report`, async ({ page, context }, info) => {
    const { unexpected, errors } = await open(page, context, width, height)
    const list = page.getByRole('list', { name: 'Reports' })
    const november = list.getByRole('link', { name: 'November report' })
    await expect(november).toContainText('New', { timeout: 15_000 })
    await expect(page.getByRole('region', { name: 'Your level' })).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'This season' })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: info.outputPath(`reports-look-on-${label}.png`), fullPage: true })

    await november.click()
    await expect(page).toHaveURL(/\/player\/development\/reports\/ev-nov$/)
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

}
