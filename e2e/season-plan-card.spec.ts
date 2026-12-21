import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-361 (Season plan 13/18): Home's Season plan card in a real browser, on a laptop, a tablet and a phone. Folded it
// is one line; open it shows View plan, then (TRAK-923) the report line, the season objectives, Results and the player
// objectives; a reload keeps it open. Under All, one folded card per squad. Production build, synthetic intercepted backend.
const coachId = '97361000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>

// TRAK-549: a squad can have no plan yet ('none') or one not shared yet ('draft'); the rest are shared.
async function backend(context: BrowserContext, unexpected: string[], squads: string[], states: Record<string, 'none' | 'draft'> = {}) {
  const players: Row[] = squads.flatMap((squad, s) => ['Goalkeeper', 'Defender', 'Midfielder'].map((position, i) => ({
    id: `sq-${s}-${i}`, coach_user_id: coachId, player_name: `Synthetic Player ${squad} ${i + 1}`, position, age_group: squad,
    shirt_number: i + 1, status: 'active', linked_player_id: `child-${s}-${i}`, created_at: '2026-10-01T08:00:00Z',
  })))
  const plan = (squad: string): Row => ({ id: `plan-${squad}`, squad, starts_on: '2026-09-01', ends_on: '2027-06-30', shared_at: '2026-11-01T10:00:00Z',
    positions_known: 'yes', watch_rule: 't2', last_shared_at: '2026-11-01T10:00:00Z', unshared_parts: [], unshared_players: [],
    ...(states[squad] === 'draft' && { shared_at: null, last_shared_at: null }) })
  const user = { id: coachId, email: 'coach@card361.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-card361-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Synthetic Coach' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-361', coach_role: 'Head Coach', team: squads[0] }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'season_plan'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    // TRAK-312: the whole roster in one check; the ids still waiting.
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/season_plans' && method === 'GET') {
      const squad = url.searchParams.get('squad')?.replace(/^eq\./, '')
      return json(squads.filter(s => (!squad || s === squad) && states[s] !== 'none').map(plan))
    }
    if (path === '/rest/v1/season_objectives' && method === 'GET')
      return json([{ id: `so-${(url.searchParams.get('plan_id') ?? '').replace(/^eq\./, '')}`, place: 1, title: 'Stay compact', looks_like: '', status: 'open', created_at: '2026-09-01T08:00:00Z', retired_at: null }])
    // TRAK-362: one published match with two instructions, and a draft that never shows.
    if (path === '/rest/v1/coach_calendar_events' && method === 'GET') return json(['m-1', 'm-draft'].map((id, i) => ({
      id, coach_user_id: coachId, event_type: 'match', squad: squads[0], title: i ? 'vs Synthetic Draft' : 'vs Synthetic United', published: true,
      status: 'scheduled', starts_at: `2026-10-1${i}T15:00:00Z`, ends_at: `2026-10-1${i}T16:30:00Z`, event_date: `2026-10-1${i}`, start_time: '15:00',
      opponent: i ? 'Synthetic Draft' : 'Synthetic United', home_away: 'home', venue: 'Synthetic Park', competition: 'league' })))
    if (path === '/rest/v1/game_evaluations' && method === 'GET') return json([
      { event_id: 'm-1', saved_at: '2026-10-11T10:00:00Z', published_at: '2026-10-11T10:00:00Z', our_score: 2, their_score: 1, plan_worked: ['worked', 'partly'] },
      { event_id: 'm-draft', saved_at: '2026-10-12T10:00:00Z', published_at: null, our_score: 0, their_score: 0, plan_worked: [] }]
      .filter(e => { const asked = url.searchParams.get('event_id'); return !asked || asked.replace(/^(eq\.|in\.\()|\)$/g, '').split(',').includes(e.event_id) }))
    if (path === '/rest/v1/game_plans' && method === 'GET')
      // TRAK-363: the first instruction carries the squad's season objective.
      return json([{ event_id: 'm-1', saved_at: '2026-10-09T10:00:00Z', goals: [{ title: 'Press as one', looks_like: '', season_objective_id: `so-plan-${squads[0]}` }, { title: 'Win the second ball', looks_like: '' }] }])
    if (path === '/rest/v1/player_objectives') return json([{ id: 'po-1', squad_player_id: 'sq-0-1', title: 'Holds the line together', source: 'library', season_objective_id: null, created_at: '2026-11-01T08:00:00Z', status: 'open', retired_at: null }])
    if (path === '/rest/v1/objective_progress') return json([])
    if (path === '/rest/v1/rpc/stuck_player_objectives') return json([])
    // Every other read is empty: this is about the card, not the rest of Home.
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const foldOf = (page: Page, squad: string) => page.getByRole('region', { name: `${squad} season plan` }).locator('button[aria-expanded]').first()

for (const [width, height] of [[1280, 800], [834, 1112], [390, 844]] as const) {
  test(`the Season plan card at ${width} px: folds, opens, and stays open after a reload`, async ({ context, page }, testInfo) => {
    const unexpected: string[] = []
    await backend(context, unexpected, ['U16'])
    await page.setViewportSize({ width, height })
    await page.goto('/coach/home')
    const card = page.getByRole('region', { name: 'U16 season plan' })
    // TRAK-549: a green label, the weeks left, and the season as a line. TRAK-922: View plan once it's open.
    await expect(card.getByText('Shared 1 Nov', { exact: true })).toBeVisible()
    await expect(card.getByText(/^\d+ weeks? left$/)).toBeVisible()
    await expect(card.getByRole('img', { name: /^Season from \d+ \w+ to \d+ \w+, \d+ weeks? left$/ })).toBeVisible()
    await expect(foldOf(page, 'U16')).toHaveAttribute('aria-expanded', 'false')
    await expect(card.getByRole('button', { name: 'View plan' })).toHaveCount(0)
    await card.scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`card-folded-${width}.png`) })

    await foldOf(page, 'U16').click()
    await expect(card.getByRole('button', { name: 'View plan' })).toBeVisible()
    // TRAK-363: measured from the one published match that carried it; the draft never shows (TRAK-362).
    await expect(card.getByRole('region', { name: 'Season objectives' })).toContainText('Stay compact1 of 1worked')
    await expect(card.getByText('vs Synthetic United')).toBeVisible()
    await expect(card.getByText('vs Synthetic Draft')).toHaveCount(0)
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await card.scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`card-open-${width}.png`) })

    await page.reload()
    await expect(foldOf(page, 'U16')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('region', { name: 'U16 season plan' }).getByRole('button', { name: 'View plan' })).toBeVisible()
    expect(unexpected).toEqual([])
  })
}

