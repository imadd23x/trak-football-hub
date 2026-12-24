import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-991 (Imad, 22 Dec): a tap answers at once. Every row, tile, link and button on a role's main pages shows a press,
// and a coach's safe saves show on a slow signal before the server has answered. A failed one goes back and says so.
// Production build, synthetic intercepted backend. Footballers' names.
type Role = 'coach' | 'player' | 'parent'
const ID: Record<Role, string> = { coach: '99100000-0000-4000-8000-000000000001', player: '99100000-0000-4000-8000-000000000002', parent: '99100000-0000-4000-8000-000000000003' }
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const LONG = 'Playing out from the back under pressure with a third-man run', PLACE = 'Harbour Athletic Community Sports Ground, Pitch 4'
const EVENTS = [
  { id: 't-1', event_type: 'training', title: LONG, opponent: null, home_away: null, day: 2, time: '19:00:00', venue: PLACE, status: 'scheduled' },
  { id: 'm-1', event_type: 'match', title: 'vs Palm City Wanderers Under-Sixteens', opponent: 'Palm City Wanderers Under-Sixteens', home_away: 'away', day: 3, time: '11:15:00', venue: 'Palm City Sports Ground', status: 'scheduled' },
  { id: 'o-1', event_type: 'other', title: 'Team photo', opponent: null, home_away: null, day: 4, time: '17:30:00', venue: 'Clubhouse', status: 'scheduled' },
].map(({ day: n, time, ...event }) => ({ ...event, coach_user_id: ID.coach, squad: 'U16', published: true, sequence: 1, updated_at: '2026-10-01T00:00:00Z', family_note: null,
  event_date: day(n), start_time: time, starts_at: new Date(`${day(n)}T${time}`).toISOString(), ends_at: new Date(new Date(`${day(n)}T${time}`).getTime() + 5_400_000).toISOString() }))
const SQUAD = ['Paolo Maldini', 'Andrea Pirlo', 'Xavi Hernandez'].map((player_name, i) => ({ id: `sq-${i}`, coach_user_id: ID.coach, player_name,
  position: 'Midfielder', shirt_number: i + 1, age_group: 'U16', status: 'active' }))

