import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-727 (Player look 4/15, index TRAK-723): with player_frame on, My card is the back of the shirt, in
// a real browser on a phone (390×844) and a laptop (1440×900): a long surname shrinks to one line in kit lettering and is
// never cut; Your game and Best match under the card on both (one column, 5 Dec; TRAK-755); Best match opens the match's
// pop-up; no flip. Production build, synthetic intercepted backend.
const PLAYER = '97727000-0000-4000-8000-000000000001'
const base = { title: 'Match', published_at: '2026-11-29T18:00:00Z', goals: 0, assists: 0, job: null, did_job: null,
  against_expectation: null, note: null, coach_name: null, started: false, played: true }
const MATCHES = [
  { ...base, event_id: 'ev-tur', event_date: '2026-11-22', starts_at: '2026-11-22T15:00:00Z', opponent: 'Turkey', home_away: 'away',
    our_score: 1, their_score: 1, against_expectation: 'met', assists: 1 },
  { ...base, event_id: 'ev-ger', event_date: '2026-11-15', starts_at: '2026-11-15T15:00:00Z', opponent: 'Germany', home_away: 'home',
    our_score: 2, their_score: 0, against_expectation: 'above', goals: 2 },
]
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: unknown[]) => ({
  squad_player_id: 'sq-727', player_name: 'Trent Alexander-Arnold', squad: 'U18', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, assessments, matches: [], objectives: [], trainings: { attended: 0, total: 0 },
})
const OCT = rated('2026-10-25', 7)
const REPORTS = [
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', null, [OCT]) },
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: report('2026-11-29', '2026-10-25', [OCT, { ...rated('2026-11-29', 7), work_rate: 10 }]) },
]
const PLAN = {
  squad_player_id: 'sq-727', squad: 'U18', coach_name: 'Jürgen Klopp', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Right back', also_plays: [], roles: [],
  season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
}

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@card727.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-card727-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame']
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Trent Alexander-Arnold' }],
    '/rest/v1/squad_players': [{ id: 'sq-727', coach_user_id: 'coach-727', age_group: 'U18', status: 'active', shirt_number: 66 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/rpc/matches_for_player': MATCHES,
    '/rest/v1/rpc/child_training_attendance': [{ attended: 5, total: 6 }],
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
  await backend(context, unexpected)
  await page.goto('/player/card')
  return { unexpected, errors }
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: the back of the shirt, the long surname whole on one line, Your game and Best match`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height)
    const card = page.getByRole('region', { name: 'My card' })
    await expect(card).toBeVisible({ timeout: 15_000 })
    const surname = card.getByText('ALEXANDER-ARNOLD', { exact: true })
    await expect(card.locator('[data-shirt]')).toHaveText('66')
    await page.evaluate(() => document.fonts.ready)
    // Kit lettering, one line, nothing cut: the drawn surname and number sit inside the card's padding. On a phone the
    // surname shrank from its 56 px to fit; a laptop's card holds it at full size.
    const inside = (el: Element) => {
      const range = document.createRange(); range.selectNodeContents(el)
      const text = range.getBoundingClientRect(), card = el.closest('section')!, box = card.getBoundingClientRect()
      const pad = parseFloat(getComputedStyle(card).paddingLeft)
      return { left: text.left >= box.left + pad - 1, right: text.right <= box.right - pad + 1, lines: range.getClientRects().length,
        family: getComputedStyle(el).fontFamily, size: parseFloat(getComputedStyle(el).fontSize) }
    }
    const fit = await surname.evaluate(inside)
    expect(fit).toMatchObject({ left: true, right: true, lines: 1 })
    expect(fit.family).toContain('Big Shoulders')
    if (label === 'phone') expect(fit.size).toBeLessThan(56)
    else expect(fit.size).toBe(56)
    expect(await card.locator('[data-shirt]').evaluate(inside)).toMatchObject({ left: true, right: true, lines: 1 })
    await expect(card.getByRole('img', { name: 'Level: Good' })).toBeVisible()
    await expect(card).toContainText('Right back')

    const game = page.getByRole('region', { name: 'Your game' })
    await expect(game.getByRole('img', { name: 'Work Rate: Exceptional, up' })).toBeVisible()
    await expect(game.getByRole('link', { name: 'November report' })).toHaveAttribute('href', '/player/development/reports/ev-nov')
    // One column on both: Your game under the card.
    const [c, g] = [await card.boundingBox(), await game.boundingBox()]
    expect(g!.y).toBeGreaterThan(c!.y + c!.height)
    await expect(page.getByRole('button', { name: 'Flip' })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    // Best match opens the match's pop-up at its own link.
    await page.getByRole('region', { name: 'Best match' }).getByRole('link', { name: 'vs Germany, 15 Nov' }).click()
    await expect(page).toHaveURL(/\/player\/matches\/ev-ger$/)
    await expect(page.getByRole('dialog', { name: 'vs Germany' })).toBeVisible()

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