test('under All, one folded card per squad, each opening on its own', async ({ context, page }, testInfo) => {
  const unexpected: string[] = []
  await backend(context, unexpected, ['U14', 'U16'])
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/coach/home')
  await expect(foldOf(page, 'U14')).toHaveAttribute('aria-expanded', 'false')
  await expect(foldOf(page, 'U16')).toHaveAttribute('aria-expanded', 'false')
  await foldOf(page, 'U16').click()
  await expect(foldOf(page, 'U16')).toHaveAttribute('aria-expanded', 'true')
  await expect(foldOf(page, 'U14')).toHaveAttribute('aria-expanded', 'false')
  expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
  await page.getByRole('region', { name: 'Season plans' }).scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('cards-all-1280.png') })
  expect(unexpected).toEqual([])
})

// TRAK-549 (Kostas's 21 Nov mockup): before it's shared the card is one line, its next step on it: Start for a squad with
// no plan, Continue for one not shared yet. Nothing to fold; no season bar; nothing scrolls sideways.
for (const [width, height] of [[1280, 800], [390, 844]] as const) {
  test(`not started and not shared yet at ${width} px: one line each, Start or Continue on it`, async ({ context, page }, testInfo) => {
    const unexpected: string[] = []
    await backend(context, unexpected, ['U14', 'U16'], { U14: 'none', U16: 'draft' })
    await page.setViewportSize({ width, height })
    await page.goto('/coach/home')
    for (const [squad, state, action] of [['U14', 'Not started', 'Start'], ['U16', 'Not shared yet', 'Continue']] as const) {
      const card = page.getByRole('region', { name: `${squad} season plan` })
      await expect(card.getByText(state, { exact: true })).toBeVisible()
      await expect(card.locator('button[aria-expanded]')).toHaveCount(0)
      await expect(card.getByRole('img', { name: /^Season from/ })).toHaveCount(0)
      // On the title's line: the button's middle falls within the title's height band.
      const [title, button] = [(await card.getByText(`${squad} season plan`, { exact: true }).boundingBox())!, (await card.getByRole('button', { name: action }).boundingBox())!]
      const middle = button.y + button.height / 2
      expect(middle, `${action} at ${Math.round(middle)}, title ${Math.round(title.y)}–${Math.round(title.y + title.height + 30)}`).toBeGreaterThan(title.y)
      expect(middle).toBeLessThan(title.y + title.height + 30)
      expect(button.x).toBeGreaterThan(title.x + title.width)
    }
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.getByRole('region', { name: 'Season plans' }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`cards-before-sharing-${width}.png`) })
    expect(unexpected).toEqual([])
  })
}

