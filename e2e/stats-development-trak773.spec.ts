import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-773 (Stats and Development, steps TRAK-774–779): with player_frame on, in a real browser on a
// phone (390×844) and a laptop (1440×900). Stats: Your level first, This season last, no Objectives on track.
// Development opens on Objectives with the tabs Objectives, Play It Right, Reports; Reports is the list alone. Play It
// Right: this week's part with the week's count from the account, Play a moment, a pick showing the best call, what the
// coach saw and why it matters, saved once; the old Play It Right address lands there. Nothing scrolls sideways.
// Production build, synthetic intercepted backend. Footballers' names.
const PLAYER = '97773000-0000-4000-8000-000000000001'
const ORIGIN = 'http://127.0.0.1:4189'
const rated = (day: string, score: number) => ({ id: `a-${day}`, day,
  work_rate: score, tactical: score, attitude: score, technical: score, physical: score, coachability: score })
const report = (report_day: string, last_report_day: string | null, assessments: unknown[]) => ({
  squad_player_id: 'sq-773', player_name: 'Vinícius Júnior', squad: 'U16', season_starts_on: '2026-08-01', period_from: last_report_day ?? '2026-08-01',
  report_day, last_report_day, before_season: null, assessments, matches: [], objectives: [], trainings: { attended: 0, total: 0 },
})
const OCT = rated('2026-10-25', 5), NOV = rated('2026-11-29', 7)
const REPORTS = [
  { evaluation_id: 'ev-nov', sent_at: '2026-11-29T18:00:00Z', note: '', report: report('2026-11-29', '2026-10-25', [OCT, NOV]) },
  { evaluation_id: 'ev-oct', sent_at: '2026-10-25T18:00:00Z', note: '', report: report('2026-10-25', null, [OCT]) },
]
const PLAN = {
  squad_player_id: 'sq-773', squad: 'U16', coach_name: 'Carlo Ancelotti', time_zone: 'Europe/Madrid', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-29', position: 'Winger', also_plays: [], roles: [],
  season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
  objectives: [{ id: 'ob-1', slot: 1, title: 'Track back after losing the ball', status: 'open', current: 'on_track', supports: null, history: [] }],
}
const MATCH = { event_id: 'ev-ger', event_date: '2026-11-29', starts_at: '2026-11-29T15:00:00Z', opponent: 'Germany', home_away: 'home',
  title: 'Match', published_at: '2026-11-29T18:00:00Z', goals: 1, assists: 1, job: 'Run in behind', did_job: 'yes', against_expectation: 'above',
  note: null, coach_name: null, started: true, played: true, our_score: 2, their_score: 1 }

async function backend(context: BrowserContext, unexpected: string[], saved: unknown[]) {
  // The account started this week: week 1, Commitment. c1 is played already.
  const created = new Date().toISOString()
  const user = { id: PLAYER, email: 'player@pir773.test', email_confirmed_at: created, created_at: created,
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-pir773-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Vinícius Júnior' }],
    '/rest/v1/squad_players': [{ id: 'sq-773', coach_user_id: 'coach-773', age_group: 'U16', status: 'active' }],
    '/rest/v1/report_for_player': REPORTS,
    '/rest/v1/play_it_right_played': [{ moment_id: 'c1' }],
    '/rest/v1/rpc/matches_for_player': [MATCH],
    '/rest/v1/rpc/child_training_attendance': [{ attended: 5, total: 6 }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Trak Test Academy', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === ORIGIN) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/play_it_right_played' && req.method() === 'POST') { saved.push(req.postDataJSON()); return route.fulfill({ status: 201, body: '' }) }
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: Stats now, Development next, Play It Right`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = [], saved: unknown[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, saved)
    const sideways = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    // Stats: Your level first, This season last.
    await page.goto('/player/stats')
    const level = page.getByRole('region', { name: 'Your level' })
    await expect(level.getByText('Good', { exact: true })).toBeVisible({ timeout: 15_000 })
    const season = page.getByRole('region', { name: 'This season' })
    await expect(season.getByRole('list', { name: 'This season' }).getByRole('listitem').first()).toHaveAttribute('aria-label', 'Oct: Steady')
    await expect(page.getByText('Trainings attended')).toBeVisible()
    await expect(page.getByText('Objectives on track')).toHaveCount(0)
    expect((await level.boundingBox())!.y).toBeLessThan((await page.getByRole('region', { name: 'Season so far' }).boundingBox())!.y)
    expect((await season.boundingBox())!.y).toBeGreaterThan((await page.getByText('Trainings attended').boundingBox())!.y)
    await sideways()
    await page.screenshot({ path: info.outputPath(`1-stats-${label}.png`), fullPage: true })

    // Development opens on Objectives; three tabs.
    await page.goto('/player/development')
    await expect(page).toHaveURL(/\/player\/development\/objectives$/, { timeout: 15_000 })
    await expect(page.getByRole('tablist', { name: 'Development' }).getByRole('tab')).toHaveText(['Objectives', 'Play It Right', 'Reports'])
    await expect(page.getByText('Track back after losing the ball')).toBeVisible()
    await page.screenshot({ path: info.outputPath(`2-objectives-${label}.png`), fullPage: true })

    // Reports is the list alone.
    await page.getByRole('tab', { name: 'Reports' }).click()
    await expect(page.getByRole('list', { name: 'Reports' }).getByRole('link', { name: 'November report' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('region', { name: 'Your level' })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`3-reports-${label}.png`), fullPage: true })

    // Play It Right: week 1, Commitment, one moment played on the account.
    await page.getByRole('tab', { name: 'Play It Right' }).click()
    const week = page.getByRole('region', { name: 'Commitment' })
    await expect(week).toContainText('This week: Part 1 of 6', { timeout: 15_000 })
    await expect(week).toContainText(/1 of \d+ moments this week/)
    await expect(week.getByRole('heading', { name: 'Commitment' })).toHaveCSS('font-family', /Big Shoulders/)
    await expect(page.getByRole('region', { name: 'All six parts, any time' }).getByRole('link')).toHaveCount(6)
    await sideways()
    await page.screenshot({ path: info.outputPath(`4-play-it-right-${label}.png`), fullPage: true })

    // Play a moment: c1 is played, so the week's next one, c4 (c2 and c3 come in later weeks).
    await week.getByRole('button', { name: 'Play a moment' }).click()
    await expect(page).toHaveURL(/\/player\/development\/play-it-right\/c4$/)
    const moment = page.getByRole('article')
    await expect(moment).toContainText('Commitment: match moment')
    await page.screenshot({ path: info.outputPath(`5-moment-${label}.png`), fullPage: true })
    const calls = moment.getByRole('list').last().getByRole('button')
    await calls.last().click()
    await expect(moment.getByText(/^(The best call|Your call was the best call)$/)).toBeVisible()
    await expect(moment.getByText('What the coach saw')).toBeVisible()
    await expect(moment.getByText('Why it matters')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Next moment' })).toBeVisible()
    await expect.poll(() => saved).toEqual([{ moment_id: 'c4' }])
    await sideways()
    await page.screenshot({ path: info.outputPath(`6-after-pick-${label}.png`), fullPage: true })

    await moment.getByRole('link', { name: 'Play It Right' }).click()
    await expect(page.getByRole('region', { name: 'Commitment' })).toContainText(/2 of \d+ moments this week/)

    // The old Play It Right address lands here.
    await page.goto('/player/trainings?page=play-it-right')
    await expect(page).toHaveURL(/\/player\/development\/play-it-right$/, { timeout: 15_000 })

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
