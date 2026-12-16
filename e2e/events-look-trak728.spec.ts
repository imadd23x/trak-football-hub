import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-728 (Player look 5/15, index TRAK-723): with player_frame on, Events is a fixture list, in a real
// browser on a phone (390×844) and a laptop (1440×900): Coming up day by day, each row's start in kit lettering with
// the times lined up, a match "at" the opponent with where you start, your answer on each row (Can't make it, or the
// reason and Undo); "In your calendar" at the foot. One column at both sizes (TRAK-752). TRAK-763: the week picker on top
// (This week, the key, today chosen), Coming up from tomorrow under it, and no month.
// Production build, synthetic intercepted backend. Footballers' names.
const PLAYER = '97728000-0000-4000-8000-000000000001'
const ORIGIN = 'http://127.0.0.1:4189'
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const event = (id: string, days: number, title: string | null, over: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date: iso(days), start_time: '17:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2', ...over })
const EVENTS = [
  event('ev-0', 0, 'Rondos', { start_time: '23:30:00' }),
  event('ev-1', 1, 'Transition games'),
  event('ev-2', 2, null, { event_type: 'match', opponent: 'Palm City', home_away: 'away', start_time: '16:00:00', meet_time: '15:00:00', venue: 'Palm City Sports Ground' }),
  event('ev-3', 3, 'Crossing and finishing', { venue: 'Pitch 1' }),
  event('ev-4', 5, 'Small-sided games'),
  event('ev-5', 8, 'Team photo', { event_type: 'other', start_time: '11:00:00', venue: 'Clubhouse' }),
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@events728.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-events728-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame', 'games']
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-728', coach_user_id: 'coach-728', age_group: 'U16', status: 'active', shirt_number: 19 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/game_for_family': [{ event_id: 'ev-2', role: 'starter', squad_player_id: 'sq-728', changed_at: null, coach_name: 'Xabi Alonso' }],
    '/rest/v1/game_lineup_for_players': [{ event_id: 'ev-2', slot: 10, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-728', name: 'Lamine Yamal' }],
    '/rest/v1/event_absences': [{ event_id: 'ev-4', reason: 'school' }],
    '/rest/v1/rpc/child_events': EVENTS,
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Trak Test Academy', logo_url: null }],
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    // The month's read asks for one event by id when it opens; a single row comes back as an object.
    if (path === '/rest/v1/rpc/child_events' && url.searchParams.get('id')) {
      return json(EVENTS.find(e => `eq.${e.id}` === url.searchParams.get('id')) ?? null)
    }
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
  await page.goto('/player/events')
  return { unexpected, errors }
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: the week picker, then a fixture list day by day with your answer on each row, In your calendar`, async ({ page, context }, info) => {
    const { unexpected, errors } = await open(page, context, width, height)
    const coming = page.getByRole('region', { name: 'Coming up', exact: true })
    const training = coming.getByRole('article', { name: 'Transition games' })
    await expect(training).toBeVisible({ timeout: 15_000 })
    await page.evaluate(() => document.fonts.ready)

    // The start in kit lettering; the times sit in a box of one width, so the titles line up.
    const time = training.getByText('17:30', { exact: true })
    expect(await time.evaluate(el => getComputedStyle(el).fontFamily)).toContain('Big Shoulders')
    const titles = await coming.getByRole('article').evaluateAll(rows => rows.map(row =>
      Math.round(row.querySelector('.font-medium')!.getBoundingClientRect().left)))
    expect(new Set(titles).size).toBe(1)

    // A match: at the opponent, away and the meeting time, and where you start.
    const match = coming.getByRole('article', { name: 'at Palm City' })
    await expect(match).toContainText('Away, meet 15:00')
    await expect(match.getByText("You're starting, forward")).toBeVisible()

    // The answers.
    await expect(training.getByText("You're going")).toBeVisible()
    await expect(training.getByRole('button', { name: "Can't make it" })).toBeVisible()
    const away = coming.getByRole('article', { name: 'Small-sided games' })
    await expect(away.getByText("You can't make it, school")).toBeVisible()
    await expect(away.getByRole('button', { name: 'Undo' })).toBeVisible()

    // TRAK-763: the week picker above Coming up at both sizes, with its key and today's event as a row; today's event
    // isn't in Coming up again. No month. The calendar row at the foot.
    const week = page.locator('section', { has: page.getByRole('heading', { name: 'This week' }) })
    await expect(week).toContainText('TrainingMatch')
    await expect(week.getByRole('article', { name: 'Rondos' })).toBeVisible()
    await expect(coming.getByRole('article', { name: 'Rondos' })).toHaveCount(0)
    const [w, c] = [await week.boundingBox(), await coming.boundingBox()]
    expect(c!.y).toBeGreaterThan(w!.y + w!.height - 1)
    expect(Math.round(c!.x)).toBe(Math.round(w!.x))
    await expect(page.getByRole('region', { name: 'Month', exact: true })).toHaveCount(0)
    const calendar = page.getByRole('link', { name: 'In your calendar' })
    await expect(calendar).toHaveAttribute('href', '/player/profile/calendar')
    expect((await calendar.boundingBox())!.y).toBeGreaterThan(c!.y + c!.height - 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: info.outputPath(`events-look-on-${label}.png`), fullPage: true })

    // A row opens its event's pop-up at its own link.
    await training.getByRole('link').click()
    await expect(page).toHaveURL(/\/player\/events\/ev-1$/)
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

}
