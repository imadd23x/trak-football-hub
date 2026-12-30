import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1066: coach awards inside My card → Badges, with the fixture and reason in the pin's sheet.
const PLAYER = '97747000-0000-4000-8000-000000000001'
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const REPORTS = [{ evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: {
  squad_player_id: 'sq-747', player_name: 'Bukayo Saka', squad: 'U18', season_starts_on: '2026-08-01', period_from: '2026-08-01',
  report_day: '2026-11-29', last_report_day: null, before_season: null, assessments: [rated('2026-11-29', 7)], matches: [],
  objectives: [], trainings: { attended: 0, total: 0 } } }]
const AWARDS = [
  { id: 'aw-2', award_type: 'player_of_match', created_at: '2026-11-29T19:00:00Z', event_id: 'ev-lak',
    awarded_for: 'Two assists, and pressed their full back into mistakes from the first minute to the last whistle' },
  { id: 'aw-1', award_type: 'player_of_week', awarded_for: 'Best in training all week', created_at: '2026-11-20T18:00:00Z', event_id: null },
]
const LAKESIDE = { id: 'ev-lak', event_type: 'match', title: 'Match', event_date: '2026-11-28', start_time: '15:00',
  starts_at: '2026-11-28T11:00:00Z', opponent: 'Lakeside Athletic', home_away: 'home', status: 'scheduled' }

async function backend(context: BrowserContext, unexpected: string[], awards: unknown[]) {
  const user = { id: PLAYER, email: 'player@awards747.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-awards747-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Bukayo Saka' }],
    '/rest/v1/squad_players': [{ id: 'sq-747', coach_user_id: 'coach-747', age_group: 'U18', status: 'active', shirt_number: 7 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/recognition_awards': awards,
    '/rest/v1/rpc/child_events': [LAKESIDE],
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'awards'].includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, width: number, height: number, awards: unknown[] = AWARDS) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, unexpected, awards)
  await page.goto('/player/card/badges')
  return { unexpected, errors }
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: Awards on the badge page, newest first, Player of the match names its match`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height)
    const region = page.getByRole('region', { name: 'Awards' })
    const items = region.getByRole('listitem')
    await expect(items).toHaveCount(2, { timeout: 15_000 })
    await expect(items.nth(0)).toContainText('Player of the match')
    await expect(items.nth(0)).toContainText('vs Lakeside Athletic')
    await expect(items.nth(1)).toContainText('Player of the Week')
    const pins = region.locator('li img[src*=".webp"]')
    await expect(pins).toHaveCount(2)
    await expect.poll(() => pins.first().evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)

    await items.nth(0).getByRole('button').click()
    const detail = page.getByRole('dialog', { name: 'Awards' })
    await expect(detail.getByText('28 November 2026')).toBeVisible()
    await expect(detail.getByText('pressed their full back', { exact: false })).toBeVisible()
    await expect(detail.getByRole('link', { name: 'Open match' })).toHaveAttribute('href', '/player/events/ev-lak')
    await page.keyboard.press('Escape')
    await expect(items.nth(0).getByRole('button')).toBeFocused()
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('none: "Your first award is waiting for you."', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 390, 844, [])
  const region = page.getByRole('region', { name: 'Awards' })
  await expect(region.getByText('Your first award is waiting for you.')).toBeVisible({ timeout: 15_000 })
  await expect(region.getByRole('listitem')).toHaveCount(0)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})
