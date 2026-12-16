import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-748 (Awards 5/5, index TRAK-743): in a real browser on a phone (390 × 844), with player_frame and the
// academy's awards switch on: a new award rings Home's bell ("New award: Player of the match", the coach and its match
// under it); opening it lands on My card at its Awards, in view, even when "Your card was updated" is due. Nothing
// scrolls sideways. Production build, synthetic intercepted backend. Test people are footballers.
const PLAYER = '97748000-0000-4000-8000-000000000001'
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: unknown[]) => ({
  squad_player_id: 'sq-748', player_name: 'Lamine Yamal', squad: 'U16', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, assessments, matches: [], objectives: [], trainings: { attended: 0, total: 0 } })
// The level went up in November, so My card would open on "Your card was updated".
const OCT = rated('2026-10-25', 5), NOV = rated('2026-11-29', 7)
const REPORTS = [
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', null, [OCT]) },
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: report('2026-11-29', '2026-10-25', [OCT, NOV]) },
]
const AWARDS = [{ id: 'aw-748', award_type: 'player_of_match', created_at: '2026-11-29T19:00:00Z', event_id: 'ev-lak',
  awarded_for: 'Two assists and never stopped pressing', coach_name_snapshot: 'Xabi Alonso' }]
const LAKESIDE = { id: 'ev-lak', event_type: 'match', title: 'Match', event_date: '2026-11-28', start_time: '15:00',
  starts_at: '2026-11-28T11:00:00Z', opponent: 'Lakeside Athletic', home_away: 'home', status: 'scheduled' }

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@bell748.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-bell748-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-748', coach_user_id: 'coach-748', age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/recognition_awards': AWARDS,
    '/rest/v1/rpc/child_events': [LAKESIDE],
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'awards'].includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

test('phone: a new award rings Home\'s bell, and opens My card at its Awards', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected)
  await page.goto('/player/home')
  // The award and November's report.
  await page.getByRole('button', { name: 'Alerts, 2 unread' }).click({ timeout: 15_000 })
  const panel = page.getByRole('dialog', { name: 'Alerts' })
  const alert = panel.getByRole('button', { name: /^New award: Player of the match, unread/ })
  await expect(alert).toBeVisible()
  await alert.click()
  await expect(panel.getByText('From Coach Xabi Alonso · vs Lakeside Athletic, 28 Nov')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await page.screenshot({ path: 'test-results/trak748-bell-phone.png' })

  await panel.getByRole('button', { name: 'See your awards' }).click()
  await expect(page).toHaveURL(/\/player\/card#awards$/)
  const awards = page.getByRole('heading', { name: 'Awards' })
  await expect(awards).toBeInViewport()
  await expect(page.getByRole('region', { name: 'Awards' }).getByRole('listitem')).toContainText('Player of the match')
  // Straight to the card: "Your card was updated" waits for the next visit.
  await expect(page.getByRole('heading', { name: 'Your card was updated' })).toHaveCount(0)
  await page.waitForTimeout(500) // the scroll settles
  await expect(awards).toBeInViewport()
  await page.screenshot({ path: 'test-results/trak748-landed-phone.png' })
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})
