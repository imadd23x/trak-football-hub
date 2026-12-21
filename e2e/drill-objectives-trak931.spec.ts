import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-931 (Coach reimagined Drills 3/3, 19 Dec mockup): "For your objectives" in Drills' filter keeps the drills that
// train the picked squad's ready-made season objectives, in any language they were saved in; a removed objective and
// one the coach wrote don't count. U18 (Attack the wide areas, Stay compact saved in Greek) has 14; U16 (Own the set
// pieces only) shows the empty line; All squads reads every squad. English at 390 and 1,440 px, Greek at 2,560 px.
// Production build, synthetic intercepted backend; test people are named after footballers.

const COACH = '97293100-0000-4000-8000-000000000001'
const players = [['Gianluigi Buffon', 'U18'], ['Fabio Cannavaro', 'U18'], ['Andrea Pirlo', 'U18'], ['Francesco Totti', 'U18'],
  ['Alessandro Nesta', 'U16'], ['Gennaro Gattuso', 'U16'], ['Daniele De Rossi', 'U16'], ['Luca Toni', 'U16']]
  .map(([name, squad], i) => ({ id: `sq-${i + 1}`, coach_user_id: COACH, player_name: name, position: 'Midfielder', age_group: squad,
    shirt_number: i + 1, status: 'active', linked_player_id: null, created_at: '2026-10-01T08:00:00Z' }))
const OBJECTIVES = [
  { title: 'Attack the wide areas', status: null, season_plans: { squad: 'U18', coach_user_id: COACH } },
  { title: 'Μένουμε συμπαγείς', status: null, season_plans: { squad: 'U18', coach_user_id: COACH } },
  { title: 'Play through the middle', status: 'retired', season_plans: { squad: 'U18', coach_user_id: COACH } },
  { title: 'Score more from corners', status: null, season_plans: { squad: 'U18', coach_user_id: COACH } },
  { title: 'Own the set pieces', status: null, season_plans: { squad: 'U16', coach_user_id: COACH } },
]

async function backend(context: BrowserContext, unexpected: string[], reads: URLSearchParams[]) {
  const user = { id: COACH, email: 'coach@objectives931.test', email_confirmed_at: '2026-10-01T00:00:00Z', created_at: '2026-10-01T00:00:00Z',
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-objectives931-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Marcello Lippi' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-931', coach_role: 'Head Coach', team: 'U18' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-931', name: 'Rehearsal FC', logo_url: null }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_consent_status') return json({ required: false, granted: true, invited_parent: null })
    if (path === '/rest/v1/rpc/my_session_is_live' || path === '/rest/v1/rpc/feature_on') return json(true)
    if (path === '/rest/v1/season_objectives') {
      reads.push(url.searchParams)
      const squad = url.searchParams.get('season_plans.squad')?.slice(3)
      return json(OBJECTIVES.filter(o => !squad || o.season_plans.squad === squad))
    }
    if (path.startsWith('/rest/v1/')) return json(method === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const pick = (page: Page, squad: string | null) => page.evaluate(([coach, squad]) => {
  localStorage.setItem(`trak:coach-squad-all:${coach}`, squad ? '0' : '1')
  if (squad) localStorage.setItem(`trak:coach-squad:${coach}`, squad)
}, [COACH, squad] as const)

for (const [width, height, language] of [[390, 844, 'en'], [1440, 900, 'en'], [2560, 1440, 'el']] as const) {
  const el = language === 'el'
  const w = el
    ? { all: 'Όλες οι ασκήσεις', mine: 'Για τους στόχους σας', none: 'Καμία άσκηση για τους στόχους σας ακόμα.',
        wide: 'Πρώτα στα άκρα', line: 'Κράτα τη γραμμή', middle: 'Πάσα ανάμεσα σε αμυντικούς' }
    : { all: 'All drills', mine: 'For your objectives', none: 'No drills for your objectives yet.',
        wide: 'Go wide first', line: 'Hold the line', middle: 'Pass between defenders' }

  test(`TRAK-931: For your objectives, by squad and on All, at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    test.setTimeout(60_000)
    if (el) await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const unexpected: string[] = [], errors: string[] = [], reads: URLSearchParams[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, reads)
    await page.goto('/coach')
    await pick(page, 'U18')
    await page.goto('/coach/training/drills')

    // U18: the filter's second line, with its count.
    const heading = page.locator('#drills-heading')
    const cards = page.locator('section[aria-labelledby="drills-heading"] a[href^="/coach/training/drills/d/"]')
    await page.getByRole('button', { name: w.all, exact: true }).click()
    await expect(page.getByRole('menuitem').nth(1)).toHaveText(`${w.mine}14`)
    await page.getByRole('menuitem', { name: new RegExp(`^${w.mine}`) }).click()
    await expect(heading).toHaveText(`${w.mine}14`)
    await expect(page).toHaveURL(/show=objectives/)
    await expect(cards).toHaveCount(14)
    await expect(cards.filter({ hasText: w.wide })).toHaveCount(1)
    await expect(cards.filter({ hasText: w.line })).toHaveCount(1)
    // A removed objective doesn't count.
    await expect(cards.filter({ hasText: w.middle })).toHaveCount(0)
    expect(reads.at(-1)!.get('season_plans.squad')).toBe('eq.U18')
    expect(reads.at(-1)!.get('season_plans.coach_user_id')).toBe(`eq.${COACH}`)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`931-objectives-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)

    // U16: only Own the set pieces, which no drill trains yet.
    await pick(page, 'U16')
    await page.reload()
    await expect(heading).toHaveText(`${w.mine}0`)
    await expect(page.getByText(w.none, { exact: true })).toBeVisible()
    await expect(cards).toHaveCount(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`931-objectives-none-${width}-${language}.png`) })

    // All squads: every squad the coach plans.
    await pick(page, null)
    await page.reload()
    await expect(heading).toHaveText(`${w.mine}14`)
    expect(reads.at(-1)!.has('season_plans.squad')).toBe(false)

    // Back to All drills.
    await page.getByRole('button', { name: w.mine, exact: true }).click()
    await page.getByRole('menuitem', { name: new RegExp(`^${w.all}`) }).click()
    await expect(heading).toHaveText(`${w.all}54`)

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
