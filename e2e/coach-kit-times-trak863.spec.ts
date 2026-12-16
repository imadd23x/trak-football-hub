import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-863 (Coach look extras 2/4, Pen): a match or training to come shows its day, small, over its time in kit
// lettering (a shirt number's lettering, Big Shoulders), in a column of its own so the names beside it line up. A phone
// (390 × 844) and a laptop (1440 × 900), in English and Greek. Production build, synthetic intercepted backend.
const COACH = '98630000-0000-4000-8000-000000000001'
const DAY = 24 * 60 * 60_000

/** An event `days` from today at `time` (UTC), as the database keeps it. */
function event(id: string, kind: 'match' | 'training', days: number, time: string, over: Record<string, unknown> = {}) {
  const date = new Date(Date.now() + days * DAY).toISOString().slice(0, 10)
  const startsAt = new Date(`${date}T${time}:00Z`)
  return { id, coach_user_id: COACH, squad: 'U16', title: kind === 'match' ? 'Match' : `Training ${id}`, event_type: kind, published: true,
    status: 'scheduled', starts_at: startsAt.toISOString(), ends_at: new Date(+startsAt + 90 * 60_000).toISOString(),
    event_date: date, start_time: `${time}:00`, venue: 'Pitch 2', family_note: null, ...over }
}
const EVENTS = [
  event('m-soon', 'match', 2, '11:00', { opponent: 'Harbour Town Academy', home_away: 'away' }),
  event('m-later', 'match', 4, '19:45', { opponent: 'Bay Rovers', home_away: 'home' }),
  event('t-soon', 'training', 1, '17:30', { title: 'Pressing triggers' }),
  event('t-later', 'training', 3, '09:00', { title: 'Finishing in the box' }),
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e863.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => { if (!sessionStorage.getItem('e863')) { sessionStorage.setItem('e863', '1'); localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)) } },
    { access_token: token, refresh_token: 'synthetic-e863-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Carlo Ancelotti' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-863', coach_role: 'Head Coach', team: 'U16' }])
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

/** Each row's time (kit lettering), its day and its name, as they sit on the screen. */
async function rows(list: Locator) {
  await expect(list.getByRole('link').first()).toBeVisible()
  return list.getByRole('link').evaluateAll(links => links.map(link => {
    const time = link.querySelector('.font-kit') as HTMLElement
    const day = time.previousElementSibling as HTMLElement
    const name = time.parentElement!.nextElementSibling!.firstElementChild as HTMLElement
    return { time: time.textContent, font: getComputedStyle(time).fontFamily, dayWhole: day.scrollWidth <= day.clientWidth + 1,
      dayText: day.textContent, nameX: Math.round(name.getBoundingClientRect().left),
      nameWhole: name.scrollWidth <= name.clientWidth + 1 && name.scrollHeight <= name.clientHeight + 1 }
  }))
}
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function check(page: Page, list: Locator) {
  const shown = await rows(list)
  expect(shown.length).toBe(2)
  for (const row of shown) {
    expect(row.time).toMatch(/^\d{2}:\d{2}$/)
    expect(row.font).toMatch(/^"?Big Shoulders/)
    expect(row.dayWhole).toBe(true)
    // A long name wraps (as Pen draws it) rather than being cut off beside the new column.
    expect(row.nameWhole).toBe(true)
  }
  // Kit digits differ in width: the names still start in one line.
  expect(new Set(shown.map(row => row.nameX)).size).toBe(1)
  // The font itself arrived, not only its name in the style.
  expect(await page.evaluate(() => document.fonts.check('800 22px "Big Shoulders"', '0123456789'))).toBe(true)
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  return shown
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: matches and trainings to come show their day over a kit-lettered time, the names in line`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)

    await page.goto('/coach/matches')
    const matches = page.getByRole('region', { name: 'Upcoming matches' })
    await check(page, matches)
    await page.evaluate(() => document.fonts.ready)
    await matches.screenshot({ path: info.outputPath(`863-matches-${label}.png`) })

    await page.goto('/coach/training')
    const trainings = page.getByRole('region', { name: 'Upcoming trainings' }).first()
    await check(page, trainings)
    await trainings.screenshot({ path: info.outputPath(`863-training-${label}.png`) })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('Greek, on a phone: the day shows whole in its words, the time in kit lettering', async ({ page, context }, info) => {
  const unexpected: string[] = []
  await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
  await backend(context, unexpected)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/coach/matches')
  const matches = page.getByRole('region', { name: 'Επόμενοι αγώνες' })
  const shown = await check(page, matches)
  expect(shown[0].dayText).toMatch(/[α-ω]/i)
  await page.evaluate(() => document.fonts.ready)
  await matches.screenshot({ path: info.outputPath('863-matches-el-phone.png') })
  await page.goto('/coach/training')
  await check(page, page.getByRole('region', { name: 'Επόμενες προπονήσεις' }).first())
  expect(unexpected).toEqual([])
})
