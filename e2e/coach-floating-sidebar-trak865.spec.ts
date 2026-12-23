import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-865 (Coach look extras 4/4, Pen): a coach's laptop sidebar floats, a white panel 16 px in from the window's
// edges and 8 px from the mist-green page, so the page starts at 272 px (92 px folded; 248 px wide open, TRAK-873). The top bar keeps its 64 px
// and centres its row level with the club's name. A small laptop or a tablet on its side (1,024), a laptop (1,440) and
// a 2,560 px monitor, in English and Greek. Production build, synthetic intercepted backend.
const COACH = '98650000-0000-4000-8000-000000000001'
const DAY = 24 * 60 * 60_000

// Matches and trainings to come and gone, with long names, so the lists and cards have rows to fit.
function event(id: string, kind: 'match' | 'training' | 'other', days: number, time: string, over: Record<string, unknown> = {}) {
  const date = new Date(Date.now() + days * DAY).toISOString().slice(0, 10)
  const startsAt = new Date(`${date}T${time}:00Z`)
  return { id, coach_user_id: COACH, squad: 'U16', title: kind === 'match' ? 'Match' : `Training ${id}`, event_type: kind, published: true,
    status: 'scheduled', starts_at: startsAt.toISOString(), ends_at: new Date(+startsAt + 90 * 60_000).toISOString(),
    event_date: date, start_time: `${time}:00`, venue: 'Harbour Ground', family_note: null, ...over }
}
const on = (date: string) => ({ event_date: date, start_time: '18:00:00', starts_at: `${date}T18:00:00Z`, ends_at: `${date}T19:30:00Z` })
const EVENTS = [
  event('m-next', 'match', 2, '11:00', { opponent: 'Harbour Town Football Academy', home_away: 'away' }),
  event('m-later', 'match', 4, '19:45', { opponent: 'Bay Rovers', home_away: 'home' }),
  event('m-past', 'match', -5, '10:00', { opponent: 'Coral Bay Athletic', home_away: 'home' }),
  event('t-next', 'training', 1, '17:30', { title: 'Pressing triggers and the first defender', venue: 'Pitch 2' }),
  event('t-later', 'training', 3, '09:00', { title: 'Finishing in the box' }),
  event('t-past', 'training', -2, '17:30', { title: 'Rondos' }),
  // About the longest days a row writes: "Wed 26 May" in English, "Παρ 26 Μαρ" in Greek.
  event('m-long', 'match', 0, '18:00', { ...on('2027-05-26'), opponent: 'Palm City', home_away: 'home' }),
  event('t-long', 'training', 0, '18:00', { ...on('2027-03-26'), title: 'Small-sided games' }),
  event('e-other', 'other', 6, '18:30', { title: 'Parents evening before the summer tournament' }),
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e865.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => { if (!sessionStorage.getItem('e865')) { sessionStorage.setItem('e865', '1'); localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)) } },
    { access_token: token, refresh_token: 'synthetic-e865-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Xabi Alonso' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-865', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    // Every switch on: the longest menu (Matches, Training, Announcements, Tasks).
    if (path === '/rest/v1/rpc/feature_on') return json(true)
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

/** The panel, the page's start, the club's and the top bar's row, the colours, and any word cut in the sidebar or top bar. */
const frame = (page: Page) => page.evaluate(() => {
  const sidebar = document.querySelector<HTMLElement>('[id$="-sidebar"]')!
  const bar = document.querySelector('[aria-controls$="-sidebar"]')!.closest('header')!
  const middle = (el: Element) => { const r = el.getBoundingClientRect(); return Math.round(r.top + r.height / 2) }
  const r = sidebar.getBoundingClientRect()
  const cut: string[] = []
  for (const root of [sidebar, bar]) for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (![...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())) continue
    if (getComputedStyle(el).display === 'inline' || el.clientWidth <= 1) continue
    if (el.scrollWidth > el.clientWidth + 1) cut.push(el.textContent!.trim())
  }
  return {
    panel: [r.x, r.y, r.width, r.height].map(Math.round),
    radius: getComputedStyle(sidebar).borderRadius,
    railW: getComputedStyle(document.documentElement).getPropertyValue('--rail-w').trim(),
    club: middle(sidebar.firstElementChild!), trail: middle(bar.querySelector('nav')!),
    barHeight: Math.round(bar.getBoundingClientRect().height), barLine: getComputedStyle(bar).borderBottomWidth,
    panelColour: getComputedStyle(sidebar).backgroundColor, pageColour: getComputedStyle(document.body).backgroundColor,
    cut, sideways: document.documentElement.scrollWidth - window.innerWidth,
  }
})

