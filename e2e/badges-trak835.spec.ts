import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-835 (IDP 25/27, index TRAK-810): in a real browser on a phone (390 × 844) and a laptop (1280 × 800), with the
// player look and the badges switch on: a badge earned since the player last looked waits on Home as "New badge" until
// it's opened, and its opening is saved on the account; My card has how many of all, Next up and every badge by set,
// each opening its sheet. The first time badges show, what's already earned is just there. Kick-off opens over Home once the
// questions on joining are sent (TRAK-1047). Switch off: no badges anywhere, no count read. Production build, synthetic intercepted backend. Test people
// are footballers. TRAK-887: each badge is a premium pin (WebGL): still fronts in lists, turning on the sheet and after
// sending, still where motion is reduced, and the flat artwork with its CSS turn where there's no WebGL.
const PLAYER = '97835000-0000-4000-8000-000000000001'
const SEEN = `trak:badges-seen:${PLAYER}`
const ZERO = Object.fromEntries(['about', 'task1', 'apps', 'starts', 'goals', 'assists', 'hat', 'above', 'homeaway', 'tr', 'fullmonth', 'ever',
  'met', 'hw', 'hwweek', 'hwall', 'looks', 'early', 'picks', 'always', 'bday', 'opener', 'moved', 'pos', 'moct', 'mnov', 'mdec'].map(k => [k, 0]))
// Earned: Kick-off, First match, First goal. Next up: 10 trainings (9 of 10), October (2 of 3), 5 starts (3 of 5).
const COUNTS = { ...ZERO, apps: 4, starts: 3, goals: 1, tr: 9, moct: 2, met_objectives: [] }

type Seen = { badges: boolean; joining?: boolean; seen?: Record<string, number> }

async function backend(context: BrowserContext, unexpected: string[], { badges, joining, seen }: Seen) {
  const user = { id: PLAYER, email: 'player@badges835.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, key, marks]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (marks && !sessionStorage.getItem('seeded')) { localStorage.setItem(key as string, JSON.stringify(marks)); sessionStorage.setItem('seeded', '1') }
  }, [{ access_token: token, refresh_token: 'synthetic-badges835-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, SEEN, seen ?? null] as const)
  const calls = { counts: 0, sent: 0, more: {} as Record<string, number>, saved: [] as { mark_key: string; value: Record<string, number> }[] }
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-835', coach_user_id: 'coach-835', age_group: 'U16', position: 'Midfielder', status: 'active', shirt_number: 19,
      get player_reflections() { return joining && !calls.sent ? [] : [{ report_day: null }] } }],
    '/rest/v1/player_details': { shirt_number: null },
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
    if (path === '/rest/v1/rpc/family_feature_on') {
      return json(['events', 'family_look', 'player_frame', 'idp', ...(badges ? ['badges'] : [])].includes(req.postDataJSON()?.p_feature))
    }
    if (path === '/rest/v1/rpc/my_badge_counts') { calls.counts++; return json(badges ? { ...COUNTS, about: calls.sent, ...calls.more } : null) }
    if (path === '/rest/v1/rpc/send_reflection') { calls.sent++; return json('r-1047') }
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') {
      if (req.method() === 'GET') return json([])
      calls.saved.push(...[req.postDataJSON()].flat())
      return route.fulfill({ status: 201, body: '' })
    }
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return calls
}

