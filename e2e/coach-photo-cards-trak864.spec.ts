import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-864 (Coach look extras 3/4, Pen): the next match and the next training sit on Trak's own photo (stadium,
// training ground), their start in kit lettering, the words white on the darkened photo and the card's next step an
// orange button. Every word on the photo is measured against the brightest pixel behind it. A phone (390 × 844) and a
// laptop (1440 × 900), in English and Greek. Production build, synthetic intercepted backend.
const COACH = '98640000-0000-4000-8000-000000000001'
const DAY = 24 * 60 * 60_000
const ORANGE = 'rgb(255, 107, 53)'

function event(id: string, kind: 'match' | 'training', days: number, time: string, over: Record<string, unknown> = {}) {
  const date = new Date(Date.now() + days * DAY).toISOString().slice(0, 10)
  const startsAt = new Date(`${date}T${time}:00Z`)
  return { id, coach_user_id: COACH, squad: 'U16', title: kind === 'match' ? 'Match' : `Training ${id}`, event_type: kind, published: true,
    status: 'scheduled', starts_at: startsAt.toISOString(), ends_at: new Date(+startsAt + 90 * 60_000).toISOString(),
    event_date: date, start_time: `${time}:00`, venue: 'Harbour Ground', family_note: null, ...over }
}
const EVENTS = [
  event('m-next', 'match', 2, '11:00', { opponent: 'Harbour Town Academy', home_away: 'away' }),
  event('m-later', 'match', 4, '19:45', { opponent: 'Bay Rovers', home_away: 'home' }),
  event('t-next', 'training', 1, '17:30', { title: 'Pressing triggers', venue: 'Pitch 2' }),
  event('t-later', 'training', 3, '09:00', { title: 'Finishing in the box' }),
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e864.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => { if (!sessionStorage.getItem('e864')) { sessionStorage.setItem('e864', '1'); localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)) } },
    { access_token: token, refresh_token: 'synthetic-e864-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    // The photo arrives late, to show the card doesn't move when it does.
    if (url.hostname === '127.0.0.1' && url.pathname.startsWith('/events/')) { await new Promise(r => setTimeout(r, 800)); return route.continue() }
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Carlo Ancelotti' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-864', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/coach_calendar_events') {
      const kind = url.searchParams.get('event_type')?.replace(/^eq\./, '')
      const one = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json(EVENTS.filter(e => (!kind || e.event_type === kind) && (!one || e.id === one)))
    }
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

type Word = { text: string; color: string; size: number; weight: number; box: { x: number; y: number; w: number; h: number } }

/** Each word on the photo outside its buttons, where it sits in the card, and its colour and size. */
const wordsOnPhoto = (card: Locator) => card.evaluate(root => {
  const out: Word[] = []
  const at = root.getBoundingClientRect()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement!
    // TRAK-955: the heading is for screen readers only (sr-only), not a word on the photo.
    if (!node.textContent?.trim() || el.closest('button') || el.closest('[aria-hidden="true"]') || el.closest('.sr-only')) continue
    const range = document.createRange(); range.selectNodeContents(node)
    for (const r of Array.from(range.getClientRects())) {
      if (r.width < 1 || r.height < 1) continue
      const s = getComputedStyle(el)
      out.push({ text: node.textContent.trim(), color: s.color, size: parseFloat(s.fontSize), weight: Number(s.fontWeight),
        box: { x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height } })
    }
  }
  return out
})