for (const language of ['en', 'el'] as const) {
  for (const [width, height] of [[1024, 768], [1440, 900], [2560, 1440]] as const) {
    test(`${language === 'el' ? 'Greek' : 'English'} at ${width} px: the sidebar floats beside the page, nothing cut`, async ({ page, context }, info) => {
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
      await page.setViewportSize({ width, height })
      await backend(context, unexpected)
      await page.goto('/coach/home')
      const rows = page.locator('[id$="-sidebar"] nav').getByRole('button')
      await expect(rows).toHaveCount(8) // Home, Events, Squad, Matches, Training, Announcements, Tasks; Settings
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(500) // let the sidebar's spring settle

      const open = await frame(page)
      expect(open.panel).toEqual([16, 16, 248, height - 32])
      expect(open.radius).toBe('16px')
      expect(open.railW).toBe('272px')
      expect(open.panelColour).toBe('rgb(255, 255, 255)')
      expect(open.pageColour).toBe('rgb(238, 242, 236)')
      expect([open.barHeight, open.barLine]).toEqual([64, '0px'])
      expect(Math.abs(open.club - open.trail)).toBeLessThanOrEqual(1)
      expect(open.cut).toEqual([])
      expect(open.sideways).toBeLessThanOrEqual(0)
      if (width === 1440) await page.screenshot({ path: info.outputPath(`coach-home-${language}-1440.png`) })

      // Folded to the icon rail, it still floats: 68 px, and the page starts 24 px further right.
      await page.locator('[aria-controls$="-sidebar"]').click()
      await expect.poll(async () => (await frame(page)).panel).toEqual([16, 16, 68, height - 32])
      const folded = await frame(page)
      expect(folded.railW).toBe('92px')
      expect(folded.sideways).toBeLessThanOrEqual(0)

      expect(unexpected).toEqual([])
      expect(errors).toEqual([])
    })
  }
}

// TRAK-873 (Imad, 17 Dec): every coach page is one width, up to 1,440 px of content (1,504 px with its 32 px sides),
// centred beside the sidebar; at 1,024 px it fits in the 752 px beside it. TRAK-865's 720 px column is gone.
const ONE_COLUMN_PAGES = [
  ['Home', '/coach/home'], ['Events', '/coach/schedule'], ['Matches', '/coach/matches'], ['Past matches', '/coach/matches/past'],
  ['Training', '/coach/training'], ['Past trainings', '/coach/training/past'], ['Drills', '/coach/training/drills'],
  ['Announcements', '/coach/announcements'], ['Tasks', '/coach/tasks'], ['Settings', '/settings'],
  // Part 3: a match's, a training's and an event's own page, under each tab that is one column.
  ['A match', '/coach/matches/m-next'], ['Evaluation before full time', '/coach/matches/m-next?tab=evaluation'],
  ['A training', '/coach/training/t-next'], ['Training plan', '/coach/training/t-next?tab=plan'],
  ['After training', '/coach/training/t-past?tab=after'], ['Pitch view', '/coach/training/t-next/view'],
  ['An event', '/coach/events/e-other'],
] as const

/** The page's column (the one column is a wide one too), and any word cut in it: a box narrower than its words, an
 *  ellipsis included, not counting a row that scrolls. */
