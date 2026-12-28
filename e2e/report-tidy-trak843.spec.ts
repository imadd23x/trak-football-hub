import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { openedReport, reportCards } from './parent-reports'

// TRAK-843 (Coach fixes 4/6): the report laid out like Arc's Metrics dashboard, in a real browser. A tile per rating
// band and the overall, each its word and up, down or level; one chart under them that follows the selected tile; then
// an even grid of the parts with something to show, two columns on a laptop and one on a phone, each row level. The
// coach, the player and the parent; a report with the IDP (four rating bands, the player's words, homework) and an older
// one (six areas). Production build, synthetic intercepted backend. Test people are footballers.
const coachId = '97843000-0000-4000-8000-000000000001', pedri = '97843000-0000-4000-8000-000000000002'
const parentId = '97843000-0000-4000-8000-000000000003'
type Row = Record<string, unknown>
const four = (day: string, technical: number, tactical: number, physical: number, attitude: number) =>
  ({ id: `a-${day}`, day, technical, tactical, physical, attitude, work_rate: null, coachability: null, scale: 'bands' })
const six = (day: string, v: number[]) => {
  const [work_rate, technical, physical, coachability, attitude, tactical] = v
  return { id: `a-${day}`, day, work_rate, technical, physical, coachability, attitude, tactical }
}
const match = (event_id: string, day: string, opponent: string, home_away: string, our: number, their: number, job: string,
  did_job: string | null, against: string | null) =>
  ({ event_id, day, opponent, home_away, our_score: our, their_score: their, job, played: !!did_job, did_job, against_expectation: against })
const IDP = {
  squad_player_id: 'sq-843', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-10-26',
  report_day: '2026-12-06', last_report_day: '2026-10-25', before_season: null, scale: 'bands',
  // Overall Steady (5.5) to Good (7): Technical and Tactical up, Physical down, Attitude up to Exceptional.
  assessments: [four('2026-09-13', 5, 5, 5, 5), four('2026-10-25', 6, 5, 5, 6), four('2026-12-06', 8, 7, 3, 10)],
  report_days: ['2026-09-13', '2026-10-25', '2026-12-06', '2027-01-17'],
  matches: [match('m-1', '2026-11-08', 'Sevilla', 'home', 2, 1, 'Find the half-space', 'yes', 'above'),
    match('m-2', '2026-11-22', 'Valencia', 'away', 0, 0, 'Press their six', 'partly', 'met'),
    match('m-3', '2026-11-29', 'Villarreal', 'home', 1, 1, 'Switch the play early', null, null)],
  objectives: [
    { id: 'po-1', title: 'Scan before you receive', at_last_report: 'some_progress', now: 'on_track', source: 'own', player_word: 'some_progress' },
    { id: 'po-2', title: 'Play forward on the half-turn', at_last_report: null, now: 'not_yet', source: 'player' }],
  trainings: { attended: 5, total: 6 },
  next_period: { from: '2026-12-07', to: '2027-01-17' },
  next_objectives: [{ id: 'po-1', title: 'Scan before you receive', source: 'own' }, { id: 'po-3', title: 'Win the first header', source: 'player' }],
  homework: [{ id: 'hw-1', area: 'physical', drill: 'skipping', per_week: 3, ends_on: '2027-01-17' }],
  last_homework: [{ area: 'technical', drill: 'wall-passes', per_week: 2, done: 9, total: 12 }],
}
const familyCopy = (() => {
  const { homework: _h, last_homework: _l, ...rest } = IDP
  return { ...rest, matches: IDP.matches.map(({ job: _job, did_job: _did, ...m }) => m) }
})()
// Before the IDP: six areas, no report days kept, no words, no homework.
const OLDER = {
  squad_player_id: 'sq-843', player_name: 'Pedri González', squad: 'U16', season_starts_on: '2026-08-01', period_from: '2026-09-28',
  report_day: '2026-10-25', last_report_day: '2026-09-27', before_season: null,
  assessments: [six('2026-08-30', [6, 6, 7, 7, 5, 5]), six('2026-09-27', [7, 7, 7, 8, 6, 6]), six('2026-10-25', [8, 7, 7, 9, 8, 7])],
  matches: [], objectives: [{ id: 'o1', title: 'Talk to the back line at every set piece', at_last_report: 'some_progress', now: 'on_track' }],
  trainings: { attended: 7, total: 8 },
}
const NOTE = 'Brave on the ball all month.'
const sent = (evaluation_id: string, report: Row, note = NOTE) => ({ evaluation_id, sent_at: `${report.report_day}T18:00:00Z`, report, note })
const sentToFamily = [sent('ev-dec', familyCopy, 'A brave month for Pedri.')]

