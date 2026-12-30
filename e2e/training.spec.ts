import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import { chipContrast, listLook, PLAIN_ROW } from './chip-contrast'

// TRAK-294 (Training 1/5): Training home (Sessions and Drills; TRAK-387: Drills is the Library) with the academy's training
// switch on, at a phone's and a laptop's width: no sideways scroll, and the keyboard reaches every control.
// TRAK-295 (Training 2/5): planning a training: "How do you want to plan it?", Write my own, and the plan, at the
// same two widths. TRAK-296 (Training 3/5): the Add/Swap sheet's My drills and Library views, and a Library preview.
// TRAK-297 (Training 4/5): Copy a past session. TRAK-298 (Training 5/5): View (TRAK-309: was Run it), and a closed training's log.
// TRAK-304: Home's Today card with a training planned today: the week first, then the day's practices; a training's
// name, however long, isn't on it.
// TRAK-306: the side menu (a laptop's sidebar, a phone's sheet) cuts no letter: g, q and p keep their tails.
// TRAK-310: each training coming up has View plan and Edit plan, or Create plan, on its right.
// TRAK-339 (Training redo 1/5): Training home like Matches: the Next training card, Upcoming trainings, Past trainings;
// Plan session goes straight to the planner, Use a past plan copies one, and Notes close a training. TRAK-584: the card is
// in the Next match card's style; Use a past plan is behind Plan session, and Notes open in a sheet.
// Production build, synthetic intercepted backend; test people are named after footballers.
test.use({ timezoneId: 'Asia/Dubai' })

const COACH = '97294000-0000-4000-8000-000000000001'
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
/** A Dubai academy's training (UTC+4 all year): the wall clock typed and its instant. */
function training(id: string, squad: string | null, days: number, hhmm: string, title: string, over: Record<string, unknown> = {}) {
  const date = new Date(Date.now() + 4 * 60 * MINUTE + days * DAY).toISOString().slice(0, 10)
  const starts = Date.parse(`${date}T${hhmm}:00+04:00`)
  return {
    id, coach_user_id: COACH, squad, title, event_type: 'training', published: true, status: 'scheduled',
    starts_at: new Date(starts).toISOString(), ends_at: new Date(starts + 90 * MINUTE).toISOString(), event_date: date,
    start_time: `${hhmm}:00`, venue: 'Pitch 2', organization_id: 'org-294', ...over,
  }
}
const TRAININGS = [
  training('t-thu', 'U16', 2, '18:00', 'Before AEK U16 on Saturday'),
  training('t-tue', 'U16', 7, '18:00', 'Receiving under pressure'),
  training('t-u14', 'U14', 3, '17:00', 'U14 finishing', { published: false }),
  training('t-last', 'U16', -5, '18:00', 'Pressing zones'),
]
// Receiving under pressure is planned already. Each test starts from this; a save keeps the plan sent, so the plan
// page reads it back.
const PLANNED: [string, Record<string, unknown>[]][] = [['t-tue', [
  { position: 1, name: 'Warm-up: rondos 4v1', minutes: 15, how: '', tell: '', area: '10 × 10 m', numbers: '', direction: '', targets: '',
    conditions: '', source: 'drill', drill_id: 'd-1', library_session: null },
  { position: 2, name: 'Pressing on the trigger', minutes: 25, how: '', tell: 'Press as soon as their 6 turns back.', area: '30 × 40 m',
    numbers: '6v6', direction: '', targets: '', conditions: '', source: 'own', drill_id: null, library_session: null },
]], ['t-last', [
  { position: 1, name: 'Pressing zones', minutes: 30, how: '', tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '',
    source: 'own', drill_id: null, library_session: null },
]]]
// TRAK-298: last week's training had its register taken, so it is closed.
const SESSIONS = [{ id: 's-last', event_id: 't-last', session_type: 'training', title: 'Pressing zones', session_date: null, training_type: null, notes: null }]
const players = [['Thierry Henry', 'U16'], ['Patrick Vieira', 'U16'], ['Robert Pires', 'U14']].map(([name, squad], i) => ({
  id: `sq-${i + 1}`, coach_user_id: COACH, player_name: name, position: 'Midfielder', age_group: squad, shirt_number: i + 1,
  status: 'active', linked_player_id: null, created_at: '2026-10-01T08:00:00Z',
}))

async function backend(context: BrowserContext, unexpected: string[], trainings = TRAININGS, extra: typeof PLANNED = [], sessions = SESSIONS,
  attendance: { session_id: string; squad_player_id: string; status: string }[] = []) {
  const plans = new Map([...PLANNED, ...extra])
  const user = { id: COACH, email: 'coach@training294.test', email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-training294-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  // TRAK-390: the coach's bookmarks (My drills), kept for the test.
  const bookmarks = new Set<string>()
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Jürgen Klopp' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-294', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-294', name: 'Rehearsal FC', logo_url: null }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/my_session_is_live' || path === '/rest/v1/rpc/feature_on') return json(true)
    // TRAK-350: the season plan's switch is on here, so Home asks for the squad's plan; there is none.
    if (path === '/rest/v1/season_plans') return json([])
    // An `eq.` or `in.(…)` filter, as PostgREST reads it; no filter matches everything.
    const matches = (key: string) => {
      const value = url.searchParams.get(key)
      const wanted = value?.startsWith('in.(') ? value.slice(4, -1).split(',') : value ? [value.slice(3)] : null
      return (id: string) => !wanted || wanted.includes(id)
    }
    if (path === '/rest/v1/coach_calendar_events') return json(trainings.filter(t => matches('id')(t.id)))
    if (path === '/rest/v1/training_plans') {
      return json([...plans.keys()].filter(matches('event_id')).map(event_id => ({ event_id, updated_at: '2026-10-28T10:00:00Z', note: '' })))
    }
    if (path === '/rest/v1/training_plan_practices') {
      return json([...plans].filter(([id]) => matches('event_id')(id)).flatMap(([event_id, rows]) => rows.map(row => ({ event_id, ...row }))))
    }
    if (path === '/rest/v1/coach_sessions') {
      const id = url.searchParams.get('id')?.slice(3)
      return json(id ? sessions.filter(session => session.id === id) : sessions.map(({ id: sid, event_id }) => ({ id: sid, event_id })))
    }
    if (path === '/rest/v1/session_attendance') return json(attendance)
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    // TRAK-312: the whole roster in one check; the ids still waiting.
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/rpc/save_training_plan') {
      const { p_event_id, p_practices } = req.postDataJSON() as { p_event_id: string; p_practices: Record<string, unknown>[] }
      // As the database does: a practice ticked "Save to My drills" becomes the coach's drill.
      plans.set(p_event_id, p_practices.map(({ save_to_drills, ...p }, i) =>
        ({ ...p, position: i + 1, ...(save_to_drills ? { source: 'drill', drill_id: `drill-${i + 1}` } : {}) })))
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/rest/v1/coach_drill_bookmarks') {
      if (req.method() === 'POST') { bookmarks.add((req.postDataJSON() as { drill: string }).drill); return route.fulfill({ status: 201, body: '' }) }
      if (req.method() === 'DELETE') { bookmarks.delete(url.searchParams.get('drill')!.slice(3)); return route.fulfill({ status: 204, body: '' }) }
      return json([...bookmarks].map(drill => ({ drill, created_at: '2026-11-09T00:00:00Z' })))
    }
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, path: string, width: number, height: number, trainings = TRAININGS,
  ...more: Parameters<typeof backend> extends [unknown, unknown, unknown, ...infer R] ? R : never) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  await backend(context, unexpected, trainings, ...more)
  await page.goto(path)
  return { unexpected, errors }
}
/** TRAK-456: a training's page is a match's Page header over its tabs; the keyboard check reads the tab showing, as
 *  games.spec's does (the header is the match page's, and its trail goes inert once the page scrolls under it). */
const PANEL = '[role="tabpanel"]:not([hidden])'
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
/** A training page header's secondary action: a button, or in the "…" menu when the header has no room (TRAK-456). The
 *  page's header has no menu of its own, so "…" shows only when the button folded into it. */
async function headerAction(page: Page, name: string) {
  await page.locator('section.arc[data-measured]').first().waitFor()
  await page.waitForTimeout(300)
  if (!await page.getByRole('button', { name: 'More actions' }).count()) return page.getByRole('button', { name, exact: true }).click()
  await page.getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('menuitem', { name }).click()
}

