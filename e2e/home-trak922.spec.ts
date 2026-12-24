import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-922 (Coach reimagined 1/6): the coach's Home. The first open to-do is a pine block, the rest are rows, Add a to-do
// sits above the done ones, and a to-do ticked off drops to the bottom and comes back with the toast's Undo. Next 7 days
// is one list whose whole row opens the event. A phone (390), a laptop (1440) and a 27" screen (2560), and a Greek phone.
// Production build, synthetic backend.
const COACH = '99220000-0000-4000-8000-000000000001'
const at = (hours: number) => new Date(Date.now() + hours * 3_600_000)
const event = (id: string, type: string, title: string, start: Date, squad: string | null) => ({
  id, coach_user_id: COACH, squad, title, event_type: type, published: true, status: 'scheduled',
  starts_at: start.toISOString(), ends_at: null, event_date: start.toLocaleDateString('en-CA'), start_time: '18:00:00', end_time: null,
  meet_time: null, opponent: null, home_away: null, venue: null, kit: null, kit_snapshot: null, family_note: null, notes: null,
  series_id: null, training_themes: [], cancel_reason: null, competition: null,
})
// Each at least a day ahead: a later day on any clock.
const EVENTS = [event('ev-t1', 'training', 'Pressing', at(30), 'U16'), event('ev-o1', 'other', 'Team drinks', at(54), null),
  event('ev-t2', 'training', 'Finishing', at(78), 'U16')]
type Todo = { id: string; title: string; due_on: string; urgent: boolean; done_at: string | null; created_at: string; calendar_event_id: string | null }

