import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-707 (Player frame 13/14, index TRAK-690): the bell in the player frame, in a real browser on a laptop (1440×900)
// and a phone (390×844). His latest report's alert opens its pop-up in Development, at its own link, and the panel
// closes. Nothing scrolls sideways. Production build, synthetic intercepted backend.
const PLAYER = '97707000-0000-4000-8000-000000000001'
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: unknown[], objectives: unknown[] = []) => ({
  squad_player_id: 'sq-700', player_name: 'Synthetic Player', squad: 'U16', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, assessments, matches: [], objectives, trainings: { attended: 0, total: 0 },
})
const OCT = rated('2026-10-25', 5), NOV = rated('2026-11-29', 7)
const REPORTS = [
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', null, [OCT]) },
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: 'Your pressing set the tone.', report: report('2026-11-29', '2026-10-25', [OCT, NOV],
    [{ id: 'po-open', title: 'Attacks the near post on every cross', at_last_report: 'not_yet', now: 'some_progress' }]) },
]
const PLAN = {
  squad_player_id: 'sq-700', squad: 'U16', coach_name: 'Synthetic Coach', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Attacker', also_plays: [], roles: [],
  season_objectives: [],
  objectives: [{ id: 'po-open', slot: 1, title: 'Attacks the near post on every cross', status: 'open', current: 'some_progress', supports: null,
    shared_at: '2026-08-02T10:00:00Z', history: [{ due_on: '2026-11-29', status: 'some_progress' }] }],
  is_new: false, shared_at: '2026-08-01T10:00:00Z',
}

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@bell707.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-bell707-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Synthetic Player' }],
    '/rest/v1/squad_players': [{ id: 'sq-700', coach_user_id: 'coach-700', age_group: 'U16', status: 'active' }],
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Trak Test Academy', logo_url: null }],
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
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

for (const [width, height, label] of [[1440, 900, 'laptop'], [390, 844, 'phone']] as const) {
  test(`The bell in the player frame, on a ${label}: a report's alert lands in its pop-up`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/player/home')
    await page.getByRole('button', { name: /^Alerts, \d+ unread/ }).click({ timeout: 15_000 })
    const panel = page.getByRole('dialog', { name: 'Alerts' })
    await panel.getByRole('button', { name: /^New report from .*Show details$/ }).click()
    await panel.getByRole('button', { name: 'Open report' }).click()
    await expect(page).toHaveURL(/\/player\/development\/reports\/ev-nov$/)
    await expect(panel).toHaveCount(0)
    const report = page.getByRole('dialog', { name: /November/ })
    await expect(report).toBeVisible()
    // TRAK-856: the player look is always on, so a phone opens the report as its story (TRAK-733), on its first step; a
    // laptop shows it over the list, with the coach's message.
    if (label === 'phone') await expect(report.getByRole('list', { name: /^Step 1 of \d$/ })).toBeVisible()
    else await expect(report.getByText('Your pressing set the tone.')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
