import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-730 (Player look 7/15, index TRAK-723): with player_frame on, Matches in a real browser on a
// phone (390×844) and a laptop (1440×900): the next match on its photo with your place and the last time against them, then
// the month's matches (TRAK-1091); a played match opens its pop-up at its own link with the score, the
// "you" card, Coach's Evaluation and Your objectives. One column at both sizes (TRAK-752).
// Production build, synthetic intercepted backend. Footballers' names.
const PLAYER = '97730000-0000-4000-8000-000000000001'
const ORIGIN = 'http://127.0.0.1:4189'
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const match = (id: string, date: string, opponent: string, home_away: string, our: number, their: number, over: Record<string, unknown> = {}) => ({
  event_id: id, event_date: date, starts_at: `${date}T15:00:00Z`, title: 'Match', opponent, home_away, our_score: our, their_score: their,
  published_at: `${date}T18:00:00Z`, played: false, started: false, goals: 0, assists: 0, job: null, did_job: null,
  against_expectation: null, note: null, coach_name: null, ...over })
const MATCHES = [
  match('ev-lake', '2026-11-28', 'Lakeside Athletic', 'home', 3, 1, { played: true, started: true, goals: 1, assists: 1,
    job: 'Stay wide and take on your full-back.', did_job: 'yes', against_expectation: 'above',
    note: 'Best you have pressed all season. Next step: look up before you cross.', coach_name: 'Xabi Alonso' }),
  match('ev-mar', '2026-11-22', 'Marina United', 'away', 2, 2, { played: true, assists: 1, job: 'Hold the left.', did_job: 'partly', against_expectation: 'met' }),
  match('ev-har', '2026-11-14', 'Harbour Town', 'home', 2, 0, { played: true, job: 'Press their centre-backs.', did_job: 'yes', against_expectation: 'met' }),
  match('ev-palm', '2026-11-08', 'Palm City', 'away', 0, 1),
]
const NEXT = { id: 'ev-next', event_type: 'match', title: null, event_date: iso(4), start_time: '16:00:00', meet_time: '15:00:00',
  opponent: 'Palm City', home_away: 'away', venue: 'Palm City Sports Ground', status: 'scheduled', sequence: 1 }

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@matches730.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-matches730-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame', 'games']
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-730', coach_user_id: 'coach-730', age_group: 'U16', status: 'active', shirt_number: 19 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/game_for_family': [{ event_id: 'ev-palm', role: 'not_selected', squad_player_id: 'sq-730' },
      { event_id: 'ev-next', role: 'starter', squad_player_id: 'sq-730', changed_at: null, coach_name: 'Xabi Alonso' }],
    '/rest/v1/game_lineup_for_players': [{ event_id: 'ev-next', slot: 11, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-730', name: 'Lamine Yamal' }],
    '/rest/v1/game_review_for_family': [{ squad_player_id: 'sq-730', event_id: 'ev-lake', session_id: null, our_score: 3, their_score: 1,
      expectation: 'stretch', context: [], against_expectation: 'above', coach_name: 'Xabi Alonso' }],
    '/rest/v1/game_review_for_player': [{ note: 'Best you have pressed all season.', job: 'Stay wide and take on your full-back.', did_job: 'yes' }],
    '/rest/v1/rpc/matches_for_player': MATCHES,
    '/rest/v1/rpc/child_events': [NEXT],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [{
      squad_player_id: 'sq-730', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
      ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-01', position: 'Attacker', also_plays: [], roles: [],
      season_objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
      objectives: [
        { id: 'ob-scan', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: null,
          history: [{ due_on: '2026-10-01', status: 'some_progress' }, { due_on: '2026-11-01', status: 'on_track' }] },
        { id: 'ob-weak', slot: 2, title: 'Weak-foot passing', status: 'open', current: 'some_progress', supports: null,
          history: [{ due_on: '2026-11-01', status: 'some_progress' }] },
      ],
    }],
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
    // One match's plan copy is read with .maybeSingle().
    const event = url.searchParams.get('event_id')
    if (path === '/rest/v1/game_for_family' && event?.startsWith('eq.')) return json((rows[path] as { event_id: string }[]).filter(row => event === `eq.${row.event_id}`))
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
  await page.goto('/player/matches')
  return { unexpected, errors }
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: the next match, the month; a played match opens its pop-up`, async ({ page, context }, info) => {
    const { unexpected, errors } = await open(page, context, width, height)
    const next = page.getByRole('region', { name: 'Next match' })
    await expect(next.getByText(/^You're starting/)).toBeVisible({ timeout: 15_000 })
    await page.evaluate(() => document.fonts.ready)
    await expect(next.getByText('Last time')).toBeVisible()
    await expect(next.getByText('0–1')).toBeVisible()

    const lake = page.getByRole('link', { name: 'vs Lakeside Athletic, 3–1. Started, 1 goal, 1 assist. New' })
    expect(await lake.getByText('3–1').evaluate(el => getComputedStyle(el).fontFamily)).toContain('Big Shoulders')
    await expect(page.getByRole('link', { name: 'at Palm City, 0–1. Not in the squad' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: info.outputPath(`matches-look-on-${label}.png`), fullPage: true })

    await lake.click()
    await expect(page).toHaveURL(/\/player\/matches\/ev-lake$/)
    const pop = page.getByRole('dialog')
    await expect(pop.getByRole('region', { name: 'Score' })).toContainText('Crescent Park')
    await expect(pop.getByRole('region', { name: 'You started' })).toContainText('Goal')
    await expect(pop.getByText('Went beyond what we asked')).toBeVisible()
    await expect(pop.getByText('A big ask today. A solid job is a good game.')).toBeVisible()
    await expect(pop.getByRole('region', { name: 'Your objectives' }).getByRole('img', { name: /Scan before you receive: On track/ })).toBeAttached()
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`matches-look-popup-${label}.png`) })
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

}