/** `write` answers a save (null: the backend's own empty answer). */
async function backend(context: BrowserContext, role: Role, unexpected: string[], write: (path: string, method: string) => Promise<{ status: number; body: unknown } | null> = async () => null,
  { seasonPlan = true, events = EVENTS } = {}) {
  const id = ID[role]
  const user = { id, email: `${role}@press991.test`, email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-press991-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const one = req.headers().accept?.includes('vnd.pgrst.object')
    if (path === '/auth/v1/user') return json(user)
    if (path.startsWith('/rest/v1/') && req.method() !== 'GET') {
      const said = await write(path, req.method())
      if (said) return route.fulfill({ status: said.status, contentType: 'application/json', body: JSON.stringify(said.body) })
    }
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') {
      const child = role === 'parent' && url.searchParams.get('user_id') !== `eq.${id}`
      const row = child ? { user_id: ID.player, full_name: 'Paolo Maldini' } : { id, user_id: id, role, full_name: 'Carlo Ancelotti' }
      return json(one ? row : [row])
    }
    if (path === '/rest/v1/coach_details') return json([{ user_id: id, organization_id: 'org-991', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/player_parent_links') return json([{ player_user_id: ID.player }])
    if (path === '/rest/v1/squad_players') return json(role === 'coach' ? SQUAD : [{ ...SQUAD[0], linked_player_id: ID.player }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/guardian_consent_applies') return json(false)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 })
    if (path === '/rest/v1/rpc/feature_on') return json(req.postDataJSON()?.p_feature !== 'season_plan' || seasonPlan)
    if (path === '/rest/v1/rpc/family_feature_on') return json(['player_frame', 'events', 'family_look', 'games', 'training', 'play_it_right'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_academy') return json([{ name: 'Crescent Park', logo_url: null }])
    if (path === '/rest/v1/rpc/child_events') return json(url.searchParams.get('id') ? EVENTS.find(e => `eq.${e.id}` === url.searchParams.get('id')) ?? null : EVENTS)
    if (path === '/rest/v1/coach_calendar_events') {
      const kind = url.searchParams.get('event_type')?.replace(/^eq\./, ''), wanted = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json(events.filter(e => (!kind || e.event_type === kind) && (!wanted || e.id === wanted)))
    }
    if (path === '/rest/v1/matches' && role !== 'coach') return json([[3, 1], [1, 1], [0, 2]].map(([team_score, opponent_score], i) => ({ id: `old-${i}`, session_id: null, opponent: 'Bay Rovers', competition: 'League', venue: null, match_date: day(-7 * (i + 1)), created_at: `${day(-7 * (i + 1))}T12:00:00Z`, team_score, opponent_score, computed_rating: null })))
    if (path === '/rest/v1/rpc/child_training_attendance') return json([{ attended: 21, total: 24 }])
    if (path === '/rest/v1/rpc/family_training_history') return json([])
    if (path.startsWith('/storage/v1/object/sign/')) return json([])
    if (path === '/rest/v1/coach_todos' && req.method() === 'GET') return json([{ id: 'td-1', title: 'Order new bibs', due_on: day(0), urgent: false, done_at: null, created_at: `${day(-1)}T08:00:00Z`, calendar_event_id: null }])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}


/** Presses everything that can be tapped and names what looks the same under the finger as it did a moment before. */
async function pressAll(page: Page) {
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important }' })
  const all = page.locator('a[href]:visible, button:enabled:visible, summary:visible, label:has(input:is([type=radio], [type=checkbox])):visible')
  const dead: string[] = [], seen = new Set<string>()
  // A press must not open the page it is on.
  await page.evaluate(() => window.addEventListener('click', e => { e.preventDefault(); e.stopImmediatePropagation() }, true))
  for (const el of await all.elementHandles()) {
    const about = await el.evaluate(node => {
      const e = node as HTMLElement
      e.scrollIntoView({ block: 'center' })
      return { name: (e.getAttribute('aria-label') ?? e.innerText).trim().replace(/\s+/g, ' ').slice(0, 60), kind: `${e.tagName} ${e.className}`,
        current: e.matches('[aria-current="page"], [aria-selected="true"], [role="radio"][aria-checked="true"], [aria-disabled="true"], [role="combobox"]') }
    }).catch(() => null)
    // One of each look is enough; the tab or page already open does nothing, so it shows nothing.
    if (!about || about.current || seen.has(about.kind)) continue
    seen.add(about.kind)
    const box = await el.boundingBox()
    if (!box || box.width < 2) continue
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    if (!await el.evaluate((node, [px, py]) => { const hit = document.elementFromPoint(px, py); return !!hit && (node === hit || node.contains(hit)) }, [x, y])) continue
    const size = page.viewportSize()!
    const clip = { x: Math.max(0, box.x - 4), y: Math.max(0, box.y - 4), width: Math.min(box.width + 8, size.width - Math.max(0, box.x - 4)), height: Math.min(box.height + 8, size.height - Math.max(0, box.y - 4)) }
    await page.mouse.move(x, y)
    await page.waitForTimeout(60)
    const before = await page.screenshot({ clip })
    await page.mouse.down()
    await page.waitForTimeout(140) // Arc's Button moves with a short motion of its own
    const pressed = await page.screenshot({ clip })
    await page.mouse.move(1, 1)
    await page.mouse.up()
    // A menu opens on the way down, and would take the next press.
    if (await page.locator('[role="menu"]').count()) { await page.keyboard.press('Escape'); await expect(page.locator('[role="menu"]')).toHaveCount(0) }
    if (before.equals(pressed)) dead.push(`${about.name} (${about.kind.slice(0, 90)})`)
  }
  return { dead, pressed: seen.size }
}

const PAGES: Record<Role, string[]> = {
  coach: ['/coach/home', '/coach/schedule', '/coach/squad', '/coach/squad?tab=availability', '/coach/matches', '/coach/training', '/coach/announcements', '/coach/tasks', '/settings'],
  parent: ['/parent/home', '/parent/matches', '/parent/profile'],
  player: ['/player/home', '/player/events', '/player/development', '/player/matches', '/player/stats', '/player/card', '/settings'],
}
for (const role of ['coach', 'parent', 'player'] as const) for (const [size, width, height] of [['phone', 390, 844], ['laptop', 1440, 900]] as const) for (const path of PAGES[role]) {
  test(`${size}: everything on ${path} for a ${role} shows a press`, async ({ page, context }) => {
    await page.setViewportSize({ width, height })
    await backend(context, role, [])
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(900)
    const { dead, pressed } = await pressAll(page)
    expect(pressed).toBeGreaterThan(0)
    expect(dead).toEqual([])
  })
}

/** A save that stays on its way until the test answers it. */
function slow() {
  let answer!: (said: { status: number; body: unknown }) => void
  const held = new Promise<{ status: number; body: unknown }>(resolve => { answer = resolve })
  return { held, answer }
}
const FAILED = { status: 500, body: { message: 'unavailable' } }

test("the coach's ticks show while the save is still on its way, and a failed one goes back", async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const save = slow()
  await backend(context, 'coach', [], async path => path.endsWith('/coach_todos') ? save.held : null)
  await page.goto('/coach/home')
  const todo = page.getByRole('region', { name: 'To-do' }), row = todo.locator('[data-todo-first], [data-todo-rest] > li').filter({ hasText: 'Order new bibs' })
  await row.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(row.getByRole('button', { name: 'Order new bibs: not done yet' })).toBeVisible({ timeout: 1000 })
  save.answer(FAILED)
  await expect(row.getByRole('button', { name: 'Done', exact: true })).toBeVisible()
  await expect(page.getByText("Couldn't tick it. Try again.")).toBeVisible()
})

// Availability is Squad's tab where an academy has no season plan.
test('Availability moves a child while the save is still on its way, and back when it fails', async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const save = slow()
  await backend(context, 'coach', [], async path => path.endsWith('/confirm_event_attendance') ? save.held : null, { seasonPlan: false })
  await page.goto('/coach/squad?tab=availability')
  const column = (name: string) => page.getByRole('region', { name, exact: true })
  await column('Not confirmed').getByRole('button', { name: /Andrea Pirlo/ }).click()
  await expect(column('Confirmed').getByRole('button', { name: /Andrea Pirlo/ })).toBeVisible({ timeout: 1000 })
  await page.screenshot({ path: info.outputPath('confirmed-at-once.png') })
  save.answer(FAILED)
  await expect(column('Not confirmed').getByRole('button', { name: /Andrea Pirlo/ })).toBeVisible()
  await expect(page.getByText("Couldn't update this confirmation. Try again.")).toBeVisible()
  await page.waitForTimeout(600) // for the picture
  await page.screenshot({ path: info.outputPath('went-back.png') })
})

test('the register ticks at once on 3G; its save waits in the button, and a failed one keeps the ticks', async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const save = slow(), start = `${day(-1)}T18:00:00`
  const done = { ...EVENTS[0], id: 'r-1', title: 'Pressing', event_date: day(-1), start_time: '18:00:00', starts_at: new Date(start).toISOString(), ends_at: new Date(new Date(start).getTime() + 5_400_000).toISOString() }
  await backend(context, 'coach', [], async path => path.endsWith('/take_event_register') ? save.held : null, { events: [done] })
  await page.goto('/coach/home')
  await page.getByRole('button', { name: /Take register/ }).first().click()
  const register = page.getByRole('dialog'), pirlo = register.getByRole('button', { name: /Andrea Pirlo/ })
  await expect(pirlo).toHaveAttribute('aria-pressed', 'true')
  const network = await context.newCDPSession(page)
  await network.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 })
  await pirlo.click()
  await expect(pirlo).toHaveAttribute('aria-pressed', 'false', { timeout: 200 })
  await register.getByRole('button', { name: 'Save register' }).click()
  await expect(register.getByRole('button', { name: /Saving/ })).toBeVisible()
  await page.waitForTimeout(600) // for the picture
  await page.screenshot({ path: info.outputPath('register-saving.png') })
  save.answer(FAILED)
  await expect(register.getByRole('alert')).toBeVisible()
  await expect(pirlo).toHaveAttribute('aria-pressed', 'false')
})

test("a player's Can't make it shows at once, and goes back when it fails", async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const save = slow()
  await backend(context, 'player', [], async path => path.endsWith('/report_cant_make_it') ? save.held : null)
  await page.goto('/player/events')
  const row = page.getByRole('article', { name: LONG })
  await row.locator('[data-cant-make-it]').click()
  await page.getByRole('dialog').getByText('School', { exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^Tell/ }).click()
  await expect(row.getByText(/You can't make it/)).toBeVisible({ timeout: 1000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.waitForTimeout(600) // for the picture
  await page.screenshot({ path: info.outputPath('cant-make-it-at-once.png') })
  // Nothing is left over the page: the row still opens.
  save.answer(FAILED)
  await expect(row.locator('[data-cant-make-it]')).toBeVisible()
  await expect(page.getByText("Couldn't send. Check your connection and try again.")).toBeVisible()
  await row.click({ position: { x: 40, y: 20 } })
  await expect(page.getByRole('dialog')).toBeVisible()
})
