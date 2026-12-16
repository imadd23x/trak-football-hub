import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-724 (Player look 1/15, index TRAK-723; Imad, 4 Dec): the academy's player_look switch turns the player frame dark
// Pine, at a phone's size and a laptop's. The look sits on <html>, so a sheet opened from the frame is dark too. Switch
// off: today's look. Production build, synthetic intercepted backend.
// TRAK-856 (Imad, 14 Dec): a player who never chose starts on Light (light Pine); Dark chosen on the device stays Dark.
const PLAYER = '97724000-0000-4000-8000-000000000001'
const PINE_GROUND = 'rgb(20, 61, 48)'
const PINE = ['rgb(20, 61, 48)', 'rgb(28, 74, 59)', 'rgb(40, 89, 74)', 'rgb(14, 44, 34)']
// Light Pine (TRAK-762): the mist page, a white card, a chip.
const LIGHT_PINE_GROUND = 'rgb(238, 242, 236)'
const LIGHT_PINE = [LIGHT_PINE_GROUND, 'rgb(255, 255, 255)', 'rgb(227, 234, 228)']

async function backend(context: BrowserContext, features: string[], unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@look724.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-look724-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Synthetic Player' }])
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(false)
    // A player's switches (family_look, player_frame) are read through family_feature_on.
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Trak Test Academy', logo_url: null }])
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, width: number, height: number, features: string[], theme?: 'dark') {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  // Dark or Light as chosen in Profile on this device; nothing stored is a device that never chose.
  if (theme) await context.addInitScript(value => localStorage.setItem('trak.player-theme', value), theme)
  await backend(context, features, unexpected)
  await page.goto('/player/home')
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeAttached()
  return { unexpected, errors }
}

const look = (page: Page) => page.evaluate(() => ({
  pine: document.documentElement.classList.contains('trak-pine'),
  ground: getComputedStyle(document.body).backgroundColor,
}))
/** The first painted background from an element up: what a person sees behind its words. */
const paintedBehind = (page: Page, selector: string) => page.locator(selector).first().evaluate(node => {
  for (let el: Element | null = node; el; el = el.parentElement) {
    const bg = getComputedStyle(el).backgroundColor
    if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg
  }
  return ''
})

const FRAME = ['events', 'family_look', 'player_frame']

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`switch on, nothing chosen on the device: Home is light Pine, on a ${label}`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height, [...FRAME, 'player_look'])
    await expect.poll(() => look(page)).toEqual({ pine: true, ground: LIGHT_PINE_GROUND })
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light')
    expect(LIGHT_PINE).toContain(await paintedBehind(page, 'h1'))
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).fontFamily)).toBe('"Instrument Sans", Inter, system-ui, sans-serif')
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

  test(`switch on, Dark chosen on the device: Home is dark Pine, on a ${label}`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height, [...FRAME, 'player_look'], 'dark')
    await expect.poll(() => look(page)).toEqual({ pine: true, ground: PINE_GROUND })
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
    expect(PINE).toContain(await paintedBehind(page, 'h1'))
    // TRAK-725: the look's text font, from our own site, with Inter behind it for Greek.
    expect(await page.evaluate(async () => (await document.fonts.load("16px 'Instrument Sans'", 'a')).length)).toBeGreaterThan(0)
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).fontFamily)).toBe('"Instrument Sans", Inter, system-ui, sans-serif')
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

  test(`switch off: Home keeps today's look, on a ${label}`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, width, height, FRAME)
    await page.waitForTimeout(500)
    expect(await look(page)).toEqual({ pine: false, ground: 'rgb(255, 255, 255)' })
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('h1')!).fontFamily)).toBe('Inter, system-ui, sans-serif')
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

test('switch on, Dark chosen: a sheet opened from the frame is dark Pine too', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, 390, 844, [...FRAME, 'player_look'], 'dark')
  await page.getByRole('tablist', { name: 'Player' }).getByRole('tab', { name: 'More' }).click()
  const sheet = page.getByRole('dialog', { name: 'More' })
  await expect(sheet.getByRole('link', { name: 'Stats' })).toBeVisible()
  expect(PINE).toContain(await paintedBehind(page, '[role="dialog"] a'))
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