const column = (page: Page) => page.evaluate(() => {
  const all = document.querySelectorAll<HTMLElement>('.trak-wide')
  if (all.length !== 1) return null
  const col = all[0]
  const r = col.getBoundingClientRect(), cut: string[] = []
  for (const el of col.querySelectorAll<HTMLElement>('*')) {
    if (![...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())) continue
    const style = getComputedStyle(el)
    if (style.display === 'inline' || el.clientWidth <= 1 || ['auto', 'scroll'].includes(style.overflowX)) continue
    // The header folded on scroll shortens its title on purpose: the whole name stays in the trail above it.
    if (el.closest('[class*="_compact_"]')) continue
    if (el.scrollWidth > el.clientWidth + 1) cut.push(el.textContent!.trim().slice(0, 40))
  }
  return { one: col.classList.contains('trak-one'), x: Math.round(r.x), width: Math.round(r.width), cut,
    sideways: document.documentElement.scrollWidth - window.innerWidth }
})

for (const language of ['en', 'el'] as const) {
  for (const [width, height] of [[1024, 768], [1440, 900], [2560, 1440]] as const) {
    test(`${language === 'el' ? 'Greek' : 'English'} at ${width} px: the one-column pages take the one coach width, nothing cut`, async ({ page, context }, info) => {
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
      await page.setViewportSize({ width, height })
      await backend(context, unexpected)
      const wide = Math.min(1504, width - 272)
      const found: Record<string, unknown> = {}, wanted: Record<string, unknown> = {}
      for (const [name, path] of ONE_COLUMN_PAGES) {
        await page.goto(path)
        await expect(page.getByRole('heading').first()).toBeVisible()
        await expect(page.getByRole('status', { name: /^(Loading|Φόρτωση)/ })).toHaveCount(0)
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(300)
        const got = await column(page)
        found[name] = got && { one: got.one, x: got.x, width: got.width, cut: got.cut, sideways: got.sideways <= 0 }
        wanted[name] = { one: true, x: 272 + Math.round((width - 272 - wide) / 2), width: wide, cut: [], sideways: true }
        if (width === 1440) await page.screenshot({ path: info.outputPath(`${name.toLowerCase().replace(/ /g, '-')}-${language}-1440.png`), fullPage: true })
      }
      expect(found).toEqual(wanted)
      expect(unexpected).toEqual([])
      expect(errors).toEqual([])
    })
  }
}

// TRAK-873 (Imad, 17 Dec: "the line-ups in the game plan for matches is also wider than the other steps"): every step of
// a match's game plan and evaluation is the same width as the rest of the coach's pages.
const STEPS = [
  ['/coach/matches/m-next?tab=plan', [['Tactics', false], ['Line-up', false], ['Review & share', true]], /^(Next: (Line-up|Review)|Επόμενο: (Ενδεκάδα|Έλεγχος))/],
  ['/coach/matches/m-past?tab=evaluation', [['Result', false], ['Players', false], ['Publish', true]], /^(Next: (Player|Publish)|Επόμενο: (Αξιολόγηση|Δημοσίευση))/],
] as const

for (const language of ['en', 'el'] as const) {
  for (const [width, height] of [[1024, 768], [1440, 900], [2560, 1440]] as const) {
    test(`${language === 'el' ? 'Greek' : 'English'} at ${width} px: every step of a match is the one coach width`, async ({ page, context }, info) => {
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
      await page.setViewportSize({ width, height })
      await backend(context, unexpected)
      const box = () => { const w = Math.min(1504, width - 272); return { x: 272 + Math.round((width - 272 - w) / 2), width: w } }
      const found: Record<string, unknown> = {}, wanted: Record<string, unknown> = {}
      for (const [path, steps, next] of STEPS) {
        await page.goto(path)
        await expect(page.getByRole('heading').first()).toBeVisible()
        await expect(page.getByRole('status', { name: /^(Loading|Φόρτωση)/ })).toHaveCount(0)
        for (const [i, [name, one]] of steps.entries()) {
          if (i > 0) await page.getByRole('button', { name: next }).click()
          await page.evaluate(() => document.fonts.ready)
          await page.waitForTimeout(300)
          const got = await column(page)
          found[name] = got && { one: got.one, x: got.x, width: got.width, cut: got.cut, sideways: got.sideways <= 0 }
          wanted[name] = { one, ...box(), cut: [], sideways: true }
          if (width === 1440) await page.screenshot({ path: info.outputPath(`step-${name.toLowerCase().replace(/\W+/g, '-')}-${language}-1440.png`), fullPage: true })
        }
      }
      expect(found).toEqual(wanted)
      expect(unexpected).toEqual([])
      expect(errors).toEqual([])
    })
  }
}