async function backend(context: BrowserContext, as: 'coach' | 'player' | 'parent', unexpected: string[]) {
  const me = as === 'coach' ? coachId : as === 'player' ? pedri : parentId
  const user = { id: me, email: `${as}@report843.test`, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: me, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-report843', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const rows = (all: unknown[]) => json(req.headers()['accept']?.includes('vnd.pgrst.object') ? all[0] ?? null : all)
    const path = url.pathname, method = req.method()
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/profiles') {
      if (as === 'coach') return rows([{ id: coachId, user_id: coachId, role: 'coach', full_name: 'Xabi Alonso' }])
      if (as === 'player') return rows([{ id: pedri, user_id: pedri, role: 'player', full_name: 'Pedri González' }])
      if ((url.searchParams.get('user_id') ?? '') === `eq.${parentId}`) return rows([{ id: parentId, user_id: parentId, role: 'parent', full_name: 'Fernando González', nationality: null }])
      if ((url.searchParams.get('user_id') ?? '').includes(coachId)) return rows([{ user_id: coachId, full_name: 'Xabi Alonso' }])
      return rows([{ user_id: pedri, full_name: 'Pedri González' }])
    }
    if (path === '/rest/v1/coach_details') return rows([{ user_id: coachId, organization_id: 'org-843', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return rows([{ id: 'org-843', name: 'Crescent Park', time_zone: 'Europe/Madrid' }])
    if (path === '/rest/v1/squad_players') return rows([{ id: 'sq-843', coach_user_id: coachId, player_name: 'Pedri González', position: 'Midfielder',
      age_group: 'U16', shirt_number: 8, status: 'active', linked_player_id: pedri, created_at: '2026-08-01T08:00:00Z' }])
    if (path === '/rest/v1/rpc/feature_on') return json(['season_plan', 'idp'].includes(req.postDataJSON()?.p_feature))
    // The family's look with the IDP; the player frame stays off, so the player reads the family report page.
    if (path === '/rest/v1/rpc/family_feature_on') return json(!['player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/season_plans' && method === 'GET') return json([{ id: 'plan-1', squad: 'U16', starts_on: '2026-08-01', ends_on: '2027-06-30',
      shared_at: '2026-08-01T08:00:00Z', unshared_parts: [], unshared_players: [], eval_every: '6w' }])
    if (path === '/rest/v1/season_evaluations' && method === 'GET') return json([
      { id: 'ev-oct', plan_id: 'plan-1', due_on: '2026-10-25', closed_at: '2026-10-25T18:00:00Z' },
      { id: 'ev-dec', plan_id: 'plan-1', due_on: '2026-12-06', closed_at: '2026-12-06T18:00:00Z' }])
    if (path === '/rest/v1/report_for_player') return rows(as === 'parent' ? [] : [sent('ev-dec', IDP), sent('ev-oct', OLDER)])
    if (path === '/rest/v1/report_for_family') return rows(reportCards(sentToFamily))
    if (path === '/rest/v1/rpc/open_family_report') return rows(openedReport(sentToFamily, route.request().postDataJSON()))
    if (path === '/rest/v1/player_parent_links') return json([{ player_user_id: pedri }])
    if (path === '/rest/v1/rpc/guardian_consent_applies') return json(true)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, invited_parent: null })
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty: this is about the report.
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return rows([])
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

/** The grid's cards: on a laptop each row's two are level and the same height, an odd last one fills the row; on a
 *  phone they stack in one column. */
async function evenGrid(cards: Locator, columns: 1 | 2) {
  const boxes = (await cards.evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })))
  expect(boxes.length).toBeGreaterThan(1)
  if (columns === 1) { for (const b of boxes) expect(Math.abs(b.x - boxes[0].x)).toBeLessThan(1); return boxes.length }
  for (let i = 0; i + 1 < boxes.length; i += 2) {
    expect(Math.abs(boxes[i].y - boxes[i + 1].y)).toBeLessThan(1)
    expect(Math.abs(boxes[i].h - boxes[i + 1].h)).toBeLessThan(1)
  }
  if (boxes.length % 2) expect(boxes.at(-1)!.w).toBeGreaterThan(boxes[0].w * 1.8)
  return boxes.length
}

const SIZES = [[390, 844, 'phone'], [1024, 768, 'small-laptop'], [1440, 900, 'laptop'], [2560, 1440, '27-inch']] as const