/** The words' contrast with the brightest pixel behind each: the card is shot with its words see-through. */
async function contrasts(page: Page, card: Locator) {
  const words = await wordsOnPhoto(card)
  const style = await page.addStyleTag({ content: '[data-event-photo] * { color: transparent !important; text-shadow: none !important }' })
  const shot = (await card.screenshot()).toString('base64')
  await style.evaluate(el => el.remove())
  return page.evaluate(async ({ shot, words }) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const g = canvas.getContext('2d')!; g.drawImage(bitmap, 0, 0)
    const lum = (r: number, gg: number, b: number) => [r, gg, b].map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
    return words.map(word => {
      const { x, y, w, h } = word.box
      const data = g.getImageData(Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y)), Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))).data
      let brightest = 0
      for (let i = 0; i < data.length; i += 4) brightest = Math.max(brightest, lum(data[i], data[i + 1], data[i + 2]))
      const [r, gg, b] = word.color.match(/\d+/g)!.map(Number)
      const ink = lum(r, gg, b)
      const ratio = (Math.max(ink, brightest) + 0.05) / (Math.min(ink, brightest) + 0.05)
      const large = word.size >= 24 || (word.size >= 18.66 && word.weight >= 700)
      return { text: word.text, ratio: Math.round(ratio * 100) / 100, needs: large ? 3 : 4.5 }
    })
  }, { shot, words })
}