// Imad, 21 Dec: every row draws TRAK-549's pitch at its own shape: the centre circle is round, never stretched to the
// row's height, and the same size in a shared, a not started and a not shared yet row. On a phone, no pitch at all.
for (const [width, height] of [[1280, 800], [834, 1112], [390, 844]] as const) {
  test(`the pitch lines keep their shape in every season plan row at ${width} px`, async ({ context, page }, testInfo) => {
    const unexpected: string[] = []
    await backend(context, unexpected, ['U12', 'U14', 'U16'], { U14: 'none', U16: 'draft' })
    await page.setViewportSize({ width, height })
    await page.goto('/coach/home')
    const rows = page.getByRole('region', { name: 'Season plans' })
    await expect(rows.getByText('Not shared yet', { exact: true })).toBeVisible()
    const PITCH = 'svg[aria-hidden="true"]:has(circle, ellipse)'
    await expect(rows.locator(PITCH)).toHaveCount(3)
    for (const squad of ['U12', 'U14', 'U16']) {
      const pitch = page.getByRole('region', { name: `${squad} season plan` }).locator(PITCH)
      if (width < 768) { await expect(pitch).toBeHidden(); continue }
      const circle = (await pitch.locator('circle, ellipse').first().boundingBox())!
      expect(Math.abs(circle.width - circle.height), `${squad}: circle ${circle.width}×${circle.height}`).toBeLessThanOrEqual(1)
      expect(Math.round(circle.width), squad).toBe(70) // 68 across, plus the 2 px line
    }
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await rows.scrollIntoViewIfNeeded()
    await rows.screenshot({ path: testInfo.outputPath(`pitch-lines-${width}.png`) })
    expect(unexpected).toEqual([])
  })
}

