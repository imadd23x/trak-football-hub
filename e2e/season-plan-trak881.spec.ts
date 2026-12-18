import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-881 (Coach mockup 10/13, Imad 17 Dec): the season plan. Positions is the line-up's dark pitch, each line an Arc
// Avatar group sized with the pitch; a line opens a 520 px pop-up with Arc's Presence stack, where Add moves a player in
// and saves at once. The page is one column: Positions, then Player objectives. Edit objectives is a 520 px pop-up.
// Report day every is a Select of 4 to 12 weeks, 10 included, and Edit schedule lists the report days under its form.
// A phone, a laptop and a 27-inch, in English and Greek. Production build, synthetic intercepted backend.
const coachId = '97881000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
const SQUAD: [string, string | null][] = [
  ['Iker Casillas', 'Goalkeeper'], ['Paolo Maldini', 'Defender'], ['Alessandro Nesta', 'Defender'], ['Andrea Pirlo', 'Midfielder'],
  ['Xavi Hernandez', 'Midfielder'], ['Andres Iniesta', 'Midfielder'], ['Thierry Henry', 'Attacker'], ['Ronaldo Nazario', 'Attacker'],
  ['Francesco Totti', null],
]

async function open(page: Page, context: BrowserContext, width: number, height: number, language: 'en' | 'el') {
  const unexpected: string[] = [], saves: Row[] = [], patches: Row[] = []
  const players: Row[] = SQUAD.map(([name, position], i) => ({
    id: `sq-${i + 1}`, coach_user_id: coachId, player_name: name, position, age_group: 'U16', shirt_number: i + 1, status: 'active',
    linked_player_id: `child-${i + 1}`, created_at: '2026-10-01T08:00:00Z',
  }))
  let plan: Row = { id: 'plan-1', squad: 'U16', starts_on: '2026-09-01', ends_on: '2027-05-30', eval_every: '4w', shared_eval_every: '4w',
    shared_at: '2026-09-01T08:00:00Z', last_shared_at: '2026-09-01T08:00:00Z', positions_known: 'yes', unshared_parts: [], unshared_players: [] }
  const objectives: Row[] = [
    { id: 'so-1', plan_id: 'plan-1', place: 1, title: 'Win it back within 5 seconds', looks_like: 'The nearest three press the moment we lose it.', phase: 'transition', status: 'open', created_at: '2026-09-01T08:00:00Z', retired_at: null },
    { id: 'so-2', plan_id: 'plan-1', place: 2, title: 'Play through the middle', looks_like: 'Show between the lines and play forward.', phase: 'in_possession', status: 'open', created_at: '2026-09-01T08:00:00Z', retired_at: null },
  ]
  const user = { id: coachId, email: 'coach@plan881.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (lang === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-plan881-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Synthetic Coach', language }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-881', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'season_plan'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/rpc/save_player_position_and_roles') {
      const body = req.postDataJSON()
      saves.push(body)
      const row = players.find(p => p.id === body.p_squad_player_id)!
      row.position = body.p_position
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/rest/v1/season_plans' && method === 'GET') return json([plan])
    if (path === '/rest/v1/season_plans' && method === 'PATCH') {
      const body = req.postDataJSON()
      patches.push(body)
      plan = { ...plan, ...body, unshared_parts: ['evaluation'] }
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/rest/v1/season_objectives' && method === 'GET') return json(objectives)
    // Every other read is empty: this is about the season plan's page, not the rest of the app.
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  await page.setViewportSize({ width, height })
  await page.goto('/coach/season-plan')
  return { unexpected, saves, patches }
}

const WORDS = {
  en: { positions: 'Positions', players: 'Player objectives', defenders: 'Defenders', add: 'Move Andrea Pirlo to Defenders', done: 'Done', rest: 'Rest of the squad',
    editObjectives: 'Edit objectives', objectives: 'Season objectives', editSchedule: 'Edit schedule', every: 'Report day every', ten: '10 weeks', twelve: '12 weeks',
    reportDays: 'Report days', save: 'Save', noPosition: 'No position yet · 1' },
  el: { positions: 'Θέσεις', players: 'Στόχοι παικτών', defenders: 'Αμυντικοί', add: 'Andrea Pirlo: μετακίνηση στους Αμυντικοί', done: 'Τέλος', rest: 'Υπόλοιπη ομάδα',
    editObjectives: 'Επεξεργασία στόχων', objectives: 'Στόχοι σεζόν', editSchedule: 'Επεξεργασία προγράμματος', every: 'Ημέρα αναφοράς κάθε', ten: '10 εβδομάδες', twelve: '12 εβδομάδες',
    reportDays: 'Ημέρες αναφοράς', save: 'Αποθήκευση', noPosition: 'Χωρίς θέση ακόμα · 1' },
} as const
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-881: the season plan at ${width} px (${language}): the pitch, a line's pop-up, Add, the objectives pop-up, 10 weeks`, async ({ page, context }, testInfo) => {
    const w = WORDS[language]
    const laptop = width >= 1024
    const { unexpected, saves, patches } = await open(page, context, width, height, language)
    await expect(page.getByRole('heading', { level: 2, name: w.positions, exact: true })).toBeVisible()

    // One column: Player objectives starts under Positions, at the same left edge (N1).
    const positions = await box(page, 'section[aria-labelledby="plan-positions"]'), players = await box(page, 'section[aria-labelledby="plan-players"]')
    expect(players.y).toBeGreaterThan(positions.y + positions.height - 1)
    expect(Math.abs(players.x - positions.x)).toBeLessThanOrEqual(1)

    // The dark pitch, four lines with their counts, attack at the top; the faces grow with the pitch (13% of it).
    const pitch = await box(page, `[role="group"][aria-label="${w.positions}"]`)
    expect(pitch.width).toBeLessThanOrEqual(520)
    const lines = await page.locator('[data-line]').evaluateAll(els => els.map(el => [el.getAttribute('data-line'), el.getAttribute('aria-label'), Math.round(el.getBoundingClientRect().top)] as const))
    expect(lines.map(([line]) => line)).toEqual(['Attacker', 'Midfielder', 'Defender', 'Goalkeeper'])
    expect(lines.map(([, , top]) => top)).toEqual([...lines.map(([, , top]) => top)].sort((a, b) => a - b))
    expect(lines.find(([line]) => line === 'Defender')![1]).toBe(`${w.defenders} · 2`)
    const face = await page.locator('[data-line="Defender"] [role="img"]').first().boundingBox()
    expect(face!.width).toBeGreaterThanOrEqual(36)
    expect(face!.width).toBeLessThanOrEqual(72.5)
    expect(Math.abs(face!.width - Math.min(72, Math.max(36, pitch.width * 0.13)))).toBeLessThanOrEqual(1)
    // The one with no position yet stays under the pitch.
    await expect(page.getByRole('region', { name: w.noPosition }).getByRole('button', { name: /Francesco Totti/ })).toBeVisible()
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`881-plan-${width}-${language}.png`), fullPage: true })

    // A line's pop-up: who is in it (the Presence stack), then the rest of the squad, each with Add. 520 px on a laptop.
    await page.locator('[data-line="Defender"]').click()
    const sheet = page.getByRole('dialog', { name: w.defenders })
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('button', { name: new RegExp(`^${w.defenders}, 2 `) })).toBeVisible()
    await expect(sheet.getByRole('heading', { name: w.rest })).toBeVisible()
    if (laptop) expect((await sheet.boundingBox())!.width).toBeLessThanOrEqual(521)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`881-line-${width}-${language}.png`) })
    await sheet.getByRole('button', { name: w.add }).click()
    await expect.poll(() => saves.length).toBe(1)
    expect(saves[0]).toMatchObject({ p_squad_player_id: 'sq-4', p_position: 'Defender', p_also_plays: [] })
    await expect(sheet.getByRole('button', { name: new RegExp(`^${w.defenders}, 3 `) })).toBeVisible()
    await expect(sheet.getByRole('list', { name: w.defenders }).getByText('Andrea Pirlo')).toBeVisible()
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`881-line-added-${width}-${language}.png`) })
    await sheet.getByRole('button', { name: w.done, exact: true }).click()
    await expect(sheet).toHaveCount(0)
    await expect(page.locator('[data-line="Defender"]')).toHaveAttribute('aria-label', `${w.defenders} · 3`)

    // Edit objectives: a 520 px pop-up on a laptop.
    await page.getByRole('button', { name: w.editObjectives }).click()
    const all = page.getByRole('dialog', { name: w.objectives })
    await expect(all).toBeVisible()
    if (laptop) expect((await all.boundingBox())!.width).toBeLessThanOrEqual(521)
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`881-objectives-${width}-${language}.png`) })
    await page.keyboard.press('Escape')
    await expect(all).toHaveCount(0)

    // Edit schedule: Report day every is a Select of 4 to 12 weeks; 10 weeks saves, and the report days follow it.
    await page.getByRole('button', { name: w.editSchedule }).click()
    const every = page.getByRole('combobox', { name: w.every })
    await expect(every).toBeVisible()
    const days = page.getByRole('region', { name: w.reportDays }).locator('li')
    await expect(days).toHaveCount(10) // every 4 weeks, counted back from 30 May to 20 Sept
    await every.click()
    await expect(page.getByRole('option')).toHaveText(['4', '6', '8', '10', '12'].map(n => language === 'en' ? `${n} weeks` : `${n} εβδομάδες`))
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`881-every-${width}-${language}.png`) })
    await page.getByRole('option', { name: w.ten }).click()
    await expect(every).toContainText(w.ten)
    await expect(days).toHaveCount(4) // 30 May, 21 Mar, 10 Jan, 1 Nov; 23 Aug is before the season
    await expect(page.getByRole('region', { name: w.reportDays }).locator('li[data-day="2027-05-30"]')).toBeVisible()
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`881-schedule-${width}-${language}.png`), fullPage: true })
    await page.getByRole('button', { name: w.save, exact: true }).click()
    await expect.poll(() => patches.length).toBe(1)
    expect(patches[0]).toEqual({ eval_every: '10w' })
    expect(unexpected).toEqual([])
  })
}