// TRAK-975: on a laptop the title is in the pinned top row. A long one wraps there, nothing cut, and the row pins by its
// last 56 px: scrolled, the buttons and the compact title sit in that strip, under the top bar and over the tabs.
test('TRAK-975: at 1024 px a long match title wraps in the top row, which pins by its last line', async ({ page, context }, info) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1024, height: 768 })
  await backend(context, unexpected)
  await page.goto('/coach/matches/m-next?tab=plan')
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(500)
  const line = parseFloat(await title.evaluate(el => getComputedStyle(el).lineHeight))
  expect((await title.boundingBox())!.height).toBeGreaterThan(line * 1.5)
  expect((await column(page))!.cut).toEqual([])
  await page.screenshot({ path: info.outputPath('975-long-title-top-1024.png') })

  const review = page.getByRole('button', { name: 'Review & share', exact: true })
  const atTop = (await review.boundingBox())!
  await page.mouse.wheel(0, 600)
  await expect(page.getByRole('button', { name: /, back to top$/ })).toBeVisible()
  await page.waitForTimeout(500)
  const [pinned, tabs, compact] = await Promise.all([review, page.getByRole('tablist'), page.getByRole('button', { name: /, back to top$/ })].map(async el => (await el.boundingBox())!))
  expect(pinned.y).toBeGreaterThanOrEqual(64)
  expect(pinned.y + pinned.height).toBeLessThanOrEqual(tabs.y)
  expect(Math.abs(pinned.y + pinned.height / 2 - (compact.y + compact.height / 2))).toBeLessThan(8)
  // It went up with the title's first lines, then stopped.
  expect(pinned.y).toBeLessThan(atTop.y)
  await page.screenshot({ path: info.outputPath('975-long-title-scrolled-1024.png') })
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

// TRAK-865 part 3: each Logistics group opens inside its card: the fixture keeps three fifths, and
// Kit or Message open, the two cards stack.
for (const language of ['en', 'el'] as const) {
  for (const [width, height] of [[1024, 768], [1440, 900]] as const) {
    test(`${language === 'el' ? 'Greek' : 'English'} at ${width} px: every Logistics group opens inside its card`, async ({ page, context }) => {
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
      await page.setViewportSize({ width, height })
      await backend(context, unexpected)
      const found: Record<string, unknown> = {}, wanted: Record<string, unknown> = {}
      for (const path of ['/coach/training/t-next', '/coach/matches/m-next']) {
        for (let i = 0; i < 5; i++) {
          await page.goto(path)
          await expect(page.getByRole('status', { name: /^(Loading|Φόρτωση)/ })).toHaveCount(0)
          await page.locator('dl dd button').nth(i).click()
          await expect(page.getByRole('button', { name: /^(Save|Αποθήκευση)$/ })).toBeVisible()
          const got = await column(page)
          const out = await page.evaluate(() => [...document.querySelectorAll('dl')].flatMap(dl => {
            const r = dl.getBoundingClientRect()
            return [...dl.querySelectorAll('*')].filter(el => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1) })
              .map(el => `${el.tagName} ${(el.textContent ?? '').trim().slice(0, 30)}`)
          }))
          found[`${path} ${i}`] = { out, cut: got?.cut, sideways: (got?.sideways ?? 1) <= 0 }
          wanted[`${path} ${i}`] = { out: [], cut: [], sideways: true }
        }
      }
      expect(found).toEqual(wanted)
      expect(unexpected).toEqual([])
      expect(errors).toEqual([])
    })
  }
}
