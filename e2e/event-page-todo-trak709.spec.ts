import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { chipContrast, lightPine } from './chip-contrast'

// TRAK-709 (Kostas's idea on TRAK-689, Imad's yes, 3 Dec): an "Other" event's own page has Add to To-do, as its card in
// Events does (TRAK-623), in a real browser at 390 (phone) and 1280 (laptop). The button sits between the header and
// the Logistics cards, saves one to-do linked to the event, and then the page says In To-do. A cancelled event has
// neither, and its empty row takes no room. Nothing scrolls sideways. Production build, synthetic intercepted backend.
const COACH = '97090000-0000-4000-8000-000000000001'
const day = (n: number) => new Date(Date.now() + n * 86_400_000)
const event = (over: Record<string, unknown>) => ({
  id: 'ev-709', coach_user_id: COACH, squad: null, title: 'Team drinks', event_type: 'other', published: true, status: 'scheduled',
  starts_at: day(3).toISOString(), ends_at: null, event_date: day(3).toLocaleDateString('en-CA'), start_time: '18:30:00', end_time: null,
  meet_time: null, opponent: null, home_away: null, venue: 'Café Nikos', kit: null, kit_snapshot: null, family_note: null, notes: null,
  series_id: null, training_themes: [], cancel_reason: null, competition: null, ...over,
})
type Todo = { id: string; title: string; due_on: string; urgent: boolean; done_at: string | null; created_at: string; calendar_event_id: string | null }

async function backend(context: BrowserContext, row: Record<string, unknown>, todos: Todo[], posted: Record<string, unknown>[], unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e709.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e709-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Alex Ferguson' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-709', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/coach_calendar_events') return json([row])
    if (path === '/rest/v1/coach_todos' && req.method() === 'POST') {
      const body = req.postDataJSON() as Record<string, unknown>
      posted.push(body)
      todos.push({ id: `todo-${todos.length + 1}`, urgent: false, done_at: null, created_at: new Date().toISOString(), calendar_event_id: null, ...body } as Todo)
      return route.fulfill({ status: 201, body: '' })
    }
    if (path === '/rest/v1/coach_todos') return json(todos)
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, label] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`an Other event's page: Add to To-do, saved, then In To-do, on a ${label}`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = [], posted: Record<string, unknown>[] = [], todos: Todo[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, event({}), todos, posted, unexpected)
    await page.goto('/coach/events/ev-709')
    await expect(page.getByRole('heading', { level: 1, name: 'Team drinks' })).toBeVisible()
    const add = page.getByRole('button', { name: 'Add Team drinks to To-do' })
    await expect(add).toBeInViewport()
    // Below the title, above the first Logistics card: nothing overlaps.
    const [button, title, card] = await Promise.all([add.boundingBox(), page.getByRole('heading', { level: 1, name: 'Team drinks' }).boundingBox(), page.locator('dl').first().boundingBox()])
    expect(button!.y).toBeGreaterThanOrEqual(title!.y + title!.height)
    expect(button!.y + button!.height).toBeLessThanOrEqual(card!.y)
    await info.attach(`${label}-button`, { body: await page.screenshot(), contentType: 'image/png' })
    await add.click()
    const form = page.getByRole('form', { name: 'Add to To-do' })
    // TRAK-710: a phone's sheet opens at 85%, so the Add button is on screen with no tap on the grabber first.
    await expect(form.getByRole('button', { name: 'Add to To-do' })).toBeInViewport({ ratio: 1 })
    await form.getByRole('button', { name: 'Add to To-do' }).click()
    await expect(page.getByText('In To-do')).toBeVisible()
    await expect(add).toHaveCount(0)
    expect(posted).toEqual([expect.objectContaining({ title: 'Invite the team · Team drinks', urgent: false, calendar_event_id: 'ev-709' })])
    await info.attach(`${label}-in-todo`, { body: await page.screenshot(), contentType: 'image/png' })
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

  test(`a cancelled Other event's page has no button and no gap, on a ${label}`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, event({ status: 'cancelled', cancel_reason: 'Rain' }), [], [], unexpected)
    await page.goto('/coach/events/ev-709')
    await expect(page.getByRole('heading', { level: 1, name: 'Team drinks' })).toBeVisible()
    await expect(page.getByRole('button', { name: /to To-do/ })).toHaveCount(0)
    await expect(page.getByText('In To-do')).toHaveCount(0)
    // The row is empty, and `empty:hidden` takes it out of the layout.
    await expect(page.locator('div.empty\\:hidden')).toBeHidden()
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

// TRAK-852 (Imad, 16 Dec): an urgent to-do's number on Home was ink on a solid yellow. In light Pine that yellow is a deep
// amber, and the number fell under AA. It is the tint the Urgent chip already had, today and in light Pine.
test("an urgent to-do's number on Home: a tint with a number that reads, today and in light Pine", async ({ page, context }, info) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const todos: Todo[] = [{ id: 'todo-urgent', title: 'Order the bibs', due_on: day(0).toLocaleDateString('en-CA'), urgent: true, done_at: null,
    created_at: new Date().toISOString(), calendar_event_id: null }]
  await backend(context, event({}), todos, [], unexpected)
  await page.goto('/coach/home')
  const row = page.getByRole('listitem').filter({ hasText: 'Order the bibs' })
  const number = row.locator('span[aria-hidden]').first()
  await expect(number).toHaveText('1')
  for (const [look, solid] of [['today', '234 179 8'], ['light-pine', '176 120 0']] as const) {
    if (look === 'light-pine') await lightPine(page)
    await page.screenshot({ path: info.outputPath(`urgent-to-do-${look}.png`) })
    const { fill, ratio } = await chipContrast(number)
    expect.soft(fill, `${look}: not the solid yellow`).not.toBe(solid)
    expect.soft(ratio, `${look}: the number against its circle`).toBeGreaterThanOrEqual(4.5)
  }
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
