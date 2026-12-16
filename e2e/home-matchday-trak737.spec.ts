import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-737 (Player look 14/15, index TRAK-723): with player_frame on, Home on a phone (390×844) on the
// two days that matter most. Matchday: "Today" and kick-off in kit lettering, "at" the opponent, where you start, Game
// plan and Directions (no Can't make it), the Meet and Kit rows, Your job with the coach's note; today's training under
// it, without the match. After a match: the score, the orange card with goals and assists, From Coach with "Coach's
// Evaluation is in" opening the match's pop-up, then the next match as an event row. The rule for which Home shows has
// its own unit test (home-day-trak737). Production build, synthetic intercepted backend. Footballers' names.
const PLAYER = '97737000-0000-4000-8000-000000000001'
// The academy's clock is this machine's, so "today" is the same day for the page and for these rows.
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const MATCH = { id: 'ev-match', event_type: 'match', title: null, event_date: iso(0), start_time: '23:45:00', status: 'scheduled', sequence: 1,
  opponent: 'Palm City', home_away: 'away', meet_time: '22:45:00', kit: 'Away, white', venue: 'Palm City Sports Ground' }
const TRAINING = { id: 'ev-train', event_type: 'training', title: 'Recovery', event_date: iso(0), start_time: '09:00:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2' }
const NEXT = { ...MATCH, id: 'ev-next', event_date: iso(4), start_time: '16:00:00', meet_time: '15:00:00', opponent: 'Riverside', home_away: 'home', kit: null, venue: null }
const PLAN = {
  squad_player_id: 'sq-737', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: ZONE, starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Right wing', also_plays: [], roles: [],
  season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
}
const PLAYED = { event_id: 'ev-played', event_date: iso(-1), starts_at: `${iso(-1)}T12:00:00Z`, title: 'Match', opponent: 'Lakeside Athletic',
  home_away: 'home', published_at: new Date(Date.now() - 3600_000).toISOString(), our_score: 3, their_score: 1, played: true, started: true,
  goals: 1, assists: 1, job: 'Stay wide and take on your full-back.', did_job: 'yes', against_expectation: 'met', note: null, coach_name: 'Xabi Alonso' }

async function backend(context: BrowserContext, unexpected: string[], over: Record<string, unknown>) {
  const user = { id: PLAYER, email: 'player@home737.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-home737-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-737', coach_user_id: 'coach-737', linked_player_id: PLAYER, age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 15, threshold: 18, own_choice: true },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
    ...over,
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
    // One match's plan copies are read with .maybeSingle().
    if ((path === '/rest/v1/game_for_family' || path === '/rest/v1/game_for_player') && url.searchParams.get('event_id')) {
      const match = ((rows[path] ?? []) as { event_id: string }[]).find(row => `eq.${row.event_id}` === url.searchParams.get('event_id'))
      return json(match ?? null)
    }
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 390, height: 844 }) })

test('Home on matchday, on a phone: Today and kick-off, Game plan and Directions, Meet and Kit, Your job', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await backend(context, unexpected, {
    '/rest/v1/rpc/child_events': [TRAINING, MATCH, NEXT],
    '/rest/v1/rpc/matches_for_player': [],
    '/rest/v1/game_for_family': [{ squad_player_id: 'sq-737', event_id: 'ev-match', role: 'starter', changed_at: null, coach_name: 'Xabi Alonso' }],
    '/rest/v1/game_for_player': [{ event_id: 'ev-match', goals: [], job: 'Stay wide and take on your full-back.', note: 'Their left-back is quick. Go inside him early.', changed_at: null }],
  })
  await page.goto('/player/home')

  const top = page.getByRole('region', { name: 'Matchday' })
  await expect(top).toBeVisible({ timeout: 15_000 })
  await expect(top.locator('img')).toHaveAttribute('src', '/events/stadium.jpg')
  await expect(top.getByText('Today', { exact: true })).toBeVisible()
  await expect(top.getByText('23:45', { exact: true })).toHaveCSS('font-family', /Big Shoulders/)
  await expect(top.getByText('at Palm City')).toBeVisible()
  await expect(top.getByText("You're starting")).toBeVisible()
  await expect(top.getByRole('link', { name: 'Game plan' })).toHaveAttribute('href', '/player/events/ev-match')
  await expect(top.getByRole('link', { name: 'Directions' })).toHaveAttribute('href', /google\.com\/maps.*Palm/)
  await expect(top.getByRole('button', { name: "Can't make it" })).toHaveCount(0)

  const facts = page.getByRole('list', { name: 'Event details' })
  await expect(facts.getByRole('listitem')).toHaveCount(2)
  await expect(facts.getByRole('listitem').nth(0)).toContainText('Meet22:45')
  await expect(facts.getByRole('listitem').nth(1)).toContainText('KitAway, white')
  const job = page.getByRole('region', { name: 'Your job' })
  await expect(job).toContainText('Stay wide and take on your full-back.')
  await expect(job).toContainText('Coach Xabi Alonso')
  await expect(job).toContainText('Their left-back is quick.')

  // Today's other event sits under it; the match isn't repeated there.
  const today = page.getByRole('region', { name: /^(Today|Tonight)$/ })
  await expect(today.getByRole('article', { name: 'Recovery' })).toBeVisible()
  await expect(today.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('region', { name: 'Next match' })).toHaveCount(0)

  await expect.poll(async () => {
    const boxes = await Promise.all([top, facts, job, today].map(part => part.boundingBox()))
    return boxes.every((box, i) => i === 0 || box!.y >= boxes[i - 1]!.y + boxes[i - 1]!.height)
  }).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

test("Home after a match, on a phone: the score, the orange card, Coach's Evaluation is in, then the next match", async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await backend(context, unexpected, {
    '/rest/v1/rpc/child_events': [NEXT],
    '/rest/v1/rpc/matches_for_player': [PLAYED],
  })
  await page.goto('/player/home')

  const score = page.getByRole('region', { name: 'Score' })
  await expect(score).toBeVisible({ timeout: 15_000 })
  await expect(score.getByText('3–1')).toHaveCSS('font-family', /Big Shoulders/)
  await expect(score).toContainText('Won')
  await expect(score).toContainText('Lakeside Athletic')
  await expect(score).toContainText('home')
  const you = page.getByRole('region', { name: 'You started' })
  await expect(you.locator('dd')).toHaveText(['1', '1'])
  await expect(you).not.toContainText('Player of the match')

  const from = page.getByRole('region', { name: /From Coach Xabi Alonso/ })
  await expect(from.getByLabel('1 waiting')).toHaveText('1')
  await expect(from).toContainText("Coach's Evaluation is in")
  await expect(from).toContainText('How you did against Lakeside Athletic')
  const open = from.getByRole('link', { name: "Open: Coach's Evaluation" })
  await expect(open).toHaveAttribute('href', '/player/matches/ev-played')

  const next = page.getByRole('region', { name: 'Next match' })
  await expect(next.getByRole('article')).toHaveCount(1)
  await expect(next.getByRole('article')).toContainText('Riverside')
  await expect(page.getByRole('region', { name: 'Matchday' })).toHaveCount(0)

  await expect.poll(async () => {
    const boxes = await Promise.all([score, you, from, next].map(part => part.boundingBox()))
    return boxes.every((box, i) => i === 0 || box!.y >= boxes[i - 1]!.y + boxes[i - 1]!.height)
  }).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

  await open.click()
  await expect(page).toHaveURL(/\/player\/matches\/ev-played$/)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})