// TRAK-923 (Coach reimagined 2/6, mockup 19 Dec): the open card. View plan in the header; the report line in pine, its
// points in order (past, due, coming) with the first due one labelled; each season objective with a block per match;
// Results as a count and cards, then All results; Player objectives in four groups of faces, a face opening the plan
// with that player. The clock is fixed on Friday 18 Dec 2026, so the plan shared on 1 Nov has report days due.
const WORDS = {
  en: { view: 'View plan', due: 'Report due', dueShort: 'Due', objectives: 'Season objectives', results: 'Results', players: 'Player objectives',
    worked: 'Stay compact1 of 1worked', counts: '1won0drawn0lost', won: 'Won', all: 'All results', face: 'Open Synthetic Player U16 2’s objectives' },
  el: { view: 'Προβολή πλάνου', due: 'Εκκρεμεί αναφορά', dueShort: '', objectives: 'Στόχοι σεζόν', results: 'Αποτελέσματα', players: '', worked: '', counts: '',
    won: 'Νίκη', all: 'Όλα τα αποτελέσματα', face: 'Άνοιξε τους στόχους: Synthetic Player U16 2' },
}
const NOW = new Date('2026-12-18T10:00:00')
for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [2560, 1440, 'en']] as const) {
  test(`TRAK-923: the open season plan at ${width} px (${language})`, async ({ context, page }, testInfo) => {
    const unexpected: string[] = []
    await backend(context, unexpected, ['U16'])
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    await page.clock.setFixedTime(NOW)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/home')
    const w = WORDS[language], phone = width < 1024
    const card = page.getByRole('region', { name: /U16/ }).first()
    await card.locator('button[aria-expanded]').first().click()
    const view = card.getByRole('button', { name: w.view, exact: true })
    await expect(view).toBeVisible()
    const line = card.locator('section.bg-brand')
    await expect(line).toBeVisible()
    // View plan is in the header, above the report line; on a phone it's at the row's right edge.
    const [v, l] = [(await view.boundingBox())!, (await line.boundingBox())!]
    expect(v.y + v.height).toBeLessThanOrEqual(l.y)
    if (phone) expect(l.x + l.width - (v.x + v.width)).toBeLessThanOrEqual(60)
    // View plan and the fold arrow stay whole inside the card (in Greek too: the weeks-left words wrap, never push them out).
    const c = (await card.boundingBox())!
    for (const b of [view, card.locator('button[aria-expanded][aria-label]').first()]) {
      const r = (await b.boundingBox())!
      expect(r.x).toBeGreaterThanOrEqual(c.x)
      expect(r.x + r.width, 'a header button runs past the card').toBeLessThanOrEqual(c.x + c.width - 8)
    }

    // The report line: past, then due, then coming; the first due one labelled, clear of its neighbours' numbers.
    const kinds = await line.locator('li[data-report]').evaluateAll(lis => lis.map(li => li.getAttribute('data-report')))
    expect(kinds.length).toBeGreaterThan(5)
    expect(kinds.join(' ')).toMatch(/^(past )*(due )+(coming ?)+$/)
    await expect(line).toContainText(`0${language === 'en' ? ' of ' : ' από '}${kinds.length}`)
    const label = line.locator('li[data-report="due"]').first().locator('span[aria-hidden="true"] > span:visible')
    await expect(label).toHaveText(phone && w.dueShort ? w.dueShort : phone ? /.+/ : w.due)
    const labelBox = (await label.boundingBox())!
    expect(labelBox.x).toBeGreaterThanOrEqual(l.x)
    expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(l.x + l.width)
    await clearOfNumbers(line)

    // Season objectives: a block per match that measured it.
    const objectives = card.getByRole('region', { name: w.objectives })
    if (w.worked) await expect(objectives).toContainText(w.worked)
    await expect(objectives.locator('i.bg-brand')).toHaveCount(1)

    // Results: the count, one card (the draft never shows), then All results with the season's count.
    const results = card.getByRole('region', { name: w.results })
    if (w.counts) await expect(results).toContainText(w.counts)
    await expect(results.getByRole('listitem')).toHaveCount(2)
    const won = results.getByText(w.won, { exact: true })
    await expect(won).toHaveCSS('color', await page.evaluate(() => `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--t-success').trim().split(/\s+/).join(', ')})`))
    // TRAK-915: a word, no box.
    await expect(won).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    const all = results.getByRole('link', { name: new RegExp(w.all) })
    await expect(all).toHaveAttribute('href', '/coach/matches/past')
    await expect(all).toContainText('1')

    // Player objectives: four groups, side by side from a laptop, two by two on a phone; the one held objective unrated.
    const groups = card.locator('li[data-group]')
    await expect(groups).toHaveCount(4)
    const tops = await groups.evaluateAll(lis => lis.map(li => Math.round(li.getBoundingClientRect().y)))
    expect(new Set(tops).size).toBe(phone ? 2 : 1)
    await expect(card.locator('li[data-group="unrated"] button')).toHaveCount(1)
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await card.scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`dropdown-${width}-${language}.png`), fullPage: true })

    await card.getByRole('button', { name: w.face, exact: true }).click()
    await expect(page).toHaveURL(/\/coach\/season-plan\?player=sq-0-1$/)
    expect(unexpected).toEqual([])
  })
}