async function checkCard(page: Page, card: Locator, photo: string, label: string) {
  await expect(card).toHaveAttribute('data-event-photo')
  // TRAK-955 (avoid list): no label chip on the photo; the card's heading stays, for screen readers only.
  await expect(card.getByRole('heading', { level: 2 })).toHaveClass(/\bsr-only\b/)
  const img = card.locator('img').first()
  // Before the photo arrives and after: the card keeps its size.
  const before = await card.boundingBox()
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 5000 }).toBe(true)
  const after = await card.boundingBox()
  expect(Math.round(after!.height)).toBe(Math.round(before!.height))
  // Trak's own photo; a phone loads its smaller copy (72 KB for the stadium, not 226 KB).
  const src = await img.evaluate((el: HTMLImageElement) => el.currentSrc)
  expect(src).toMatch(new RegExp(`/events/${photo}(-phone)?\\.jpg$`))
  if (label === 'phone') expect(src).toContain(`/events/${photo}-phone.jpg`)
  // TRAK-933: a laptop's card is wider than the phone copy (720 px), so it loads the full photo.
  else expect(src).toContain(`/events/${photo}.jpg`)
  const time = card.locator('.font-kit')
  await expect(time).toHaveText(/^\d{2}:\d{2}$/)
  expect(await time.evaluate(el => getComputedStyle(el).fontFamily)).toMatch(/^"?Big Shoulders/)
  // The next step is the card's one orange button, with dark green words.
  await expect(card.getByRole('button').first()).toHaveCSS('background-color', ORANGE)
  await page.evaluate(() => document.fonts.ready)
  for (const word of await contrasts(page, card)) expect(word.ratio, `"${word.text}" on the photo`).toBeGreaterThanOrEqual(word.needs)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: the next match and the next training on their photo, every word readable`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)

    await page.goto('/coach/matches')
    const match = page.getByRole('region', { name: 'Next match' })
    await expect(match).toContainText('Harbour Town Academy')
    await checkCard(page, match, 'stadium', label)
    await match.screenshot({ path: info.outputPath(`864-match-${label}.png`) })

    await page.goto('/coach/training')
    const training = page.getByRole('region', { name: 'Next training' })
    await expect(training).toContainText('Pressing triggers')
    await checkCard(page, training, 'training-ground', label)
    await training.screenshot({ path: info.outputPath(`864-training-${label}.png`) })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('Greek, on a phone and a laptop: every word on the photos readable and whole', async ({ page, context }, info) => {
  const unexpected: string[] = []
  await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
  await backend(context, unexpected)
  for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/coach/matches')
    const match = page.getByRole('region', { name: 'Επόμενος αγώνας' })
    await expect(match).toContainText('Harbour Town Academy')
    await checkCard(page, match, 'stadium', label)
    // TRAK-874 (9l): the countdown's words are Greek too.
    for (const word of ['Ημέρες', 'Ώρες', 'Λεπτά', 'Δευτερόλεπτα']) await expect(match.getByRole('timer').getByText(word, { exact: true })).toBeAttached()
    await expect(match.getByText('Days', { exact: true })).toHaveCount(0)
    // Every box holding words shows them whole (inline words have no box of their own to overflow).
    const cut = await match.locator('*').evaluateAll(els => els.filter(el => getComputedStyle(el).display !== 'inline'
      && Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())
      && el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1).map(el => el.textContent))
    expect(cut).toEqual([])
    await match.screenshot({ path: info.outputPath(`864-match-el-${label}.png`) })
    await page.goto('/coach/training')
    const training = page.getByRole('region', { name: 'Επόμενη προπόνηση' })
    await checkCard(page, training, 'training-ground', label)
  }
  expect(unexpected).toEqual([])
})

// TRAK-874 (Imad, 17 Dec): a click anywhere on the card opens the match or the training, and its buttons keep their own
// job. Until the start, Arc's large countdown in white sits bottom right; on a phone it goes under the buttons, still on
// the right. The status is said once, beside the next step.
for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop'], [2560, 1440, 'big screen']] as const) {
  test(`${label}: the whole card opens its page, and the countdown sits bottom right`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    for (const [path, name, opens, more] of [['/coach/matches', 'Next match', '/coach/matches/m-next', /more actions$/],
      ['/coach/training', 'Next training', '/coach/training/t-next', 'Plan session more actions']] as const) {
      await page.goto(path)
      const card = page.getByRole('region', { name })
      const timer = card.getByRole('timer')
      await expect(timer).toBeVisible()
      await expect(timer).toHaveCSS('color', 'rgb(243, 246, 241)')
      await expect(card.getByText(/^(Started|Finished|Locked)$/)).toHaveCount(0)
      const box = async (locator: Locator) => (await locator.boundingBox())!
      const [whole, clock, row] = await Promise.all([box(card), box(timer), box(card.getByRole('button').first())])
      // Bottom right, inside the card's padding (20 px on a phone, 24 from 640 px).
      expect(whole.x + whole.width - (clock.x + clock.width)).toBeLessThanOrEqual(26)
      expect(whole.y + whole.height - (clock.y + clock.height)).toBeLessThanOrEqual(26)
      if (label === 'phone') expect(clock.y).toBeGreaterThanOrEqual(row.y + row.height)
      else expect(Math.abs((clock.y + clock.height) - (row.y + row.height))).toBeLessThanOrEqual(12)
      // TRAK-933, then Imad, 22 Dec ("way too zoomed in"): the photo is never cut to the card's shape. A phone shows it
      // whole across the top, in its own shape. Imad, 22 Dec, again ("too zoomed in"): from 640 px it is whole too, the
      // card's height in its own shape, on the right; only a card too narrow for it trims it, at 60% of the card.
      const img = card.locator('img').first()
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 5000 }).toBe(true)
      const photo = await box(img)
      const shape = await img.evaluate((el: HTMLImageElement) => el.naturalHeight / el.naturalWidth)
      if (label === 'phone') {
        expect(Math.abs(photo.height - photo.width * shape)).toBeLessThanOrEqual(1)
        expect(photo.height).toBeLessThanOrEqual(whole.height)
      } else {
        expect(Math.abs(photo.height - whole.height)).toBeLessThanOrEqual(1)
        expect(Math.abs(photo.x + photo.width - (whole.x + whole.width))).toBeLessThanOrEqual(1)
        expect(Math.abs(photo.width - Math.min(photo.height / shape, whole.width * 0.6))).toBeLessThanOrEqual(1)
      }
      await page.evaluate(() => document.fonts.ready)
      await card.screenshot({ path: info.outputPath(`874-${name.replace(' ', '-').toLowerCase()}-${width}.png`) })
      // A button does its own thing: its menu opens and the page stays.
      await card.getByRole('button', { name: more }).click()
      await expect(page.getByRole('menu')).toBeVisible()
      // An Escape pressed as the menu opens can be missed; press until it has closed.
      await expect(async () => {
        await page.keyboard.press('Escape')
        await expect(page.getByRole('menu')).toBeHidden({ timeout: 500 })
      }).toPass()
      expect(new URL(page.url()).pathname).toBe(path)
      // The photo's empty top right corner opens the match or the training.
      await card.click({ position: { x: whole.width - 30, y: 30 } })
      await expect.poll(() => new URL(page.url()).pathname).toBe(opens)
    }
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
