import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-924 (Coach reimagined 3/6, Imad 19 Dec): the top of the season plan. "U16 season plan" with "Shared 1 Sept"; the
// week ruler, a pine card with a pillar per week (3 reports sent, report 4 due, this week, 6 to come) and the orange Open
// reports; the season objective cards with their blocks, "5 of 7 worked". The pencil changes the schedule and the ruler
// redraws. A phone, a laptop and a 27-inch, in English and Greek, on 19 Dec 2026. Production build, synthetic backend.
const coachId = '97924000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
const SQUAD = ['Iker Casillas', 'Paolo Maldini', 'Alessandro Nesta', 'Andrea Pirlo', 'Xavi Hernandez', 'Andres Iniesta', 'Thierry Henry']

async function open(page: Page, context: BrowserContext, width: number, height: number, language: 'en' | 'el') {
  const unexpected: string[] = [], patches: Row[] = []
  const players: Row[] = SQUAD.map((name, i) => ({
    id: `sq-${i + 1}`, coach_user_id: coachId, player_name: name, position: i ? 'Midfielder' : 'Goalkeeper', age_group: 'U16', shirt_number: i + 1,
    status: 'active', linked_player_id: `child-${i + 1}`, created_at: '2026-09-01T08:00:00Z',
  }))
  let plan: Row = { id: 'plan-1', squad: 'U16', starts_on: '2026-09-01', ends_on: '2027-05-30', eval_every: '4w', shared_eval_every: '4w',
    shared_at: '2026-09-01T08:00:00Z', last_shared_at: '2026-09-01T08:00:00Z', positions_known: 'yes', unshared_parts: [], unshared_players: [] }
  const objective = (id: string, place: number, title: string, looks_like: string, phase: string) =>
    ({ id, plan_id: 'plan-1', place, title, looks_like, phase, status: 'open', created_at: '2026-09-01T08:00:00Z', retired_at: null })
  const objectives = [
    objective('so-1', 1, 'Win it back within 5 seconds', 'The nearest three press the moment we lose it.', 'transition'),
    objective('so-2', 2, 'Play through the middle', 'Show between the lines and play forward.', 'in_possession'),
    objective('so-3', 3, 'Own the set pieces', 'Everyone knows their job at corners and free kicks.', 'set_pieces'),
  ]
  // Seven published matches: so-1 in each (Worked in five), so-2 in the first four (Worked in two), so-3 in none.
  const matches = Array.from({ length: 7 }, (_, i) => {
    const day = `2026-${String(9 + Math.floor(i / 2)).padStart(2, '0')}-${i % 2 ? '19' : '05'}`
    return { id: `m-${i + 1}`, squad: 'U16', title: `vs Opponent ${i + 1}`, published: true, status: 'scheduled', starts_at: `${day}T10:00:00Z`,
      ends_at: `${day}T11:30:00Z`, event_date: day, start_time: '10:00', opponent: `Opponent ${i + 1}`, home_away: 'home', venue: null, competition: null }
  })
  const user = { id: coachId, email: 'coach@plan924.test', email_confirmed_at: '2026-09-01T00:00:00Z',
    created_at: '2026-09-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00Z'))
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (lang === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-plan924-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method(), select = url.searchParams.get('select') ?? ''
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Synthetic Coach', language }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-924', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'season_plan', 'games'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/season_plans' && method === 'GET') return json([plan])
    if (path === '/rest/v1/season_plans' && method === 'PATCH') {
      const body = req.postDataJSON()
      patches.push(body)
      plan = { ...plan, ...body, unshared_parts: ['evaluation'] }
      return route.fulfill({ status: 204, body: '' })
    }
    if (path === '/rest/v1/season_objectives' && method === 'GET') return json(objectives)
    // Reports 1–3 sent (the last closed day is 15 Nov), so report 4, on 13 Dec, is due.
    if (path === '/rest/v1/season_evaluations') return json([{ id: 'ev-3', plan_id: 'plan-1', due_on: '2026-11-15', closed_at: '2026-11-16T09:00:00Z' }])
    if (path === '/rest/v1/coach_calendar_events' && method === 'GET') return json(matches)
    if (path === '/rest/v1/game_evaluations' && select.includes('published_at')) {
      return json(matches.map(m => ({ event_id: m.id, saved_at: m.ends_at, published_at: m.ends_at, our_score: 2, their_score: 1 })))
    }
    if (path === '/rest/v1/game_evaluations' && select.includes('plan_worked')) {
      return json(matches.map((m, i) => ({ event_id: m.id, plan_worked: [i < 5 ? 'worked' : 'partly', ...(i < 4 ? [i < 2 ? 'worked' : 'didnt'] : [])] })))
    }
    if (path === '/rest/v1/game_plans' && select.includes('goals')) {
      return json(matches.map((m, i) => ({ event_id: m.id, goals: [{ season_objective_id: 'so-1', text: 'Press' }, ...(i < 4 ? [{ season_objective_id: 'so-2', text: 'Through' }] : [])] })))
    }
    // Every other read is empty: this is about the top of the season plan's page.
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  await page.setViewportSize({ width, height })
  await page.goto('/coach/season-plan')
  return { unexpected, patches }
}

