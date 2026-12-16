import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-734 (Player look 11/15, index TRAK-723): with player_frame on, Stats in a real browser on a laptop
// (1440×900) and a phone (390×844): the four tiles in kit lettering, Your jobs with one square per match played (oldest
// on the left) and its key, Trainings attended and Objectives on track; one column at both sizes; a square opens its
// match's pop-up in Matches; nothing scrolls sideways. Production build, synthetic
// intercepted backend.
const PLAYER = '97734000-0000-4000-8000-000000000001'
const base = { title: 'Match', published_at: '2026-11-29T18:00:00Z', goals: 0, assists: 0, job: null, did_job: null,
  against_expectation: null, note: null, coach_name: null, started: false, played: false }
const MATCHES = [
  { ...base, event_id: 'ev-ger', event_date: '2026-11-29', starts_at: '2026-11-29T15:00:00Z', opponent: 'Germany', home_away: 'home',
    our_score: 2, their_score: 0, played: true, started: true, goals: 1, assists: 1, job: 'Win the ball back high', did_job: 'yes' },
  { ...base, event_id: 'ev-tur', event_date: '2026-11-22', starts_at: '2026-11-22T15:00:00Z', opponent: 'Turkey', home_away: 'away',
    our_score: 1, their_score: 1 },
  { ...base, event_id: 'ev-bel', event_date: '2026-11-15', starts_at: '2026-11-15T15:00:00Z', opponent: 'Belgium', home_away: 'home',
    our_score: 0, their_score: 1, played: true, assists: 2, job: 'Hold the left', did_job: 'partly', against_expectation: 'above' },
]
const PLAN = {
  squad_player_id: 'sq-734', squad: 'U16', coach_name: 'Mikel Arteta', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Winger', also_plays: [], roles: [],
  season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
  objectives: [['Press first', 'on_track'], ['Shoot early', 'some_progress']].map(([title, current], slot) =>
    ({ id: `ob-${slot}`, slot, title, status: 'open', current, supports: null, history: [] })),
}
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: unknown[]) => ({
  squad_player_id: 'sq-734', player_name: 'Bukayo Saka', squad: 'U16', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, assessments, matches: [], objectives: [], trainings: { attended: 0, total: 0 },
})
const OCT = rated('2026-10-25', 5), NOV = rated('2026-11-29', 7)
const REPORTS = [
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', null, [OCT]) },
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: report('2026-11-29', '2026-10-25', [OCT, NOV]) },
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@stats734.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-stats734-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Bukayo Saka' }],
    '/rest/v1/squad_players': [{ id: 'sq-734', coach_user_id: 'coach-734', age_group: 'U16', status: 'active' }],
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/rpc/matches_for_player': MATCHES,
    '/rest/v1/rpc/child_training_attendance': [{ attended: 5, total: 6 }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Trak Test Academy', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

for (const [width, height, label] of [[1440, 900, 'laptop'], [390, 844, 'phone']] as const) {
  test(`Stats in the player look, on a ${label}: the tiles, Your jobs and the rows in one column; a square opens its match`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/player/stats')
    await expect(page.getByRole('heading', { level: 1, name: 'Stats' })).toBeVisible({ timeout: 15_000 })

    const tile = (name: string) => page.locator('dl > div', { has: page.getByText(name, { exact: true }) })
    await expect(tile('Matches played')).toHaveText('Matches played2of 3', { timeout: 15_000 })
    await expect(tile('Starts')).toHaveText('Starts1')
    await expect(tile('Goals')).toHaveText('Goals1')
    await expect(tile('Assists')).toHaveText('Assists3')
    await expect(tile('Goals').locator('.font-kit')).toHaveCSS('font-family', /Big Shoulders/)

    const jobs = page.getByRole('region', { name: 'Your jobs' })
    await expect(jobs.getByText('Match jobs done').locator('..')).toHaveText('Match jobs done1of 2')
    // Oldest on the left; the match not played has no square.
    const squares = jobs.getByRole('link')
    await expect(squares).toHaveCount(2)
    await expect(squares.nth(0)).toHaveAccessibleName('vs Belgium, 15 Nov: You did part of your job')
    await expect(squares.nth(1)).toHaveAccessibleName('vs Germany, 29 Nov: You did your job')
    const [first, second] = [await squares.nth(0).boundingBox(), await squares.nth(1).boundingBox()]
    expect(first!.x).toBeLessThan(second!.x)
    expect(first!.height).toBeGreaterThanOrEqual(24)
    await expect(jobs).toContainText('Did itPart of itNot this time')
    await expect(jobs.getByText('Went beyond what we asked').locator('..')).toHaveText('Went beyond what we asked1')

    await expect(tile('Trainings attended')).toHaveText('Trainings attended5of 6')
    // TRAK-774: Objectives on track left Stats for Development.
    await expect(page.getByText('Objectives on track')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Match by match' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Your level this season' })).toHaveCount(0)

    // One column: Your jobs under the tiles, the rows under Your jobs. Polled: each section grows into place as it loads.
    await expect.poll(async () => {
      const [tiles, yours, rows] = [await tile('Assists').boundingBox(), await jobs.boundingBox(), await tile('Trainings attended').boundingBox()]
      return yours!.y > tiles!.y + tiles!.height && rows!.y > yours!.y + yours!.height
    }).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    await squares.nth(1).click()
    await expect(page).toHaveURL(/\/player\/matches\/ev-ger$/)
    await expect(page.getByRole('dialog', { name: 'vs Germany' })).toBeVisible()

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