for (const [width, height, size] of SIZES) {
  test(`coach, ${size} (${width} px): the IDP report's tiles, its chart and an even grid`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await backend(context, 'coach', unexpected)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/squad/player/sq-843/report/ev-dec')
    await expect(page.getByRole('heading', { name: 'Pedri’s December report' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Report period 26 Oct to 6 Dec')).toBeVisible()

    const tabs = page.getByRole('tablist', { name: 'Rating bands' }).getByRole('tab')
    // TRAK-883: the overall is the report's first tile now, so the bands' tiles are the four rating bands.
    await expect(tabs).toHaveText(['TechnicalUp from SteadyGood', 'TacticalUp from SteadyGood',
      'PhysicalDown from SteadyDeveloping', 'AttitudeUp from SteadyExceptional'])
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
    const chart = page.getByRole('tabpanel').getByRole('img')
    await expect(chart).toHaveAttribute('aria-label', 'Technical, season so far: 13 Sep Steady, 25 Oct Steady, 6 Dec Good')
    await tabs.nth(2).click()
    await expect(chart).toHaveAttribute('aria-label', 'Physical, season so far: 13 Sep Steady, 25 Oct Steady, 6 Dec Developing')
    // A phone: two tiles a row. Wider: one row.
    const tops = await tabs.evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().y)))
    expect(new Set(tops).size).toBe(width < 768 ? 2 : 1)

    const grid = page.locator('section[aria-labelledby^="objectives-"]').locator('xpath=..')
    const cards = grid.locator(':scope > section')
    // TRAK-883: trainings, and the matches played, are the tiles' to say.
    await expect(cards.locator('h3')).toHaveText(['Objectives', 'Match by match', 'Homework', 'Next period’s objectives', 'Note from the coach'])
    expect(await evenGrid(cards, width < 1024 ? 1 : 2)).toBe(5)
    await expect(page.getByText('1 of 2 on track or met')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Matches' })).toContainText('played')
    await expect(page.getByRole('region', { name: 'Homework' })).toContainText('Wall passes, weaker foot9 of 12')
    // Words, never a score; no empty tile.
    const text = await page.locator('body').innerText()
    expect(text).not.toMatch(/\b\d\.\d\b/)
    expect(text).not.toContain('—')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak843-coach-idp-${size}.png`, fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const [width, height, size] of [SIZES[0], SIZES[2]]) {
  test(`coach, ${size}: an older report shows six areas and leaves out what it hasn't got`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await backend(context, 'coach', unexpected)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/squad/player/sq-843/report/ev-oct')
    await expect(page.getByRole('heading', { name: 'Pedri’s October report' })).toBeVisible({ timeout: 15_000 })
    const tabs = page.getByRole('tablist', { name: 'Rating bands' }).getByRole('tab')
    // Six areas; the overall is the report's first tile (TRAK-883).
    await expect(tabs).toHaveCount(6)
    await expect(tabs.first()).toHaveText('Work rateSame band as the last reportGood')
    await expect(page.getByRole('group', { name: 'Overall' })).toContainText('Good')
    const tops = await tabs.evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().y)))
    expect(new Set(tops).size).toBe(width < 768 ? 3 : 1)
    await expect(page.getByRole('tabpanel').getByRole('img')).toHaveAttribute('aria-label', 'Work rate, season so far: 30 Aug Steady, 27 Sep Good, 25 Oct Good')
    // No matches, no homework, no next period: left out, not shown empty.
    const cards = page.locator('section[aria-labelledby^="objectives-"]').locator('xpath=..').locator(':scope > section')
    await expect(cards.locator('h3')).toHaveText(['Objectives', 'Note from the coach'])
    await expect(page.getByRole('group', { name: 'Matches' })).toHaveCount(0)
    await expect(page.getByRole('group', { name: 'Homework' })).toHaveCount(0)
    await evenGrid(cards, width < 1024 ? 1 : 2)
    await expect(page.getByText('No match evaluated in this period yet.')).toHaveCount(0)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak843-coach-older-${size}.png`, fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const as of ['player', 'parent'] as const) for (const [width, height, size] of [SIZES[0], SIZES[2]]) {
  test(`the ${as}, ${size}: the same tidy report, and only what the ${as} sees today`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await backend(context, as, unexpected)
    await page.setViewportSize({ width, height })
    await page.goto(`/${as}/report/ev-dec`)
    await expect(page.getByRole('heading', { name: 'December report', level: 1 })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('tablist', { name: 'Rating bands' }).getByRole('tab')).toHaveCount(4)
    const cards = page.locator('section[aria-labelledby^="objectives-"]').locator('xpath=..').locator(':scope > section')
    if (as === 'player') {
      await expect(cards.locator('h3')).toHaveText(['Objectives', 'Match by match', 'Homework', 'Next period’s objectives', 'From your coach'])
      await expect(page.getByRole('region', { name: 'Match by match' })).toContainText('Job: Find the half-space')
    } else {
      // The parents' copy: no homework, no match job, the report's note to both.
      await expect(cards.locator('h3')).toHaveText(['Objectives', 'Match by match', 'Next period’s objectives', 'Note from the coach'])
      const text = await page.locator('body').innerText()
      expect(text).not.toMatch(/\bjobs?\b/i)
      expect(text).not.toContain('Skipping')
    }
    await evenGrid(cards, width < 1024 ? 1 : 2)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak843-${as}-${size}.png`, fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-883 (coach mockup 12/13): the report as a dashboard. Tiles at the top, each with an icon and a title: Overall,