/** Tab from the top of the page; every control in `scope` must take focus at least once. */
async function everyControlByKeyboard(page: Page, scope: string) {
  // TRAK-456: as games.spec's, a tab list hands its focus to the tab selected, so the tab is the stop, not the list.
  const controls = await page.locator(`${scope} :is(a[href], button:not([disabled]), input, textarea, [tabindex="0"]):not([tabindex="-1"], [role="tablist"])`).evaluateAll(els =>
    els.filter(el => (el as HTMLElement).offsetParent !== null && el.getAttribute('aria-hidden') !== 'true'
      // Add details folded away: its fields take focus once it's opened.
      && !el.closest('details:not([open])')
      // TRAK-456: what the page's header holds out of reach (inert): its trail once compact, an action folded into "…".
      && !el.closest('[inert]')
      // A segmented control is one stop (roving focus): only its selected option takes Tab.
      && !(el.closest('[role="group"][aria-label="Training view"]') && el.getAttribute('aria-pressed') !== 'true'))
      .map((el, i) => { (el as HTMLElement).dataset.kb = String(i); return String(i) }))
  const reached = new Set<string>()
  await page.locator('body').focus()
  for (let i = 0; i < 100 && reached.size < controls.length; i++) {
    await page.keyboard.press('Tab')
    const kb = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.kb)
    if (kb) reached.add(kb)
  }
  const missed = controls.filter(kb => !reached.has(kb))
  const names = await Promise.all(missed.map(kb => page.locator(`[data-kb="${kb}"]`).first().evaluate(el => el.outerHTML.slice(0, 120))))
  return { count: controls.length, missed: names }
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`Training home at ${width} px: the Next training card, Upcoming trainings, Past trainings`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height)
    await expect(page.getByRole('heading', { level: 1, name: 'Training' })).toHaveCount(1)
    // TRAK-584: the Next match card's style: a label over the name, Matches' badge, one split button.
    const next = page.getByRole('region', { name: 'Next training' })
    await expect(next.getByText('Before AEK U16 on Saturday')).toBeVisible()
    await expect(next.getByText('No plan')).toBeVisible()
    await expect(next.getByRole('button', { name: 'Plan session', exact: true })).toBeVisible()
    await expect(next.getByRole('button', { name: 'Plan session more actions' })).toBeVisible()
    const upcoming = page.getByRole('region', { name: 'Upcoming trainings' }).first()
    await expect(upcoming.getByRole('link')).toHaveCount(3)
    await expect(upcoming.getByRole('link').first()).toContainText('Before AEK U16 on Saturday')
    await expect(upcoming.getByRole('link', { name: /Receiving under pressure/ })).toContainText('Plan ready')
    await expect(page.getByRole('button', { name: /^Past trainings/ })).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`training-sessions-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '.trak-wide')
    expect(keyboard.count).toBeGreaterThan(5)
    expect(keyboard.missed).toEqual([])
    // TRAK-852: as Pen draws a list, and as Matches' (the games spec). In light Pine, the coach's look since TRAK-853.
    const look = await listLook(upcoming)
    expect(look.heading).toBe('none')
    expect(look.panel).toEqual({ edge: '1px', radius: '16px' })
    for (const row of look.rows) expect(row).toMatchObject(PLAIN_ROW)
    for (const status of await upcoming.getByRole('link').locator(':scope > :last-child').all()) expect((await chipContrast(status)).ratio).toBeGreaterThanOrEqual(4.5)
    await expect(next.getByRole('heading', { name: 'Next training' })).toHaveCSS('text-transform', 'none')
    await expect(next.getByText('No plan')).toHaveCSS('border-top-width', '0px')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-1096: every word in the squad switcher is in the language showing, and none is cut off.
  test(`Age groups in Greek at ${width} px: no English word in the switcher`, async ({ page, context }, testInfo) => {
    await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height)
    if (width < 1024) await page.getByRole('button', { name: 'Άνοιγμα μενού' }).click()
    const trigger = page.getByRole('button', { name: /^Ομάδα: Όλες οι ομάδες\. \d+ παίκτ/ })
    await trigger.click()
    const panel = page.getByRole('dialog', { name: 'Αλλαγή ομάδας' })
    await expect(panel.getByRole('option')).toHaveCount(3)
    expect(await trigger.innerText()).not.toMatch(/[A-Za-z]{2,}/)
    expect(await panel.innerText()).not.toMatch(/[A-Za-z]{2,}/)
    expect(await panel.getByRole('option').evaluateAll(rows => rows.flatMap(row => [...row.querySelectorAll<HTMLElement>('[class*="rowName"], [class*="rowMeta"]')])
      .filter(line => line.scrollWidth > line.clientWidth).length)).toBe(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`squad-switcher-greek-${width}.png`) })
    await panel.getByRole('combobox', { name: 'Βρείτε ομάδα' }).fill('ζζ')
    await expect(panel.getByText('Καμία ομάδα για «ζζ»')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-305, TRAK-324: one squad switcher (the sidebar on a laptop; TRAK-376, the side menu on a phone, opened by the
  // page's avatar); the pick holds.
  test(`Age groups at ${width} px: picked once in the switcher, kept after a reload`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height)
    const phone = width < 1024
    const menu = async () => {
      if (!phone) return
      await page.getByRole('button', { name: 'Open menu' }).click()
      await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible()
    }
    const closeMenu = async () => {
      if (!phone) return
      await page.getByRole('button', { name: 'Close menu' }).click()
      await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0)
    }
    const coming = page.getByRole('region', { name: 'Upcoming trainings' }).first()
    await expect(coming.getByRole('link')).toHaveCount(3)
    if (phone) await expect(page.getByRole('button', { name: /^Squad: / })).toHaveCount(0)
    await menu()
    const trigger = page.getByRole('button', { name: /^Squad: / })
    await expect(trigger).toHaveAccessibleName(/^Squad: All squads\./)
    await trigger.click()
    const options = page.getByRole('listbox').getByRole('option')
    await expect(options).toHaveCount(3)
    // Squads have no role, so the tick is pinned to the last column; otherwise "All squads" was cut to "All squ…".
    expect(await options.evaluateAll(rows => rows.filter(row => {
      const name = row.querySelector<HTMLElement>('[class*="rowName"]')!
      return name.scrollWidth > name.clientWidth
    }).length)).toBe(0)
    await expect(page.getByText('Create workspace')).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`squad-switcher-${width}.png`) })
    await page.getByRole('option', { name: /^U14/ }).click()
    await expect(trigger).toHaveAccessibleName(/^Squad: U14\./)
    await closeMenu()
    await expect(coming.getByRole('link')).toHaveCount(1)
    await expect(coming.getByRole('link')).toContainText('U14 finishing')
    await page.reload()
    await menu()
    await expect(page.getByRole('button', { name: /^Squad: / })).toHaveAccessibleName(/^Squad: U14\./)
    await closeMenu()
    await expect(page.getByRole('region', { name: 'Upcoming trainings' }).first().getByRole('link')).toHaveCount(1)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-387 (Drill Library 3/11): Drills is the Library: a practice page and a drill's page, each picture fitted to the
  // squad. No coach-made drills. TRAK-929: the landing is "Build a session" over every drill. TRAK-935: every drill in
  // rows of five with Show all; the search (Arc's Expanding search), the filter and Saved drills above them; no Change
  // any practice (no Club drills here: this academy has none).
  test(`Drills at ${width} px: the rows, the filter, Saved drills, the search, a practice page and a drill (Harder, Players today, Another drill, bookmarks)`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training/drills', width, height)
    await expect(page.getByRole('region', { name: 'Build a session' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'New drill' })).toHaveCount(0)
    // TRAK-394: the old FA Library's tiles left Drills. TRAK-929: so did the kinds' tiles.
    await expect(page.getByRole('region', { name: 'From the Library' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'What kind of practice?' })).toHaveCount(0)
    // Six rows of at most five, each with Show all past five.
    const rows = [['Get ready', 5], ['Technical', 8], ['Skill', 15], ['Game related', 13], ['Individual work', 8], ['Goalkeeping', 5]] as const
    for (const [name, count] of rows) {
      const row = page.getByRole('region', { name: new RegExp(`^${name}\\s*${count}$`) })
      await expect(row.locator('a[href^="/coach/training/drills/d/"]')).toHaveCount(Math.min(5, count))
      await expect(row.getByRole('button', { name: `Show all ${count}: ${name}` })).toHaveCount(count > 5 ? 1 : 0)
    }
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`training-drills-${width}.png`) })
    await page.screenshot({ path: testInfo.outputPath(`training-drills-rows-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // The keyboard check covers the top: the panel and the list's own controls.
    for (const scope of ['section[aria-labelledby="build-session"]', 'section[aria-labelledby="drills-heading"] > div:first-child']) {
      const keyboard = await everyControlByKeyboard(page, scope)
      expect(keyboard.missed).toEqual([])
    }

    // The filter: All drills, then each row with its count.
    const heading = page.locator('#drills-heading')
    await page.getByRole('button', { name: 'All drills', exact: true }).click()
    await expect(page.getByRole('menuitem')).toHaveText(['All drills54', 'For your objectives0', 'Get ready5', 'Technical8', 'Skill15', 'Game related13', 'Individual work8', 'Goalkeeping5'])
    await expect(page.getByRole('menuitem', { name: /^All drills/ })).toHaveAttribute('aria-current', 'true')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-drills-filter-${width}.png`) })
    await page.getByRole('menuitem', { name: /^Individual work/ }).click()
    await expect(heading).toHaveText('Individual work8')
    await expect(page.locator('a[href^="/coach/training/drills/d/"]')).toHaveCount(8)
    // Show all opens a whole row.
    await page.getByRole('button', { name: 'Individual work', exact: true }).click()
    await page.getByRole('menuitem', { name: /^All drills/ }).click()
    await page.getByRole('button', { name: 'Show all 15: Skill' }).click()
    await expect(heading).toHaveText('Skill drills15')
    await expect(page.locator('a[href^="/coach/training/drills/d/"]')).toHaveCount(15)
    await expect(page).toHaveURL(/show=skill/)
    // Saved drills: none yet.
    await page.getByRole('button', { name: /^Saved drills/ }).click()
    await expect(page.getByRole('button', { name: /^Saved drills/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('No saved drills yet. Save one with its bookmark.')).toBeVisible()
    await page.getByRole('button', { name: /^Saved drills/ }).click()
    await expect(heading).toHaveText('All drills54')

    // The search opens a drill; it finds one by another name for its type.
    await page.getByRole('button', { name: 'Search drills' }).click()
    const search = page.getByRole('combobox', { name: 'Search drills' })
    await expect(search).toBeFocused()
    await search.fill('piggy in the middle')
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`training-drills-search-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // The best match is highlighted as the coach types: Enter opens it.
    await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('option').first()).toContainText('Keep the ball')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Keep the ball', level: 1 })).toBeVisible()
    await page.goBack()
    await page.getByRole('button', { name: 'Search drills' }).click()
    await page.getByRole('combobox', { name: 'Search drills' }).fill('zzzz')
    await expect(page.getByRole('paragraph').filter({ hasText: 'No drills match “zzzz”' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Search drills' })).toBeFocused()

    // A practice page keeps its address (TRAK-929 took its tile off the landing).
    await page.goto('/coach/training/drills/kind/skill')
    await expect(page.getByRole('heading', { name: 'Skill practices', level: 1 })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-drills-skill-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // TRAK-390: the card's bookmark saves the drill (TRAK-935: Saved drills, once My drills).
    await page.getByRole('button', { name: 'Save drill: Keep the ball' }).click()
    await expect(page.getByRole('button', { name: 'Saved: Keep the ball' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText('Added to Saved drills')).toBeVisible()
    await page.getByRole('link', { name: /^Keep the ball/ }).click()
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('img', { name: /^Keep the ball set-up\./ })).toBeVisible()
    // TRAK-389: Harder says what changed and why; Players today refits it.
    await page.getByRole('button', { name: 'Harder' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Harder. Here’s what Trak changed:' })).toBeVisible()
    await page.getByRole('group', { name: 'Players today' }).getByRole('button', { name: 'One player more' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'players today. Trak refitted the drill:' })).toBeVisible()
    // Laid out again (phone ↔ laptop), the drill keeps its level and players.
    await page.setViewportSize({ width: width === 390 ? 1440 : 390, height })
    await expect(page.getByRole('status').filter({ hasText: 'players today. Trak refitted the drill:' })).toBeVisible()
    await page.setViewportSize({ width, height })
    await expect(page.getByRole('status').filter({ hasText: 'players today. Trak refitted the drill:' })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-drill-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const drillKeys = await everyControlByKeyboard(page, '.trak-wide')
    expect(drillKeys.missed).toEqual([])
    await page.getByRole('button', { name: 'Another drill' }).click()
    await expect(page.getByRole('heading', { name: 'Four corners', level: 1 })).toBeVisible()
    // My drills' old address opens Drills with Saved drills on, which shows it.
    await page.goto('/coach/training/drills/mine')
    await expect(page).toHaveURL(/\/coach\/training\/drills\?show=saved$/)
    await expect(page.getByRole('button', { name: /^Saved drills/ })).toHaveAttribute('aria-pressed', 'true')
    await expect(heading).toHaveText('Saved drills1')
    await expect(page.getByRole('link', { name: /^Keep the ball/ })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-saved-drills-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // TRAK-935: Change any practice is gone; its address opens Drills.
    await page.goto('/coach/training/drills/change')
    await expect(page).toHaveURL(/\/coach\/training\/drills$/)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-391 (Drill Library 6/11): Add to training. The drill joins the training's plan at the end, at the level set.
  test(`Add to training at ${width} px: a drill page, which training, Review, saved, Added to <day>`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training/drills/d/lib-pass-between-defenders', width, height)
    await expect(page.getByRole('heading', { name: 'Pass between defenders', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Harder' }).click()
    await page.getByRole('button', { name: 'Add to training' }).click()
    const picker = page.getByRole('dialog', { name: 'Add Pass between defenders to which training?' })
    const coming = picker.getByRole('list', { name: 'Trainings coming up' })
    await expect(coming.getByRole('listitem').filter({ hasText: 'Before AEK U16 on Saturday' })).toContainText('Not planned')
    await expect(coming.getByRole('listitem').filter({ hasText: 'Receiving under pressure' })).toContainText('Planned')
    await expect(coming.getByRole('listitem').filter({ hasText: 'Pressing zones' })).toHaveCount(0)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`training-add-picker-${width}.png`) })
    await coming.getByRole('button', { name: /^Add to Before AEK U16 on Saturday/ }).click()

    // TRAK-456: Plan session is the training page's Training plan tab; Review & share lists the Logistics, then the parts.
    await expect(page).toHaveURL(/\/coach\/training\/t-thu\?tab=plan$/)
    await expect(page.getByText('Pass between defenders is added at the end. Check the plan, then save it.')).toBeVisible()
    const plan = page.getByRole('list', { name: 'The plan' }).getByRole('listitem')
    await expect(plan).toHaveCount(7)
    await expect(plan.last()).toContainText('Pass between defenders')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-add-review-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Save the plan' }).click()
    await expect(page).toHaveURL(/\/coach\/training$/)

    // Back on the drill page, the button says where it went and opens the plan.
    await page.goto('/coach/training/drills/d/lib-pass-between-defenders')
    const added = page.getByRole('link', { name: /^Added to / })
    await expect(added).toHaveAttribute('href', '/coach/training/t-thu?tab=plan')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-add-added-${width}.png`), fullPage: true })
    const keys = await everyControlByKeyboard(page, '.trak-wide')
    expect(keys.missed).toEqual([])
    await added.click()
    await expect(page.getByRole('list', { name: 'The plan' }).getByRole('listitem').last()).toContainText('Pass between defenders')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-395 (Drill Library 11/11): the whole way, once. A Library drill, bookmarked, added to a training that has
  // started, saved with the plan, then Who's here fits it to the players who came (1 of the U16's 2, too few for it).
  test(`Library to Who's here at ${width} px: a drill, bookmarked, added to training, saved, refitted`, async ({ page, context }) => {
    const started = Date.now() - 10 * MINUTE
    const today = { ...training('t-now', 'U16', 0, '18:00', 'Keep it tight'), starts_at: new Date(started).toISOString(),
      ends_at: new Date(started + 90 * MINUTE).toISOString() }
    const { unexpected, errors } = await open(page, context, '/coach/training/drills', width, height, [today, ...TRAININGS], [],
      [...SESSIONS, { id: 's-now', event_id: 't-now', session_type: 'training', title: 'Keep it tight', session_date: null, training_type: null, notes: null }],
      [{ session_id: 's-now', squad_player_id: 'sq-1', status: 'present' }])
    // Library → a drill → bookmark. TRAK-929: every drill is on the Drills tab.
    await page.getByRole('link', { name: /^Keep the ball/ }).click()
    await expect(page.getByRole('heading', { name: 'Keep the ball', level: 1 })).toBeVisible()
    await page.getByRole('button', { name: 'Save drill' }).click()
    await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-pressed', 'true')
    // → Add to training → Plan session at Review → saved.
    await page.getByRole('button', { name: 'Add to training' }).click()
    await page.getByRole('dialog', { name: 'Add Keep the ball to which training?' }).getByRole('button', { name: /^Add to Keep it tight/ }).click()
    await expect(page).toHaveURL(/\/coach\/training\/t-now\?tab=plan$/)
    // Keep the ball is already Rondo's starter drill, so that part takes it rather than a second copy (TRAK-392).
    await expect(page.getByRole('list', { name: 'The plan' }).getByRole('listitem').filter({ hasText: 'Keep the ball' })).toHaveCount(1)
    await page.getByRole('button', { name: 'Save the plan' }).click()
    await expect(page).toHaveURL(/\/coach\/training$/)
    // → Who's here: the Library drill is fitted again for the one who came.
    await page.goto('/coach/training/t-now/here')
    await expect(page.getByRole('heading', { name: 'Today’s plan for 1 player' })).toBeVisible()
    await expect(page.getByText('Keep the ball is set up for 8 to 20 players. With 1, select another drill.')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-340: Plan session is parts, one step each, then Review (TRAK-456: Review & share, on the page's Training plan tab).
  test(`Planning at ${width} px: Trak's five parts, a drill each, Review, saved`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height)
    await page.getByRole('region', { name: 'Next training' }).getByRole('button', { name: 'Plan session', exact: true }).click()
    await expect(page).toHaveURL(/\/coach\/training\/t-thu\?tab=plan$/)
    const warmup = page.getByRole('region', { name: 'Dry warm-up' })
    // TRAK-392: the Library's starter drill is picked; the three choices are the Library's.
    await expect(warmup.getByRole('button', { name: /^Moving warm-up/, pressed: true })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Parts of the session' }).getByRole('listitem')).toHaveCount(5)
    await warmup.getByRole('button', { name: /^Tag games/ }).click()
    await expect(warmup.getByRole('button', { name: /^Tag games/, pressed: true })).toBeVisible()
    await expect(warmup.getByRole('button', { name: /^Moving warm-up/, pressed: false })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Write your own' })).toHaveCount(0)
    // Plan session one column (25 Nov mockup): the part across the page, Your session under it at the same width, and
    // one Review & share. On a phone the five parts wrap, in order; TRAK-865 (Pen): on a laptop, in the 720 px column,
    // one part to a row.
    const session = page.getByRole('region', { name: 'Your session' })
    const [partBox, sessionBox] = [(await warmup.boundingBox())!, (await session.boundingBox())!]
    expect(sessionBox.y).toBeGreaterThan(partBox.y + partBox.height)
    expect(Math.abs(sessionBox.width - partBox.width)).toBeLessThan(2)
    await expect(page.getByRole('button', { name: 'Review & share' })).toHaveCount(1)
    const cards = await page.getByRole('list', { name: 'Parts of the session' }).getByRole('listitem').evaluateAll(items => items.map(li => li.getBoundingClientRect()).map(r => ({ left: Math.round(r.left), top: Math.round(r.top) })))
    const cardTops = cards.map(card => card.top)
    expect(cardTops).toEqual([...cardTops].sort((a, b) => a - b))
    if (width > 1000) expect([new Set(cards.map(card => card.left)).size, new Set(cardTops).size]).toEqual([1, 5])
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-plan-part-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, PANEL)
    expect(keyboard.count).toBeGreaterThan(15)
    expect(keyboard.missed).toEqual([])

    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: /^Next: / }).click()
    await expect(page.getByRole('button', { name: /^Next: / })).toHaveCount(0)
    await page.getByRole('button', { name: 'Review & share' }).click()
    await expect(page.getByRole('region', { name: 'Training plan review' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'The plan' }).getByRole('listitem')).toHaveCount(6)
    await page.getByLabel(/A note for you/).fill('Remind the back four to talk.')
    // TRAK-301: unsaved typing survives crossing the laptop width both ways (a tablet turned, a window resized).
    await page.setViewportSize({ width: width === 390 ? 1440 : 390, height })
    await expect(page.getByLabel(/A note for you/)).toHaveValue('Remind the back four to talk.')
    await page.setViewportSize({ width, height })
    await expect(page.getByLabel(/A note for you/)).toHaveValue('Remind the back four to talk.')
    await page.waitForTimeout(300)
    await page.screenshot({ path: testInfo.outputPath(`training-plan-review-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const reviewKeys = await everyControlByKeyboard(page, PANEL)
    expect(reviewKeys.missed).toEqual([])

    await page.getByRole('button', { name: 'Save the plan' }).click()
    await expect(page).toHaveURL(/\/coach\/training$/)
    await expect(page.getByText(/^Plan saved for Before AEK U16 on Saturday,/)).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-plan-saved-${width}.png`), fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`Planner pop-ups at ${width} px: Add a part, Find another drill, View drill`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training/t-thu/plan', width, height)
    await expect(page.getByRole('region', { name: 'Dry warm-up' })).toBeVisible()
    await page.getByRole('button', { name: 'Add a part' }).first().click()
    const add = page.getByRole('dialog', { name: 'Add a part' })
    await expect(add.getByRole('button', { name: /^Set pieces/ })).toBeVisible()
    await page.waitForTimeout(600)
    await page.screenshot({ path: testInfo.outputPath(`training-plan-add-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await add.getByRole('button', { name: /^Cool-down/ }).click()
    await add.getByRole('button', { name: 'Add part' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('list', { name: 'Parts of the session' }).getByRole('listitem')).toHaveCount(6)

    // TRAK-392: View drill shows a Library drill with Easier / Harder; Use this drill picks it.
    const warmup = page.getByRole('region', { name: 'Dry warm-up' })
    await warmup.getByRole('button', { name: 'View drill: Tag games' }).click()
    const view = page.getByRole('dialog', { name: 'Tag games' })
    // Kostas, 10 Nov: wider than the other pop-ups on a laptop, so the words beside the picture aren't squeezed.
    if (width > 1000) expect((await view.boundingBox())!.width).toBeGreaterThan(900)
    await expect(view.getByRole('img', { name: /^Tag games set-up\./ })).toBeVisible()
    await view.getByRole('button', { name: 'Harder' }).click()
    await expect(view.getByText('Harder. Here’s what Trak changed:')).toBeVisible()
    await page.waitForTimeout(600)
    await page.screenshot({ path: testInfo.outputPath(`training-plan-view-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await view.getByRole('button', { name: 'Use this drill' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(warmup.getByRole('button', { name: /^Tag games/, pressed: true })).toBeVisible()

    // TRAK-404: Find another drill, the fourth choice: the part's drills by drill type, then the rest of the Library.
    await page.getByRole('button', { name: /^Next: Passing & movement/ }).click()
    await page.getByRole('region', { name: 'Passing & movement' }).getByRole('button', { name: /^Find another drill/ }).click()
    const more = page.getByRole('dialog', { name: 'Find another drill for Passing & movement' })
    await expect(more.getByRole('heading', { level: 3 })).toHaveText(['Passing', 'Pressing movement', 'Follow and copy', 'Repetition', 'Individual', 'Goalkeeping', 'Get ready', 'Skill practices', 'Game related practices'])
    await page.waitForTimeout(600)
    await page.screenshot({ path: testInfo.outputPath(`training-plan-more-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await more.getByRole('button', { name: 'Close' }).last().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`Use a past plan at ${width} px`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height)
    await page.getByRole('region', { name: 'Next training' }).getByRole('button', { name: 'Plan session more actions' }).click()
    await page.getByRole('menuitem', { name: 'Use a past plan' }).click()
    const copy = page.getByRole('dialog', { name: 'Use a past plan' })
    await expect(copy.getByRole('list', { name: 'Past plans' }).getByRole('listitem')).toHaveCount(2)
    await page.waitForTimeout(600)
    await page.screenshot({ path: testInfo.outputPath(`training-copy-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await copy.getByRole('button', { name: /^Use this plan: Receiving under pressure/ }).click()

    await expect(page).toHaveURL(/\/coach\/training\/t-thu\?tab=plan$/)
    await expect(page.getByText(/Copied from Receiving under pressure/)).toBeVisible()
    // A copy survives the page being laid out again (a phone turned, a window resized across the laptop width).
    await page.setViewportSize({ width: width === 390 ? 1440 : 390, height })
    await expect(page.getByRole('list', { name: 'Parts of the session' }).getByRole('listitem')).toHaveCount(2)
    await page.setViewportSize({ width, height })
    await expect(page.getByRole('list', { name: 'Parts of the session' }).getByRole('listitem')).toHaveCount(2)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-copied-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-341: a saved plan's page is Review. TRAK-456: it is Review & share, the planner's last step on the training
  // page's Training plan tab: a pencil opens that part, Your session's Review & share comes back.
  test(`Review a saved plan at ${width} px`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training/t-tue?tab=plan', width, height)
    await expect(page.getByRole('region', { name: 'Training plan review' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'The plan' }).getByRole('listitem')).toHaveCount(3)
    await expect(page.getByRole('button', { name: 'Change the plan' })).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-review-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, PANEL)
    expect(keyboard.missed).toEqual([])
    await page.getByRole('button', { name: 'Edit pressing on the trigger' }).click()
    await expect(page.getByRole('region', { name: 'Pressing on the trigger' })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-review-edit-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Review & share' }).click()
    await expect(page.getByRole('region', { name: 'Training plan review' })).toBeVisible()
    await expect(page).toHaveURL(/\/coach\/training\/t-tue\?tab=plan$/)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-633: a training with no plan yet, opened on Logistics, then its Training plan tab. At the top of the page only
  // the page title shows; the small title comes once the page title has gone. TRAK-975: a laptop too, as the tab keeps
  // the header's top row (the title is in it there), so the small title takes the title's place.
  test(`Training plan tab at ${width} px: the small title never covers the page title`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training/t-thu', width, height)
    const small = page.getByRole('button', { name: /, back to top$/ })
    await expect(page.getByRole('heading', { level: 1, name: 'Before AEK U16 on Saturday' })).toBeVisible()
    await page.getByRole('tab', { name: 'Training plan' }).click()
    await expect(page).toHaveURL(/\/coach\/training\/t-thu\?tab=plan$/)
    await page.evaluate(() => window.scrollTo({ top: 0 }))
    await page.waitForTimeout(400)
    await expect(small).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath(`training-plan-tab-top-${width}.png`) })
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight }))
    await page.waitForTimeout(400)
    await expect(small).toHaveCount(1)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-342: Who's here, with the register saved: one of the two U16 players came; Trak checks each part.
  // TRAK-367 (Kostas, 3 Nov): a part moves on Review as it does while planning. Plan session one column (25 Nov): its
  // card in Your session opens it, and Move earlier moves it; it saves with Save the plan.
  test(`Moving a part on Review at ${width} px`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training/t-tue?tab=plan', width, height)
    await page.getByRole('button', { name: 'Edit warm-up: rondos 4v1' }).click()
    const rows = page.getByRole('list', { name: 'Parts of the session' }).getByRole('listitem')
    await expect(rows.first()).toContainText('Warm-up: rondos 4v1')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-review-move-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    await rows.nth(1).getByRole('button').click()
    await expect(page.getByRole('region', { name: 'Pressing on the trigger' })).toBeVisible()
    await page.getByRole('button', { name: 'Move Pressing on the trigger earlier' }).click()
    await expect(rows.first()).toContainText('Pressing on the trigger')
    await expect(page.getByRole('button', { name: 'Move Pressing on the trigger earlier' })).toBeDisabled()
    // Saved with the plan: the page read again keeps the new order.
    await page.getByRole('button', { name: 'Review & share' }).click()
    await page.getByRole('button', { name: 'Save the plan' }).click()
    await expect(page).toHaveURL(/\/coach\/training$/)
    await page.goto('/coach/training/t-tue?tab=plan')
    await expect(page.getByRole('list', { name: 'The plan' }).getByRole('listitem').nth(1)).toContainText('Pressing on the trigger')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`Who's here at ${width} px: the register, then Trak's suggestions`, async ({ page, context }, testInfo) => {
    const started = Date.now() - 10 * MINUTE
    const here = { ...training('t-here', 'U16', 0, '18:00', 'Pressing triggers'), starts_at: new Date(started).toISOString(),
      ends_at: new Date(started + 90 * MINUTE).toISOString() }
    const part = (position: number, trak_drill: string, name: string, part: string, part_type: string, minutes: number) => ({
      position, name, minutes, how: '', tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '', source: 'trak',
      drill_id: null, library_session: null, trak_drill, part, part_type, players_kind: null, group_size: null })
    const { unexpected, errors } = await open(page, context, '/coach/training/t-here/here', width, height, [here, ...TRAININGS],
      [['t-here', [part(1, 'w1', 'Dynamic warm-up', 'Dry warm-up', 'warmup', 10), part(2, 'p4', 'Passing in pairs on the move', 'Passing & movement', 'passing', 15),
        part(3, 'g1', 'Free play', 'Game', 'game', 25)]]],
      [...SESSIONS, { id: 's-here', event_id: 't-here', session_type: 'training', title: 'Pressing triggers', session_date: null, training_type: null, notes: null }],
      [{ session_id: 's-here', squad_player_id: 'sq-1', status: 'present' }])
    await expect(page.getByRole('heading', { name: 'Today’s plan for 1 player' })).toBeVisible()
    await expect(page.getByText('2 parts don’t work with 1 player. Change them yourself.')).toBeVisible()
    await expect(page.getByRole('list', { name: 'Today’s plan' }).getByRole('article')).toHaveCount(3)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-here-plan-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, PANEL)
    expect(keyboard.missed).toEqual([])
    await page.getByRole('button', { name: 'Change', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Done: 1 here' })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-here-register-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`View and a closed training at ${width} px`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, '/coach/training/t-tue', width, height)
    // TRAK-456: the page's tabs took the step strip's place; on a phone the header's View folds into its "…" menu.
    await expect(page.getByRole('tablist', { name: 'This training' }).getByRole('tab')).toHaveCount(3)
    await headerAction(page, 'View')
    await expect(page).toHaveURL(/\/coach\/training\/t-tue\/view$/)
    await expect(page.getByRole('list', { name: 'Practices to run' }).getByRole('listitem')).toHaveCount(2)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-run-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const keyboard = await everyControlByKeyboard(page, '.trak-wide')
    expect(keyboard.missed).toEqual([])

    // TRAK-339: past trainings have their own page, from the button at the bottom of Training.
    await page.goto('/coach/training')
    await page.getByRole('button', { name: /^Past trainings/ }).click()
    await expect(page).toHaveURL(/\/coach\/training\/past$/)
    const past = page.getByRole('list', { name: 'Past trainings' }).getByRole('listitem')
    await expect(past).toHaveCount(1)
    // TRAK-591: a card as Upcoming trainings': the name and when, one badge; the whole card opens the training.
    await expect(past.first()).toContainText('Pressing zones')
    await expect(past.first().getByRole('button')).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-past-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    const pastKeys = await everyControlByKeyboard(page, '.trak-wide')
    expect(pastKeys.missed).toEqual([])
    await past.first().getByRole('link', { name: /Pressing zones/ }).click()
    await expect(page).toHaveURL(/\/coach\/training\/t-last$/)
    await expect(page.getByText('Closed').first()).toBeVisible()
    await headerAction(page, 'View log')
    // TRAK-426: Training and Matches are on, so the old Edit session is gone; the log is read only here.
    await expect(page.getByRole('dialog', { name: 'The log' }).getByText(/Attended/)).toBeVisible()
    await expect(page.getByRole('dialog', { name: 'The log' }).getByRole('link', { name: 'Edit log' })).toHaveCount(0)
    await page.waitForTimeout(600)
    await page.screenshot({ path: testInfo.outputPath(`training-closed-${width}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  // TRAK-339: a training that ended three hours ago waits on the card for its Notes.
  test(`Notes after a training at ${width} px`, async ({ page, context }, testInfo) => {
    const ended = Date.now() - 3 * 60 * MINUTE
    const done = { ...training('t-done', 'U16', 0, '18:00', 'Defending the box'),
      starts_at: new Date(ended - 90 * MINUTE).toISOString(), ends_at: new Date(ended).toISOString() }
    // TRAK-875: its register is taken, so Notes is the card's next step (with no register it is Take register).
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height, [done, ...TRAININGS], [],
      [...SESSIONS, { ...SESSIONS[0], id: 's-done', event_id: 't-done', title: 'Defending the box' }])
    // TRAK-584: Notes opens in a sheet from the card's split button.
    await expect(page.getByRole('region', { name: 'Next training' }).getByText('Defending the box')).toBeVisible()
    await page.getByRole('region', { name: 'Next training' }).getByRole('button', { name: 'Notes', exact: true }).click()
    const card = page.getByRole('dialog', { name: 'Notes' })
    await expect(card.getByText('Would you run this session again?')).toBeVisible()
    await card.getByRole('button', { name: 'Yes, with changes' }).click()
    await card.getByLabel('A note for next time').fill('Rondo grids too small.')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`training-notes-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-875 (Imad, 17 Dec): after a training the register is taken without opening the session: in a centred pop-up on
// a laptop (a sheet on a phone), with All here; Save turns it into "How did it go?". From the Next training card and
// from Past trainings' rows. English at 390 and 1,440 px, Greek at 2,560 px.
for (const [width, height, language] of [[390, 844, 'en'], [1440, 900, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-875: the register from the card and from Past trainings at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const ended = Date.now() - 3 * 60 * MINUTE
    const done = { ...training('t-done', 'U16', 0, '18:00', 'Defending the box'),
      starts_at: new Date(ended - 90 * MINUTE).toISOString(), ends_at: new Date(ended).toISOString() }
    const saved: unknown[] = []
    await page.route('**/rest/v1/rpc/take_event_register', route => { saved.push(route.request().postDataJSON()); return route.fulfill({ contentType: 'application/json', body: '"s-new"' }) })
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height, [done, ...TRAININGS])
    const words = language === 'el'
      ? { take: 'Παρουσίες', all: 'Όλοι παρόντες', save: 'Αποθήκευση παρουσιών', how: 'Πώς πήγε;' }
      : { take: 'Take register', all: 'All here', save: 'Save register', how: 'How did it go?' }
    const card = page.getByRole('region', { name: language === 'el' ? 'Επόμενη προπόνηση' : 'Next training' })
    await card.getByRole('button', { name: words.take, exact: true }).click()
    const pop = page.getByRole('dialog', { name: words.take })
    await expect(pop.getByRole('button', { name: words.all })).toBeVisible()
    // A centred card on a laptop; a sheet across a phone.
    const box = (await pop.boundingBox())!
    if (width >= 1024) expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(2)
    else expect(Math.round(box.width)).toBe(width)
    await pop.getByRole('button', { name: /Thierry Henry/ }).click()
    await pop.getByRole('button', { name: words.all }).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`875-register-${width}-${language}.png`) })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await pop.getByRole('button', { name: words.save }).click()
    await expect.poll(() => saved).toEqual([{ p_event_id: 't-done', p_present: ['sq-1', 'sq-2'] }])
    const how = page.getByRole('dialog', { name: words.how })
    await expect(how.getByRole('textbox')).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`875-how-${width}-${language}.png`) })
    await page.keyboard.press('Escape')
    await expect(how).toHaveCount(0)

    // Past trainings: the training without a register has Take register beside its row.
    await page.goto('/coach/training/past')
    const row = page.getByRole('list').getByRole('listitem').filter({ hasText: 'Defending the box' })
    await expect(row.getByRole('button', { name: words.take, exact: true })).toBeVisible()
    await expect(page.getByRole('list').getByRole('listitem').filter({ hasText: 'Pressing zones' }).getByRole('button')).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`875-past-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await row.getByRole('button', { name: words.take, exact: true }).click()
    await expect(page.getByRole('dialog', { name: words.take }).getByRole('button', { name: words.save })).toBeVisible()
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// Kostas, 29 Oct: a rehearsal coach's training had a whole session plan pasted as its name (1,000+ characters), and
// Today showed all of it. TRAK-653: Today left Home for the To-do (TRAK-606), which names the training in the line under
// each to-do. That line takes two lines at most, and a long name never widens the card or the page.
const PASTED = `How To Win Games${' '.repeat(40)}OBJECTIVES ORGANISATION ${'Players will develop their understanding of how to organise their team effectively. '.repeat(12)}`
const todayRoute = (page: Page, today: unknown[]) => page.route('**/rest/v1/coach_calendar_events*', route => {
  const type = new URL(route.request().url()).searchParams.get('event_type')
  const rows = type && type !== 'eq.training' ? [] : today
  return route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
})
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`Home at ${width} px: a training with a pasted 1,000-character name takes two lines in the To-do`, async ({ page, context }, testInfo) => {
    await todayRoute(page, [...TRAININGS.map(t => t.id === 't-tue' ? training('t-tue', 'U16', 0, '18:00', 'Receiving under pressure') : t),
      // TRAK-1010: yesterday's training keeps its register and notes on Home, and names its day.
      training('t-yesterday', 'U16', -1, '18:00', 'Receiving under pressure'), training('t-long', 'U14', 0, '19:45', PASTED)])
    const { unexpected, errors } = await open(page, context, '/coach/home', width, height)
    const todo = page.getByRole('region', { name: 'To-do' })
    await expect(todo.getByText(/How To Win Games/).first()).toBeVisible()
    await expect(todo.getByText(/Receiving under pressure, [A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}/).first()).toBeVisible()
    // Every line that names the long training: two lines high, the rest clipped (still read out). A short one shows whole.
    const lines = await todo.evaluate(root => [...root.querySelectorAll<HTMLElement>('li span, li button')]
      .filter(el => el.children.length === 0 && /How To Win Games|Receiving under pressure/.test(el.textContent ?? ''))
      .map(el => ({ long: el.textContent!.includes('How To Win Games'), lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
        clipped: el.scrollHeight > el.clientHeight + 1 })))
    expect(lines.filter(l => l.long).length).toBeGreaterThan(0)
    for (const line of lines.filter(l => l.long)) expect(line).toEqual({ long: true, lines: 2, clipped: true })
    for (const line of lines.filter(l => !l.long)) expect(line.clipped, 'a short name shows whole').toBe(false)
    await page.screenshot({ path: testInfo.outputPath(`home-todo-long-name-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// Kostas, 29 Oct: today's training at a glance, its practices and the total time, without Run it. TRAK-653: the Today
// card left Home (TRAK-606); today's plan is a to-do, and Preview plan shows the same parts and minutes in place.
for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`Home at ${width} px: today's training plan, previewed from the To-do`, async ({ page, context }, testInfo) => {
    // Receiving under pressure (planned) moved to today, 18:00. Games reads matches only: none here.
    await todayRoute(page, TRAININGS.map(t => t.id === 't-tue' ? training('t-tue', 'U16', 0, '18:00', 'Receiving under pressure') : t))
    const { unexpected, errors } = await open(page, context, '/coach/home', width, height)
    const todo = page.getByRole('region', { name: 'To-do' })
    const item = todo.getByRole('listitem').filter({ hasText: /Today.s training plan/ })
    await expect(item).toContainText('U16, Receiving under pressure')
    await item.getByRole('button', { name: 'Preview plan' }).click()
    const box = page.getByLabel('The plan')
    await expect(box.getByText('Warm-up: rondos 4v1', { exact: true })).toBeVisible()
    await expect(box.getByText('Pressing on the trigger', { exact: true })).toBeVisible()
    await expect(box.getByText('15 min', { exact: true })).toBeVisible()
    await expect(box.getByText('25 min', { exact: true })).toBeVisible()
    await expect(box.getByText('40 min', { exact: true })).toBeVisible()
    // TRAK-1058 (Imad, 29 Dec): the plan fills the row, under its words and its step, and no part's name wraps beside its drill.
    await page.waitForTimeout(400)
    const [card, row] = await Promise.all([box, item].map(el => el.evaluate(node => { const s = getComputedStyle(node), r = node.getBoundingClientRect(); return { outer: r.width, inner: r.width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) } })))
    expect(Math.abs(card.outer - row.inner)).toBeLessThanOrEqual(2)
    expect(await box.locator('dt').evaluateAll(names => names.filter(name => name.getClientRects().length && name.getBoundingClientRect().height > 1.6 * parseFloat(getComputedStyle(name).lineHeight)).length)).toBe(0)
    await expect(page.getByRole('link', { name: 'Run it' })).toHaveCount(0)
    await page.screenshot({ path: testInfo.outputPath(`home-todo-plan-${width}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

/** The texts in `scope` that a box clips top or bottom: the glyphs (a Range's box, the font's full height) reach past
 *  an ancestor that hides its overflow. Screen-reader-only text (a 1 px box) is clipped on purpose, so it's left out. */
const cutOff = (page: Page, scope: string) => page.locator(scope).evaluate(root => {
  const cut: string[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim()
    const parent = node.parentElement
    if (!text || !parent || parent.getBoundingClientRect().height <= 1) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const glyphs = range.getBoundingClientRect()
    for (let el: HTMLElement | null = parent; el && el !== root.parentElement; el = el.parentElement) {
      const style = getComputedStyle(el)
      if (style.overflowY === 'visible' && style.overflowX === 'visible') continue
      const box = el.getBoundingClientRect()
      if (glyphs.bottom > box.bottom + 0.5 || glyphs.top < box.top - 0.5) { cut.push(text); break }
    }
  }
  return cut
})

test('the side menu cuts no letter: on a laptop and in a phone’s menu (Kostas, 29 Oct)', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, '/coach/training', 1440, 900)
  // The sidebar's id is React's (":r9:-sidebar"), so it's matched as an attribute.
  const sidebar = `[id="${await page.getByRole('button', { name: 'Collapse sidebar' }).getAttribute('aria-controls')}"]`
  await expect(page.locator(sidebar).getByRole('button', { name: 'Training' })).toBeVisible()
  expect(await cutOff(page, sidebar)).toEqual([])

  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await expect(menu.getByRole('button', { name: 'Settings' })).toBeVisible()
  expect(await cutOff(page, '[role="dialog"]')).toEqual([])
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

// TRAK-415: below 1024 px the frame drew pages with no `.arc` around them, so Arc's parts there (Upcoming's badges,
// Add to training) lost Arc's colours and sizes. Any part from an Arc stylesheet must sit inside `.arc`.
const outsideArc = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[class]')]
  .filter(el => /(?:^|\s)_[A-Za-z]+_[a-z0-9]{4,6}_\d+/.test(el.getAttribute('class') ?? '') && !el.closest('.arc') && el.getBoundingClientRect().width > 0)
  .map(el => `${el.getAttribute('class')} "${(el.textContent ?? '').trim().slice(0, 30)}"`))

for (const [width, height] of [[390, 844], [820, 1180]] as const) {
  test(`TRAK-415 at ${width} px: Training's badges and Add to training keep Arc's styling`, async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, '/coach/training', width, height)
    await expect(page.getByRole('region', { name: 'Upcoming trainings' }).first().getByText('Plan ready')).toBeVisible()
    expect(await outsideArc(page)).toEqual([])
    await page.goto('/coach/training/drills/d/lib-pass-between-defenders')
    await expect(page.getByRole('button', { name: 'Add to training' })).toBeVisible()
    expect(await outsideArc(page)).toEqual([])
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-877 (Imad, 17 Dec): How long is Arc's Select, 10 to 60 minutes in steps of 5; a part's name is Arc's Inline edit;
// the Game part has no "Everyone plays" line. English and Greek at 390 px, English at 1,440 px, Greek at 2,560 px.
for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-877: How long and the part's name at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const words = language === 'el'
      ? { warmup: 'Ζέσταμα χωρίς μπάλα', howLong: 'Πόση ώρα;', rename: 'Μετονομασία', min: (m: number) => `${m} λ.`, next: 'Επόμενο', game: 'Παιχνίδι', part5: 'Μέρος 5 από 5' }
      : { warmup: 'Dry warm-up', howLong: 'How long?', rename: 'Rename', min: (m: number) => `${m} min`, next: 'Next', game: 'Game', part5: 'Part 5 of 5' }
    const { unexpected, errors } = await open(page, context, '/coach/training/t-thu/plan', width, height)
    const warmup = page.getByRole('region', { name: words.warmup })
    const length = warmup.getByRole('combobox', { name: words.howLong })
    // Its text holds the value twice: once for screen readers, once shown.
    await expect(length).toContainText(words.min(10))
    await length.click()
    const options = page.getByRole('option')
    await expect(options).toHaveText([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map(words.min))
    await page.waitForTimeout(300)
    await page.screenshot({ path: testInfo.outputPath(`877-how-long-${width}-${language}.png`) })
    await page.getByRole('option', { name: words.min(45) }).click()
    await expect(length).toContainText(words.min(45))
    // The Select hands focus back to its button a moment after it closes: wait for that before the next step.
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(length).toBeFocused()

    // Rename in place, by keyboard: Enter on the name, type, Enter saves.
    await warmup.getByRole('button', { name: `${words.rename}: ${words.warmup}` }).focus()
    await page.keyboard.press('Enter')
    const field = warmup.getByRole('textbox', { name: words.rename })
    await field.fill('Activation')
    await page.waitForTimeout(300)
    await page.screenshot({ path: testInfo.outputPath(`877-rename-${width}-${language}.png`) })
    await page.keyboard.press('Enter')
    const renamed = page.getByRole('region', { name: 'Activation' })
    await expect(renamed.getByRole('heading', { level: 2 })).toHaveText('Activation')
    // And by mouse: Escape leaves it as it was.
    await renamed.getByRole('button', { name: `${words.rename}: Activation` }).click()
    await renamed.getByRole('textbox', { name: words.rename }).fill('Something else')
    await page.keyboard.press('Escape')
    await expect(renamed.getByRole('heading', { level: 2 })).toHaveText('Activation')
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: new RegExp(`^${words.next}: `) }).click()
    const game = page.getByRole('region', { name: words.game })
    await expect(game.getByText(words.part5, { exact: true })).toBeVisible()
    await expect(page.getByText(/Everyone plays|Παίζουν όλοι/)).toHaveCount(0)
    await page.waitForTimeout(300)
    await page.screenshot({ path: testInfo.outputPath(`877-game-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-929 (Coach reimagined Drills 1/3, 19 Dec mockup): Drills opens closed, "Build a session" with the next training
// over every drill, grouped by kind. Opened, the builder fills four parts from the list (Add moves on to the next empty
// part; Swap in, In session, Undo, the bin and ±5 min), then Save to <day> saves the plan the training's page shows.
// A plan from the planner that doesn't fit the four parts opens in the planner, and nothing on Drills writes it.
// English at 390 and 1,440 px, Greek at 2,560 px.
for (const [width, height, language] of [[390, 844, 'en'], [1440, 900, 'en'], [2560, 1440, 'el']] as const) {
  const el = language === 'el'
  const w = el
    ? { build: 'Φτιάξτε μια προπόνηση', next: 'Επόμενη προπόνηση', all: 'Όλες οι ασκήσεις', noPlan: 'Χωρίς πλάνο', ready: 'Το πλάνο είναι έτοιμο',
        kinds: ['Προετοιμασία', 'Τεχνική', 'Δεξιότητα', 'Συνθήκες αγώνα'], more2: ['Ατομική δουλειά', 'Τερματοφύλακες'], search: 'Αναζήτηση ασκήσεων', parts: 'Τα μέρη της προπόνησης', choosing: 'Επιλογή', empty: 'Κενό',
        add: 'Προσθήκη', swapIn: 'Αντικατάσταση', inSession: 'Στην προπόνηση', undo: 'Αναίρεση', more: '5 λεπτά περισσότερα', less: '5 λεπτά λιγότερα',
        ofPlanned: 'από 90 λ. στο πλάνο', over: '5 λ. παραπάνω', added: (n: string) => `Προστέθηκε: ${n}.`, swapped: (n: string) => `Αντικαταστάθηκε με: ${n}.`,
        removed: (n: string) => `Αφαιρέθηκε: ${n}.`, remove: (n: string) => `Αφαίρεση: ${n}`, saveTo: (d: string) => `Αποθήκευση για ${d}`,
        savedTo: (d: string) => `Αποθηκεύτηκε στην προπόνηση (${d}).`, saved: 'Αποθηκεύτηκε', thePlan: 'Το πλάνο', planner: 'Άνοιγμα στον σχεδιασμό', close: 'Κλείσιμο',
        drills: { warm: 'Ζέσταμα σε κίνηση', pass: 'Πάσα και ακολουθώ', keep: 'Κράτα τη μπάλα', four: 'Τέσσερα τεταρτημόρια', score: 'Πάσες και μετά γκολ' } }
    : { build: 'Build a session', next: 'Next training', all: 'All drills', noPlan: 'No plan', ready: 'Plan ready',
        kinds: ['Get ready', 'Technical', 'Skill', 'Game related'], more2: ['Individual work', 'Goalkeeping'], search: 'Search drills', parts: 'The session\'s parts', choosing: 'Choosing', empty: 'Empty',
        add: 'Add', swapIn: 'Swap in', inSession: 'In session', undo: 'Undo', more: '5 minutes more', less: '5 minutes less',
        ofPlanned: 'of 90 min planned', over: 'Over by 5 min', added: (n: string) => `${n} added.`, swapped: (n: string) => `${n} swapped in.`,
        removed: (n: string) => `${n} removed.`, remove: (n: string) => `Remove ${n}`, saveTo: (d: string) => `Save to ${d}`,
        savedTo: (d: string) => `Saved to ${d}'s training.`, saved: 'Saved', thePlan: 'The plan', planner: 'Open in the planner', close: 'Close the builder',
        drills: { warm: 'Moving warm-up', pass: 'Pass and follow', keep: 'Keep the ball', four: 'Four corners', score: 'Pass then score' } }
  const day = new Intl.DateTimeFormat(language, { weekday: 'long', timeZone: 'UTC' }).format(Date.parse(`${TRAININGS[0].event_date}T12:00:00Z`))
  const toast = (page: Page, text: string) => page.locator('[data-sonner-toast]').filter({ hasText: text })

  test(`TRAK-929: Drills builds and saves the next training's session at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    if (el) await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const sent: { p_event_id: string; p_practices: Record<string, unknown>[] }[] = []
    page.on('request', req => { if (req.url().endsWith('/rest/v1/rpc/save_training_plan')) sent.push(req.postDataJSON()) })
    const { unexpected, errors } = await open(page, context, '/coach/training/drills', width, height)

    // Closed: the next training (Thursday's, U16), and the drills in rows (TRAK-935: six rows, five drills each here,
    // no drill twice).
    const start = page.getByRole('region', { name: w.build })
    const card = start.getByRole('button', { name: new RegExp(w.next) })
    await expect(card).toContainText(w.noPlan)
    const heading = page.getByRole('heading', { level: 2, name: new RegExp(`^${w.all}`) })
    const total = Number((await heading.textContent())!.replace(/\D/g, ''))
    expect(total).toBeGreaterThan(40)
    const drills = page.locator('a[href^="/coach/training/drills/d/"]')
    await expect(drills).toHaveCount(30)
    expect(new Set(await drills.evaluateAll(els => els.map(a => a.getAttribute('href')))).size).toBe(30)
    await expect(page.getByRole('heading', { level: 3 })).toHaveText([...w.kinds, ...w.more2].map(k => new RegExp(`^${k}\\d+$`)))
    await expect(page.getByRole('button', { name: new RegExp(`^${w.add}: `) })).toHaveCount(0)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`929-drills-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // Open: four empty parts, the first being chosen, and the list down to its kind.
    await card.click()
    await expect(page).toHaveURL(/[?&]build=t-thu/)
    const panel = page.getByRole('region', { name: w.next })
    const parts = panel.getByRole('list', { name: w.parts }).getByRole('button')
    await expect(parts).toHaveCount(4)
    await expect(parts.first()).toContainText(w.choosing)
    await expect(parts.nth(1)).toContainText(w.empty)
    await expect(panel).toContainText(w.ofPlanned)
    await expect(page.getByRole('heading', { level: 2, name: new RegExp(w.kinds[0]) })).toBeVisible()

    // Add fills the part and moves on to the next empty one.
    const add = (name: string) => page.getByRole('button', { name: `${w.add}: ${name}`, exact: true }).click()
    await add(w.drills.warm)
    await expect(toast(page, w.added(w.drills.warm))).toBeVisible()
    await expect(parts.nth(1)).toContainText(w.choosing)
    // TRAK-935: the search adds too: Enter takes the best match, highlighted as the coach types.
    await page.getByRole('button', { name: w.search }).click()
    await page.getByRole('combobox', { name: w.search }).fill(w.drills.pass)
    await expect(page.getByRole('option').first()).toContainText(w.drills.pass)
    await expect(page.getByRole('option').first()).toContainText(w.add)
    await page.keyboard.press('Enter')
    await expect(parts.nth(1)).toContainText(w.drills.pass)
    await add(w.drills.keep)
    await add(w.drills.score)
    await expect(panel.locator('.font-kit')).toHaveText('75')
    const keys = await everyControlByKeyboard(page, `section[aria-label="${w.next}"]`)
    expect(keys.count).toBeGreaterThanOrEqual(8)
    expect(keys.missed).toEqual([])

    // ±5 min on the part chosen (Game related, the last filled): over the training's 90 min, then back.
    for (let i = 0; i < 4; i++) await panel.getByRole('button', { name: w.more }).click()
    await expect(panel.getByText(w.over)).toBeVisible()
    await panel.getByRole('button', { name: w.less }).click()
    await expect(panel.getByText(w.over)).toHaveCount(0)

    // Swap in, In session, and Undo.
    await parts.nth(2).click()
    await expect(page.getByRole('button', { name: `${w.inSession}: ${w.drills.keep}` })).toBeDisabled()
    await page.getByRole('button', { name: `${w.swapIn}: ${w.drills.four}` }).click()
    await expect(parts.nth(2)).toContainText(w.drills.four)
    await toast(page, w.swapped(w.drills.four)).getByRole('button', { name: w.undo }).click()
    await expect(parts.nth(2)).toContainText(w.drills.keep)
    // The bin, and Undo.
    await panel.getByRole('button', { name: w.remove(w.drills.keep) }).click()
    await expect(parts.nth(2)).toContainText(w.choosing)
    await toast(page, w.removed(w.drills.keep)).getByRole('button', { name: w.undo }).click()
    await expect(parts.nth(2)).toContainText(w.drills.keep)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`929-builder-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // Save to Thursday: the plan the planner saves, then Saved until the next change.
    await panel.getByRole('button', { name: w.saveTo(day) }).click()
    await expect(toast(page, w.savedTo(day))).toBeVisible()
    await expect(panel.getByRole('button', { name: w.saved })).toBeDisabled()
    expect(sent.map(s => s.p_event_id)).toEqual(['t-thu'])
    expect(sent[0].p_practices.map(p => [p.part_type, p.trak_drill, p.minutes])).toEqual([
      ['warmup', 'lib-moving-warm-up', 15], ['passing', 'lib-pass-and-follow', 20], ['rondo', 'lib-keep-the-ball', 20], ['game', 'lib-pass-then-score', 35]])

    // The training's own page shows the same plan.
    await page.goto('/coach/training/t-thu?tab=plan')
    const plan = page.getByRole('list', { name: w.thePlan }).getByRole('listitem')
    await expect(plan).toHaveCount(5)
    // Review & share names each drill as the plan saved it, in English (TRAK-409), in either language.
    for (const [i, name] of ['Moving warm-up', 'Pass and follow', 'Keep the ball', 'Pass then score'].entries()) await expect(plan.nth(i + 1)).toContainText(name)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })

  test(`TRAK-929: a planner plan of five parts opens in the planner, untouched, at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    if (el) await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const five = ['warmup', 'passing', 'rondo', 'functional', 'game'].map((type, i) => ({ position: i + 1, name: `Drill ${i + 1}`, minutes: 15, how: '',
      tell: '', area: '', numbers: '', direction: '', targets: '', conditions: '', source: 'own', drill_id: null, library_session: null, part: `Part ${i + 1}`, part_type: type }))
    const writes: string[] = []
    page.on('request', req => { if (req.method() !== 'GET' && /training_plan|save_training_plan/.test(req.url())) writes.push(`${req.method()} ${req.url()}`) })
    const { unexpected, errors } = await open(page, context, '/coach/training/drills', width, height, TRAININGS, [['t-thu', five]])
    const card = page.getByRole('region', { name: w.build }).getByRole('button', { name: new RegExp(w.next) })
    await expect(card).toContainText(w.ready)
    await card.click()
    const panel = page.getByRole('region', { name: w.next })
    await expect(panel.getByRole('list', { name: w.parts }).getByRole('listitem')).toHaveCount(5)
    await expect(panel.getByRole('link', { name: w.planner })).toHaveAttribute('href', '/coach/training/t-thu?tab=plan')
    await expect(panel.getByRole('button', { name: w.saveTo(day) })).toHaveCount(0)
    await expect(page.getByRole('button', { name: new RegExp(`^${w.add}: `) })).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`929-planner-plan-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await panel.getByRole('button', { name: w.close }).click()
    await expect(page.getByRole('region', { name: w.build })).toBeVisible()
    await page.waitForTimeout(1000)
    expect(writes).toEqual([])
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