// TRAK-923: the due label's yellow pill keeps clear of every report number beside it.
async function clearOfNumbers(line: Locator) {
  const pill = (await line.locator('li[data-report="due"] > span[aria-hidden="true"]').first().boundingBox())!
  const numbers = await line.locator('li[data-report] > span.tabular-nums').evaluateAll(spans => spans.map(s => s.getBoundingClientRect().toJSON() as DOMRect))
  expect(numbers.length).toBeGreaterThan(4)
  for (const n of numbers) expect(n.x >= pill.x + pill.width + 1 || n.x + n.width <= pill.x - 1, `the due label covers number ${JSON.stringify(n)}`).toBe(true)
}

// TRAK-923: the report due in the middle of a ten-report season (the live shape: three before the plan was shared,
// the fourth due) and the season's last report due, at the end of the line. Its label stays inside the card and clear
// of the numbers beside it, in English and in Greek. A later clock would outlive the synthetic session, so the
// seasons are placed around the fixed day.
const SEASONS = {
  middle: { starts_on: '2026-08-25', ends_on: '2027-05-30', eval_every: '4w', shared_eval_every: '4w', shared_at: '2026-12-01T10:00:00Z', kinds: /^(past ){3}due( coming){6}$/ },
  last: { starts_on: '2026-01-05', ends_on: '2026-12-18', eval_every: '4w', shared_eval_every: '4w', shared_at: '2026-12-01T10:00:00Z', kinds: /^(past )+due$/ },
}
const SHORT = { en: ['Due', 'Report due'], el: ['Τώρα', 'Εκκρεμεί αναφορά'] }
for (const [width, height, language, season] of [[390, 844, 'el', 'middle'], [390, 844, 'en', 'middle'], [390, 844, 'el', 'last'],
  [390, 844, 'en', 'last'], [1440, 900, 'el', 'middle'], [1440, 900, 'el', 'last']] as const) {
  test(`TRAK-923: the ${season} report due keeps its label inside the card and clear of its neighbours at ${width} px (${language})`, async ({ context, page }) => {
    const unexpected: string[] = []
    await backend(context, unexpected, ['U16'])
    const { kinds: shape, ...dates } = SEASONS[season]
    await context.route('**/rest/v1/season_plans*', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([{
      id: 'plan-U16', squad: 'U16', ...dates, positions_known: 'yes', watch_rule: 't2', last_shared_at: dates.shared_at, unshared_parts: [], unshared_players: [] }]) }))
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    await page.clock.setFixedTime(NOW)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/home')
    const card = page.getByRole('region', { name: /U16/ }).first()
    await card.locator('button[aria-expanded]').first().click()
    const line = card.locator('section.bg-brand')
    await expect(line.locator('li[data-report="due"]')).toHaveCount(1)
    const kinds = await line.locator('li[data-report]').evaluateAll(lis => lis.map(li => li.getAttribute('data-report')))
    expect(kinds.join(' ')).toMatch(shape)
    const label = line.locator('li[data-report="due"] span[aria-hidden="true"] > span:visible')
    await expect(label).toHaveText(SHORT[language][width < 1024 ? 0 : 1])
    // Clear of the phone's floating tab bar before anything is measured.
    await line.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const [b, l] = [(await label.boundingBox())!, (await line.boundingBox())!]
    expect(b.x).toBeGreaterThanOrEqual(l.x)
    expect(b.x + b.width).toBeLessThanOrEqual(l.x + l.width)
    // In the middle it sits between its neighbours' numbers; at the season's end it shifts inside the card and is drawn
    // over the number beside it, never mixed with it.
    if (season === 'middle') await clearOfNumbers(line)
    else expect(await line.locator('li[data-report="due"] > span[aria-hidden="true"]').evaluate(pill => {
      const box = pill.getBoundingClientRect()
      return [...pill.closest('ol')!.querySelectorAll('li[data-report] > span.tabular-nums')].map(n => n.getBoundingClientRect())
        .filter(n => n.right > box.left && n.left < box.right)
        .every(n => pill.contains(document.elementFromPoint(n.left + n.width / 2, n.top + n.height / 2)))
    })).toBe(true)
    expect(unexpected).toEqual([])
  })
}