// Trainings, Matches and Homework (the parents' copy has no homework and counts the matches played, not the job); then
// the bands and the cards, each with an icon and a bold title. The coach, the player and the parent at 390, 1,440 and
// 2,560 px, in English and Greek: two tiles a row on a phone, one row from 1,280 px, nothing spills out of a tile and
// nothing scrolls sideways.
for (const as of ['coach', 'player', 'parent'] as const) for (const [width, height] of [[390, 844], [1440, 900], [2560, 1440]] as const) for (const language of ['en', 'el'] as const) {
  test(`TRAK-883: the ${as}'s report as a dashboard at ${width} px, ${language}`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    await backend(context, as, unexpected)
    await page.setViewportSize({ width, height })
    await page.goto(as === 'coach' ? '/coach/squad/player/sq-843/report/ev-dec' : `/${as}/report/ev-dec`)
    const w = language === 'el'
      ? { overall: 'Συνολικά', trainings: 'Προπονήσεις', matches: 'Αγώνες', homework: 'Ασκήσεις για το σπίτι', attended: 'παρουσίες', played: 'έπαιξε', done: 'ολοκληρώθηκαν', bands: 'Κατηγορίες αξιολόγησης' }
      : { overall: 'Overall', trainings: 'Trainings', matches: 'Matches', homework: 'Homework', attended: 'attended', played: 'played', done: 'sessions done', bands: 'Rating bands' }
    const tiles = page.locator('[role="group"][aria-labelledby*="-tile-"]')
    await expect(tiles.first()).toBeVisible({ timeout: 15_000 })
    await expect(tiles.locator('h3')).toHaveText(as === 'parent' ? [w.overall, w.trainings, w.matches] : [w.overall, w.trainings, w.matches, w.homework])
    // The same numbers as the report: overall Good, up from Steady; 5 of 6 trainings; 2 of 3 matches played, on every
    // copy (TRAK-902); homework 9 of 12.
    await expect(page.getByRole('group', { name: w.overall })).toContainText(language === 'el' ? 'Καλός' : 'Good')
    await expect(page.getByRole('group', { name: w.overall })).toContainText(language === 'el' ? 'Σταθερός' : 'Steady')
    await expect(page.getByRole('group', { name: w.trainings })).toContainText(w.attended)
    await expect(page.getByRole('group', { name: w.trainings }).locator('.sr-only')).toHaveText(language === 'el' ? '5 από 6' : '5 of 6')
    await expect(page.getByRole('group', { name: w.matches })).toContainText(w.played)
    const of = (n: number, total: number) => (language === 'el' ? `${n} από ${total}` : `${n} of ${total}`)
    await expect(page.getByRole('group', { name: w.matches }).locator('.sr-only')).toHaveText(of(2, 3))
    if (as !== 'parent') await expect(page.getByRole('group', { name: w.homework })).toContainText(w.done)
    // Two a row on a phone; one row from 1,280 px.
    const count = await tiles.count()
    const tops = await tiles.evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().y)))
    expect(new Set(tops).size).toBe(width < 1280 ? Math.ceil(count / 2) : 1)
    // Nothing spills out of a tile.
    expect(await tiles.evaluateAll(els => els.filter(el => {
      const box = el.getBoundingClientRect()
      return [...el.querySelectorAll('*')].some(child => { const r = child.getBoundingClientRect(); return r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5) })
    }).length)).toBe(0)
    // No tile title splits a word across two lines (the Greek "Προπονήσεις" did on a phone).
    expect(await tiles.locator('h3').evaluateAll(hs => hs.filter(h => {
      const range = document.createRange()
      return h.textContent!.split(' ').some((word, i, words) => {
        const at = words.slice(0, i).join(' ').length + (i ? 1 : 0)
        range.setStart(h.firstChild!, at); range.setEnd(h.firstChild!, at + word.length)
        return new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1
      })
    }).map(h => h.textContent))).toEqual([])
    // Each card's title is bold, its icon before it; the bands' card too.
    await expect(page.getByRole('heading', { name: w.bands, exact: true })).toBeVisible()
    const heads = page.locator('h3.text-heading')
    expect(await heads.count()).toBeGreaterThanOrEqual(as === 'parent' ? 5 : 6)
    expect(await heads.evaluateAll(hs => hs.every(h => Number(getComputedStyle(h).fontWeight) >= 600 && !!h.previousElementSibling?.querySelector('svg')))).toBe(true)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak883-${as}-${width}-${language}.png`, fullPage: true })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
