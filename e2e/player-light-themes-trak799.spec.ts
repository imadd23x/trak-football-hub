import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-799 (Kostas, 12 Dec): Light gives Next-gen, Hellenic Olympic and Gold their own day colours, in a real browser on
// a phone (390×844) and a laptop (1440×900). Events: the theme's day ground, Can't make it a pale red pill. The event's
// pop-up: its photo keeps the theme's dark ground, so the white time reads. Production build, synthetic intercepted
// backend, the same as player-look-light-pine-trak762.spec.ts. Footballers' names.
const PLAYER = '97799000-0000-4000-8000-000000000001'
const ORIGIN = 'http://127.0.0.1:4189'
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const event = (id: string, days: number, title: string | null, over: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date: iso(days), start_time: '17:30:00', status: 'scheduled', sequence: 1, venue: 'Pitch 2', ...over })
const EVENTS = [
  event('ev-1', 1, 'Transition games'),
  event('ev-2', 2, null, { event_type: 'match', opponent: 'Palm City', home_away: 'away', start_time: '16:00:00', meet_time: '15:00:00', venue: 'Palm City Sports Ground' }),
  event('ev-3', 3, 'Crossing and finishing', { venue: 'Pitch 1' }),
  event('ev-4', 5, 'Small-sided games'),
  event('ev-5', 8, 'Team photo', { event_type: 'other', start_time: '11:00:00', venue: 'Clubhouse' }),
]

async function backend(context: BrowserContext, unexpected: string[], look: boolean) {
  const user = { id: PLAYER, email: 'player@light799.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-light799-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame', 'games', ...(look ? ['player_look'] : [])]
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-762', coach_user_id: 'coach-762', age_group: 'U16', status: 'active', shirt_number: 19 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/game_for_family': [{ event_id: 'ev-2', role: 'starter', squad_player_id: 'sq-762', changed_at: null, coach_name: 'Xabi Alonso' }],
    '/rest/v1/game_lineup_for_players': [{ event_id: 'ev-2', slot: 10, formation: '4-3-3', role: 'starter', squad_player_id: 'sq-762', name: 'Lamine Yamal' }],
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

async function open(page: Page, context: BrowserContext, width: number, height: number, theme: 'light' | 'dark', palette: string) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  // Sections grow with a spring as their reads answer, clipping while they move: still, for the pictures.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await backend(context, unexpected, true)
  await context.addInitScript(([t, p]) => { localStorage.setItem('trak.player-theme', t); localStorage.setItem('trak.player-palette', p) }, [theme, palette])
  await page.goto('/player/events')
  return { unexpected, errors }
}

const rgb = (hex: string) => `rgb(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`
// Each theme: its day ground, and the dark ground its match photo keeps.
const THEMES = [
  ['nextgen', 'Next-gen', { ground: '#F3F6FA', photo: '14 17 22' }],
  ['hellenic', 'Hellenic Olympic', { ground: '#ECF2F9', photo: '8 18 36' }],
  ['gold', 'Gold', { ground: '#FAF6ED', photo: '11 10 8' }],
] as const

for (const [palette, name, want] of THEMES) {
  for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
    test(`${name} Light, ${label}: Events and the event pop-up in the theme's day colours`, async ({ page, context }, info) => {
      const { unexpected, errors } = await open(page, context, width, height, 'light', palette)
      const coming = page.getByRole('region', { name: 'Coming up', exact: true })
      const training = coming.getByRole('article', { name: 'Transition games' })
      await expect(training).toBeVisible({ timeout: 15_000 })
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => [document.documentElement.className, document.documentElement.dataset.theme, document.documentElement.dataset.palette ?? null]))
        .toEqual([expect.stringContaining('trak-nextgen'), 'light', palette === 'nextgen' ? null : palette])
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(rgb(want.ground))
      const cant = training.getByRole('button', { name: "Can't make it" })
      expect(await cant.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]))
        .toEqual([rgb('#B91C1C'), rgb('#FBE4E4')])
      await page.screenshot({ path: info.outputPath(`events-${palette}-light-${label}.png`), fullPage: true })

      // The pop-up's photo keeps the theme's dark ground and the night ink.
      await training.getByRole('link').click()
      const photo = page.getByRole('dialog').locator('[data-event-photo]')
      await expect(photo).toBeVisible()
      expect(await photo.evaluate(el => getComputedStyle(el).getPropertyValue('--t-ground').trim())).toBe(want.photo)
      await page.screenshot({ path: info.outputPath(`popup-${palette}-light-${label}.png`) })
      expect(errors).toEqual([])
      expect(unexpected).toEqual([])
    })
  }
}

// TRAK-803: on Light, choosing another theme keeps Light, and every swatch shows its theme's day ground.
test('Profile on a phone: choosing Hellenic Olympic keeps Light; the swatches show light colours', async ({ page, context }, info) => {
  const { unexpected, errors } = await open(page, context, 390, 844, 'light', 'nextgen')
  await page.goto('/player/profile')
  const themes = page.getByRole('radiogroup', { name: 'Application theme' })
  await expect(themes).toBeVisible({ timeout: 15_000 })
  await themes.getByRole('radio', { name: /Hellenic Olympic/ }).click()
  await expect.poll(() => page.evaluate(() => [document.documentElement.dataset.palette, document.documentElement.dataset.theme])).toEqual(['hellenic', 'light'])
  await expect(page.getByRole('group', { name: 'Appearance' }).getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true')
  const grounds = await themes.locator('[data-swatch]').evaluateAll(els => els.map(el => getComputedStyle(el).backgroundColor))
  expect(grounds).toEqual([rgb('#EEF2EC'), rgb('#F3F6FA'), rgb('#ECF2F9'), rgb('#FAF6ED')])
  await themes.scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('profile-hellenic-light-phone.png'), fullPage: true })
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
