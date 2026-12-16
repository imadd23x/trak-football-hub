import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-729 (Player look 6/15, index TRAK-723): with player_frame on, a match opened from Events, in a
// real browser on a phone (390×844) and a laptop (1440×900): the top over the stadium photo (Match, Away, the day, the
// kick-off in kit lettering, "at" the opponent, "You're starting, forward"), the facts, Your job, the line-up with
// "You", Team instructions, and Can't make it across the foot. Production build,
// synthetic intercepted backend. Footballers' names.
const PLAYER = '97729000-0000-4000-8000-000000000001'
const ORIGIN = 'http://127.0.0.1:4189'
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const event = (id: string, days: number, title: string | null, over: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date: iso(days), start_time: '17:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2', ...over })
const EVENTS = [
  event('ev-1', 1, 'Transition games'),
  event('ev-2', 2, null, { event_type: 'match', opponent: 'Palm City', home_away: 'away', start_time: '16:00:00', meet_time: '15:00:00', venue: 'Palm City Sports Ground', kit: 'Away, white' }),
  event('ev-3', 3, 'Crossing and finishing', { venue: 'Pitch 1' }),
  event('ev-4', 5, 'Small-sided games'),
  event('ev-5', 8, 'Team photo', { event_type: 'other', start_time: '11:00:00', venue: 'Clubhouse' }),
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@events729.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-events729-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame', 'games']
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-729', coach_user_id: 'coach-729', age_group: 'U16', status: 'active', shirt_number: 19 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/game_for_family': [{ event_id: 'ev-2', role: 'starter', squad_player_id: 'sq-729', changed_at: null, coach_name: 'Xabi Alonso' }],
    '/rest/v1/game_for_player': { goals: [{ title: 'Win it back in five', looks_like: 'When we lose the ball, the nearest three press straight away.' }],
      job: 'Stay wide and take on your full-back. When we lose the ball, get back level with it.',
      note: 'Their left-back is quick. Go inside him early.', changed_at: null },
    '/rest/v1/game_lineup_for_players': [
      { event_id: 'ev-2', slot: 10, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-729', name: 'Lamine Yamal' },
      { event_id: 'ev-2', slot: 11, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-9', name: 'Erling Haaland' },
      { event_id: 'ev-2', slot: 9, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-7', name: 'Vinicius Junior' },
      { event_id: 'ev-2', slot: 6, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-6', name: 'Rodri Hernández' },
      { event_id: 'ev-2', slot: 7, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-8', name: 'Pedri González' },
      { event_id: 'ev-2', slot: 1, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-1', name: 'Unai Simón' },
      { event_id: 'ev-2', slot: null, formation: '4-3-3', role: 'bench', squad_player_id: 'sq-22', name: 'Jude Bellingham' },
    ],
    // No absences: the pop-up's answer is Can't make it (TRAK-728's spec covers the row's answers).
    '/rest/v1/event_absences': [],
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
  await page.getByRole('region', { name: 'Coming up', exact: true }).getByRole('link').nth(1).click()
  return { unexpected, errors }
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: a match from Events, the top over the stadium, the facts, your job, the line-up, the instructions`, async ({ page, context }, info) => {
    const { unexpected, errors } = await open(page, context, width, height)
    await expect(page).toHaveURL(/\/player\/events\/ev-2$/)
    const pop = page.getByRole('dialog')
    const top = pop.getByRole('region', { name: 'When' })
    await expect(top.getByText("You're starting, forward")).toBeVisible({ timeout: 15_000 })
    await page.evaluate(() => document.fonts.ready)
    await expect(top).toContainText('Match')
    await expect(top).toContainText('Away')
    await expect(top).toContainText(/, in 2 days/)
    await expect(top.getByText('at Palm City')).toBeVisible()
    const time = top.getByText('16:00', { exact: true })
    expect(await time.evaluate(el => getComputedStyle(el).fontFamily)).toContain('Big Shoulders')
    // The photo loads and fills the top, behind its fade.
    const photo = top.locator('img')
    await expect(photo).toHaveJSProperty('complete', true)
    expect(await photo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    expect(await photo.evaluate(img => (img as HTMLImageElement).currentSrc)).toMatch(/\/events\/stadium(-phone)?\.jpg$/)

    await expect(pop.getByRole('list', { name: 'Event details' })).toContainText('Away, white')
    await expect(pop.getByRole('region', { name: /Your job/ })).toContainText('Their left-back is quick.')
    const lineUp = pop.getByRole('region', { name: 'Line-up' })
    await expect(lineUp.getByText('You', { exact: true })).toBeVisible()
    await expect(lineUp.getByText('Erling')).toBeVisible()
    await expect(pop.getByRole('region', { name: 'Team instructions' })).toContainText('Win it back in five')
    const answer = pop.getByRole('button', { name: "Can't make it" })
    await expect(answer).toBeVisible()
    // Across the foot: as wide as the facts above it.
    const [a, f] = [await answer.boundingBox(), await pop.getByRole('list', { name: 'Event details' }).boundingBox()]
    expect(Math.abs(a!.width - f!.width)).toBeLessThan(2)
    await page.screenshot({ path: info.outputPath(`event-popup-look-on-${label}.png`) })
    await lineUp.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`event-popup-look-on-${label}-line-up.png`) })
    await answer.scrollIntoViewIfNeeded()
    await page.screenshot({ path: info.outputPath(`event-popup-look-on-${label}-foot.png`) })
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

}