async function expectPinLoaded(pin: Locator) {
  await expect.poll(() => pin.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const seenHere = (page: Page) => page.evaluate(key => Object.keys(JSON.parse(localStorage.getItem(key) ?? '{}')).sort(), SEEN)

for (const [width, height, name] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${name}: a new badge waits on Home until it's opened; My card has Next up and every badge`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const calls = await backend(context, unexpected, { badges: true, seen: { kickoff: 1, debut: 1 } })
    await page.goto('/player/home')
    const home = page.getByRole('region', { name: 'Badges' })
    const fresh = home.getByRole('button', { name: /New badge\s*First goal/ })
    await expect(fresh).toBeVisible({ timeout: 15_000 })
    await expectPinLoaded(fresh.locator('img').first())
    await expect(fresh.locator('[data-pin]')).toHaveAttribute('data-pin', 'still')
    await home.scrollIntoViewIfNeeded()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak835-home-${name}.png` })
    await fresh.click()
    const sheet = page.getByRole('dialog', { name: 'Matches' })
    await expect(sheet).toContainText('First goal')
    await expect(sheet).toContainText('Score your first goal.')
    await expect(sheet).not.toContainText('Earned') // TRAK-960: the lit badge says it; no "● Earned" line
    const earnedPin = sheet.locator('[data-pin]')
    await expect(earnedPin).toHaveAttribute('data-pin', 'turning')
    await expect(earnedPin).not.toHaveCSS('filter', /grayscale/)
    await page.waitForTimeout(1000)
    await page.screenshot({ path: `test-results/trak835-sheet-${name}.png` })
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    // Opened: no longer new, the last four earned and how many instead; saved here and on the account.
    await expect(fresh).toHaveCount(0)
    await expect(home.getByRole('link', { name: 'Badges, 3 of 52' })).toBeVisible()
    expect(await seenHere(page)).toEqual(['debut', 'goal1', 'kickoff'])
    await expect.poll(() => calls.saved.filter(row => row.mark_key === SEEN).pop()?.value.goal1).toBeGreaterThan(1)
    await page.reload()
    await expect(page.getByRole('region', { name: 'Badges' }).getByRole('link', { name: 'Badges, 3 of 52' })).toBeVisible({ timeout: 15_000 })

    await page.goto('/player/card')
    const card = page.getByRole('region', { name: 'Badges' })
    await expect(card).toContainText('3 of 52', { timeout: 15_000 })
    const next = card.getByRole('heading', { name: 'Next up' }).locator('..')
    await expect(next.getByRole('button')).toHaveText([/10 trainings\s*9 of 10/, /October\s*2 of 3/, /5 starts\s*3 of 5/])
    for (const set of ['Getting started', 'Matches', 'Training', 'Objectives', 'Homework', 'Play It Right', 'Self-reflection', 'Moments', 'Monthly challenges']) {
      await expect(card.getByRole('heading', { name: set, level: 3 })).toBeVisible()
    }
    await expect(card.getByRole('button', { name: 'Kick-off, Earned' })).toBeVisible()
    await expect(card.getByRole('button', { name: /^Hat-trick$/ })).toBeVisible()
    const sources = await card.getByRole('button').locator('[data-pin] > img:first-child').evaluateAll(async (pins: HTMLImageElement[]) => {
      const urls = [...new Set(pins.map(pin => pin.src))]
      await Promise.all(urls.map(async src => {
        const image = new Image()
        image.src = src
        await image.decode()
      }))
      return urls
    })
    expect(sources).toHaveLength(52)
    const monthly = card.getByRole('heading', { name: 'Monthly challenges' }).locator('..')
    await expect(monthly.getByRole('button')).toHaveText([/^October/, /^November/, /^December/])
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // TRAK-887: every pin is drawn, not only those scrolled into view.
    await expect.poll(() => card.locator('[data-pin="drawing"]').count(), { timeout: 10_000 }).toBe(0)
    await expect(card.locator('[data-pin="still"]')).toHaveCount(55)
    await card.scrollIntoViewIfNeeded()
    await page.screenshot({ path: `test-results/trak835-card-${name}.png`, fullPage: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await card.getByRole('button', { name: /^25 matches/ }).click()
    const matches = page.getByRole('dialog', { name: 'Matches' })
    await expect(matches).toContainText('Play 25 matches.')
    await expect(matches).toContainText('4 of 25')
    await expect(matches).not.toContainText('Earned')
    const unearnedPin = matches.locator('[data-pin]')
    await expect(unearnedPin).toHaveAttribute('data-pin', 'still')
    await expect(unearnedPin).toHaveCSS('filter', 'grayscale(1)')
    await expect(unearnedPin.locator('canvas')).toHaveCount(0)
    expect(calls.counts).toBeGreaterThan(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('a badge looked up before it is earned is still new once it is', async ({ page, context }) => {
  const calls = await backend(context, [], { badges: true, seen: { kickoff: 1, debut: 1, goal1: 1 } })
  await page.goto('/player/card')
  await page.getByRole('region', { name: 'Badges' }).getByRole('button', { name: /^10 trainings/ }).first().click({ timeout: 15_000 })
  await expect(page.getByRole('dialog', { name: 'Training' })).toContainText('9 of 10')
  calls.more = { tr: 10 }
  await page.goto('/player/home')
  await page.getByRole('region', { name: 'Badges' }).getByRole('button', { name: /New badge\s*10 trainings/ }).click({ timeout: 15_000 })
  await expect.poll(() => seenHere(page)).toEqual(['debut', 'goal1', 'kickoff', 'train10'])
})

test('the first time badges show, what is already earned is just there', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected, { badges: true })
  await page.goto('/player/home')
  const home = page.getByRole('region', { name: 'Badges' })
  await expect(home.getByRole('link', { name: 'Badges, 3 of 52' })).toBeVisible({ timeout: 15_000 })
  await expect(home.getByText('New badge')).toHaveCount(0)
  await expect.poll(() => seenHere(page)).toEqual(['debut', 'goal1', 'kickoff'])
  expect(unexpected).toEqual([])
})

/** The three questions on joining, answered and sent. */
async function sendAnswers(page: Page) {
  await page.goto('/player/home/self-reflection?joining')
  const next = () => page.getByRole('button', { name: 'Continue' }).click()
  await page.locator('label').getByText('Long passing', { exact: true }).click({ timeout: 15_000 })
  await next()
  await page.locator('label').getByText('Reading the game', { exact: true }).click()
  await next()
  await page.getByRole('radio', { name: 'Scan before receiving' }).click()
  await next()
  await next() // its match moment (TRAK-1048), left unanswered
  await page.getByRole('button', { name: 'Send to your coach' }).click()
}

// TRAK-1047: the first badge comes after sending, over Home, once; then Home says the answers were sent, on that visit only,
// and the badge that sending earns is the new one.
for (const [width, height, device] of [[390, 664, 'phone'], [320, 568, 'small phone'], [1280, 800, 'laptop']] as const) {
  test(`${device}: Kick-off opens over Home once the answers are sent, and only then`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const calls = await backend(context, unexpected, { badges: true, joining: true })
    await sendAnswers(page)
    const dialog = page.getByRole('dialog', { name: 'Setup complete' })
    await expect(dialog).toBeVisible()
    await expect(page).toHaveURL(/\/player\/home$/)
    await expect(dialog.getByText('You earned your first badge')).toBeVisible()
    await expect(dialog.getByText('Kick-off', { exact: true })).toBeVisible()
    await expect(dialog.getByText('You’re all set, Lamine.')).toBeVisible()
    const image = dialog.locator('img[src*="kickoff"]')
    await expectPinLoaded(image)
    const pin = image.locator('..')
    await expect(pin).toHaveAttribute('data-pin', 'turning')
    await page.waitForTimeout(1000)
    // All of it in view, with nothing to scroll.
    await expect(dialog.getByRole('button', { name: 'Go to Home' })).toBeInViewport({ ratio: 1 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak1047-badge-${device}.png` })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(pin).toHaveAttribute('data-pin', 'still')
    await expect(pin.locator('canvas')).toHaveCount(0)

    await dialog.getByRole('button', { name: 'Go to Home' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    const sent = page.getByText('Answers sent to your coach')
    await expect(sent).toBeInViewport({ ratio: 1 })
    await expect(sent).toBeFocused()
    await expect(page.getByRole('region', { name: 'Badges' }).getByRole('button')).toHaveText([/New badge\s*In your words/])
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak1047-home-${device}.png` })
    expect(calls.sent).toBe(1)

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Your season' })).toBeVisible({ timeout: 15_000 })
    await expect(sent).toHaveCount(0)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('switch off: no badges on Home, My card or after sending, and no count read', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  const calls = await backend(context, unexpected, { badges: false, joining: true })
  await page.goto('/player/home')
  await expect(page).toHaveURL(/self-reflection\?joining&welcome/, { timeout: 15_000 })
  await expect(page.getByRole('heading', { name: /^Welcome to Crescent Park U16/ })).toBeVisible()
  await page.goto('/player/card')
  await expect(page.getByRole('heading', { name: 'Badges' })).toHaveCount(0)
  // Sent, it's straight to Home.
  await sendAnswers(page)
  await expect(page.getByText('Answers sent to your coach')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Working on' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Badges' })).toHaveCount(0)
  expect(calls.counts).toBe(0)
  expect(unexpected).toEqual([])
})

// TRAK-887: the sheet's pin really turns (its frames change, and it's a drawn pin, not an empty box); Home's new badge is
// a still front drawn at its size.
test('the premium pin turns on the sheet and stands still on Home', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected, { badges: true, seen: { kickoff: 1, debut: 1 } })
  await page.goto('/player/home')
  const fresh = page.getByRole('region', { name: 'Badges' }).getByRole('button', { name: /New badge\s*First goal/ })
  await expect(fresh.locator('[data-pin]')).toHaveAttribute('data-pin', 'still', { timeout: 15_000 })
  const front = fresh.locator('[data-pin] > img').nth(1)
  await expect(front).toHaveAttribute('src', /^blob:/)
  await expectPinLoaded(front)
  expect(await front.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(56)
  await fresh.click()
  const turning = page.getByRole('dialog', { name: 'Matches' }).locator('[data-pin="turning"] canvas')
  await expect(turning).toBeVisible()
  const frame = () => turning.evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let covered = 0
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) covered++
    return { picture: canvas.toDataURL(), covered: covered / (pixels.length / 4) }
  })
  await page.waitForTimeout(500)
  const first = await frame()
  expect(first.covered).toBeGreaterThan(0.3)
  // The front holds for about 3 seconds, then the pin turns.
  await page.waitForTimeout(4500)
  const later = await frame()
  expect(later.picture).not.toBe(first.picture)
  expect(later.covered).not.toBeCloseTo(first.covered, 2)
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

test('no WebGL: the flat artwork turns as it did before', async ({ page, context }) => {
  const unexpected: string[] = []
  await context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind === 'webgl' ? null : (original as (...args: unknown[]) => unknown).call(this, kind, ...rest)
    } as typeof original
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected, { badges: true, joining: true })
  await sendAnswers(page)
  const image = page.getByRole('dialog', { name: 'Setup complete' }).locator('img[src*="kickoff"]')
  await expectPinLoaded(image)
  const pin = image.locator('..')
  await expect(pin).toHaveAttribute('data-pin', 'flat')
  await expect(image).toBeVisible()
  await expect(pin).toHaveCSS('animation-name', 'badge-turn')
  await expect(pin.locator('span')).toHaveCSS('animation-name', 'badge-sheen')
  await expect(pin.locator('canvas')).toHaveCount(0)
  expect(unexpected).toEqual([])
})