async function backend(context: BrowserContext, unexpected: string[]) {
  const today = new Date().toLocaleDateString('en-CA'), made = at(-48).toISOString()
  const todos: Todo[] = [
    { id: 'td-1', title: 'Book the minibus', due_on: today, urgent: false, done_at: null, created_at: made, calendar_event_id: null },
    { id: 'td-2', title: 'Call the referee', due_on: today, urgent: false, done_at: null, created_at: made, calendar_event_id: null },
    // Done an hour ago, but never before today's midnight: a run just after midnight would hide it as yesterday's.
    { id: 'td-3', title: 'Order new bibs', due_on: today, urgent: false, done_at: new Date(Math.max(+at(-1), new Date().setHours(0, 0, 1, 0))).toISOString(), created_at: made, calendar_event_id: null },
  ]
  const user = { id: COACH, email: 'coach@e922.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e922-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Arsène Wenger' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-922', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/coach_calendar_events') return json(url.searchParams.get('id')?.startsWith('eq.')
      ? EVENTS.filter(row => `eq.${row.id}` === url.searchParams.get('id')) : EVENTS)
    if (path === '/rest/v1/training_plans' && req.method() === 'GET') return json([{ event_id: 'ev-t2' }])
    if (path === '/rest/v1/coach_todos' && req.method() === 'PATCH') {
      const todo = todos.find(row => `eq.${row.id}` === url.searchParams.get('id'))
      if (todo) Object.assign(todo, req.postDataJSON())
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/rest/v1/coach_todos') return json(todos)
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
/** The to-dos in order: the pine block, then each row of the list (Add a to-do is one). */
const order = (page: Page) => page.locator('[data-todo-first] h3, [data-todo-rest] > li').allInnerTexts()
const place = (texts: string[], words: string) => texts.findIndex(text => text.includes(words))

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop'], [2560, 1440, 'wide']] as const) {
  test(`${label}: the to-do in pine then rows, done ones last and back with Undo; a Next 7 days row opens its event`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/coach/home')

    // The To-do: one pine block; open ones, then Add a to-do, then the done one, shaded with its word.
    const todo = page.getByRole('region', { name: 'To-do' })
    await expect(todo.locator('[data-todo-first]')).toHaveCount(1)
    await expect(todo.getByText('Order new bibs')).toBeVisible()
    // Its one button is orange with pine words; a row's button is white with a line round it.
    await expect(todo.locator('[data-todo-first]').getByRole('button').first()).toHaveCSS('background-color', 'rgb(255, 107, 53)')
    await expect(todo.locator('[data-todo-first]').getByRole('button').first()).toHaveCSS('color', 'rgb(15, 46, 36)')
    const minibus = todo.locator('[data-todo-rest] > li').filter({ hasText: 'Book the minibus' }).getByRole('button', { name: 'Done', exact: true })
    await expect(minibus).toHaveCSS('background-color', 'rgb(255, 255, 255)')
    let texts = await order(page)
    const add = place(texts, 'Add a to-do')
    expect(place(texts, 'Call the referee')).toBeLessThan(add)
    expect(place(texts, 'Order new bibs')).toBeGreaterThan(add)
    const bibs = todo.locator('[data-todo-rest] > li').filter({ hasText: 'Order new bibs' })
    await expect(bibs.getByText('Done', { exact: true })).toBeVisible()
    await expect(bibs.getByRole('button', { name: 'Order new bibs: not done yet' })).toBeVisible()
    // No numbers on the left any more.
    await expect(todo.locator('[data-todo-rest] > li').first()).not.toContainText(/^\s*1\b/)
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`922-home-${label}.png`), fullPage: true })

    // Ticked off, it drops below Add a to-do; the toast's Undo brings it back up.
    const referee = todo.locator('[data-todo-first], [data-todo-rest] > li').filter({ hasText: 'Call the referee' })
    await referee.getByRole('button', { name: 'Done', exact: true }).click()
    await expect(page.getByText('Call the referee: done')).toBeVisible()
    await expect.poll(async () => place(await order(page), 'Call the referee') > place(await order(page), 'Add a to-do')).toBe(true)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect.poll(async () => place(await order(page), 'Call the referee') < place(await order(page), 'Add a to-do')).toBe(true)
    texts = await order(page)
    expect(place(texts, 'Order new bibs')).toBe(texts.length - 1)

    // Next 7 days: one list in time order; the planned training is Ready; the whole row is the link to its event.
    const week = page.getByRole('region', { name: 'Next 7 days' })
    const rows = week.getByRole('list').getByRole('link')
    await expect(rows).toHaveCount(3)
    await expect(rows.nth(0)).toContainText('Pressing')
    await expect(rows.nth(1)).toContainText('Team drinks')
    await expect(week.getByRole('article').nth(2)).toContainText('Ready')
    await expect(week.getByRole('button')).toHaveCount(0)
    await expect(week.getByRole('link', { name: 'All events' })).toHaveAttribute('href', '/coach/schedule')
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await week.scrollIntoViewIfNeeded()
    await week.screenshot({ path: info.outputPath(`922-week-${label}.png`) })
    await rows.nth(0).click()
    await expect(page).toHaveURL(/\/coach\/training\/ev-t1$/)

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('Greek, on a phone: the same order, the words whole, nothing sideways', async ({ page, context }, info) => {
  const unexpected: string[] = []
  await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected)
  await page.goto('/coach/home')
  const todo = page.getByRole('region', { name: 'Εκκρεμότητες' })
  await expect(todo.locator('[data-todo-first]')).toHaveCount(1)
  await expect(todo.getByText('Order new bibs')).toBeVisible()
  const bibs = todo.locator('[data-todo-rest] > li').filter({ hasText: 'Order new bibs' })
  await expect(bibs.getByText('Έγινε', { exact: true })).toBeVisible()
  const week = page.getByRole('region', { name: 'Επόμενες 7 ημέρες' })
  await expect(week.getByRole('list').getByRole('link')).toHaveCount(3)
  await expect(week.getByRole('article').nth(2)).toContainText('Έτοιμο')
  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  await page.waitForTimeout(400)
  await page.screenshot({ path: info.outputPath('922-home-phone-el.png'), fullPage: true })
  expect(unexpected).toEqual([])
})