const WORDS = {
  en: { title: 'U16 season plan', shared: 'Shared 1 Sept', season: 'Season', rhythm: 'Report every 4 weeks, on Sunday', due: 'Report due', dueShort: 'Due',
    open: 'Open reports', edit: 'Edit schedule', every: 'Report day every', six: '6 weeks', save: 'Save', worked: '5 of 7worked', worked2: '2 of 4worked',
    none: 'No match yet', tag: 'Transition', weeks: 'Report weeks this season' },
  el: { title: 'Πλάνο σεζόν U16', shared: 'Στάλθηκε 1 Σεπ', season: 'Σεζόν', rhythm: 'Αναφορά κάθε 4 εβδομάδες, την Κυριακή', due: 'Εκκρεμεί αναφορά', dueShort: 'Τώρα',
    open: 'Άνοιγμα αναφορών', edit: 'Επεξεργασία προγράμματος', every: 'Ημέρα αναφοράς κάθε', six: '6 εβδομάδες', save: 'Αποθήκευση', worked: '5 από 7λειτούργησε',
    worked2: '2 από 4λειτούργησε', none: 'Κανένας αγώνας ακόμα', tag: 'Μετάβαση', weeks: 'Εβδομάδες αναφορών της σεζόν' },
} as const
const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const bg = (page: Page, selector: string) => page.locator(selector).first().evaluate(el => getComputedStyle(el).backgroundColor)

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-924: the season plan's ruler and objective cards at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    const w = WORDS[language]
    const laptop = width >= 1024
    const { unexpected, patches } = await open(page, context, width, height, language)

    // The squad in the title, and beside it the shared word with its dot.
    await expect(page.getByRole('heading', { level: 1, name: w.title })).toBeVisible()
    await expect(page.getByText(w.shared, { exact: true })).toBeVisible()

    // The ruler: its dates and rhythm, one pillar per week from the week of 1 Sept to the week of 30 May.
    const ruler = page.getByRole('region', { name: w.season, exact: true })
    await expect(ruler.getByText(w.rhythm, { exact: true })).toBeVisible()
    const weeks = ruler.getByRole('list', { name: w.weeks }).locator('li')
    await expect(weeks).toHaveCount(39)
    // Once the reports are read: three sent, report 4 due, this week (14–20 Dec) highlighted, six to come.
    await expect(ruler.locator('li[data-week="sent"]')).toHaveCount(3)
    const kinds = await weeks.evaluateAll(els => els.map(el => el.getAttribute('data-week')))
    expect(kinds.filter(k => k === 'due')).toHaveLength(1)
    expect(kinds.filter(k => k === 'coming')).toHaveLength(6)
    expect(kinds.indexOf('today')).toBe(15) // the 16th week: 31 Aug + 15 weeks = 14 Dec
    await expect(ruler.getByText(laptop ? w.due : w.dueShort, { exact: true })).toBeVisible()
    expect(await bg(page, 'li[data-week="due"] i')).toBe('rgb(234, 179, 8)')
    // The due pill keeps clear of the report numbers beside it (in Greek too: a short word on a phone).
    const pill = (await ruler.locator('li[data-week="due"] > span[aria-hidden="true"]:has(> span)').boundingBox())!
    const numbers = await ruler.locator('li[data-week] > span[aria-hidden="true"]').evaluateAll(els =>
      els.filter(el => /^\d+$/.test(el.textContent ?? '')).map(el => el.getBoundingClientRect().toJSON() as DOMRect))
    expect(numbers.length).toBeGreaterThan(4)
    for (const n of numbers) expect(n.x >= pill.x + pill.width + 1 || n.x + n.width <= pill.x - 1, `the due pill covers number ${JSON.stringify(n)}`).toBe(true)
    // Nine months named under the pillars, all inside the card; no "Today", no "weeks left".
    const card = (await ruler.boundingBox())!
    const labels = await ruler.locator('li span[aria-hidden="true"]').evaluateAll(els => els.map(el => el.getBoundingClientRect()).map(r => [r.left, r.right]))
    expect(labels.every(([left, right]) => left >= card.x - 1 && right <= card.x + card.width + 1)).toBe(true)
    await expect(ruler).not.toContainText(/Today|weeks left|Σήμερα/)

    // Open reports, the orange one: beside the pencil on a laptop, full width under the ruler on a phone.
    const reports = ruler.getByRole('button', { name: w.open }).locator('visible=true')
    await expect(reports).toHaveCount(1)
    expect(await reports.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(255, 107, 53)')
    const openBox = (await reports.boundingBox())!, pencil = (await ruler.getByRole('button', { name: w.edit }).boundingBox())!
    const pillars = (await ruler.getByRole('list', { name: w.weeks }).boundingBox())!
    if (laptop) {
      expect(Math.abs((openBox.y + openBox.height / 2) - (pencil.y + pencil.height / 2))).toBeLessThanOrEqual(1)
      expect(openBox.x).toBeGreaterThan(pencil.x)
    } else {
      expect(openBox.y).toBeGreaterThan(pillars.y + pillars.height - 1)
      expect(Math.abs(openBox.width - pillars.width)).toBeLessThanOrEqual(1)
    }

    // The objective cards: a grey tag, the title, the blocks and "5 of 7 worked"; three across on a laptop, one column on a phone.
    const cards = page.getByRole('region', { name: language === 'en' ? 'Season objectives' : 'Στόχοι σεζόν' }).getByRole('listitem')
    await expect(cards).toHaveCount(3)
    await expect(cards.nth(0)).toContainText(w.worked)
    await expect(cards.nth(1)).toContainText(w.worked2)
    await expect(cards.nth(2)).toContainText(w.none)
    await expect(cards.nth(0).locator('i')).toHaveCount(7)
    await expect(cards.nth(0).getByText(w.tag, { exact: true })).toBeVisible()
    const tops = await cards.evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().top)))
    if (laptop) expect(new Set(tops).size).toBe(1)
    else expect(tops).toEqual([...tops].sort((a, b) => a - b))
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`924-top-${width}-${language}.png`) })
    await page.screenshot({ path: testInfo.outputPath(`924-page-${width}-${language}.png`), fullPage: true })

    // The pencil changes the schedule; back on the plan, the ruler redraws: every 6 weeks is six reports.
    await ruler.getByRole('button', { name: w.edit }).click()
    await page.getByRole('combobox', { name: w.every }).click()
    await page.getByRole('option', { name: w.six }).click()
    await page.getByRole('button', { name: w.save, exact: true }).click()
    await expect.poll(() => patches.length).toBe(1)
    expect(patches[0]).toEqual({ eval_every: '6w' })
    const after = page.getByRole('region', { name: w.season, exact: true }).getByRole('list', { name: w.weeks })
    await expect(after).toBeVisible()
    await expect.poll(() => after.locator('li:not([aria-hidden])').count()).toBe(6)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`924-six-weeks-${width}-${language}.png`) })
    expect(unexpected).toEqual([])
  })
}
