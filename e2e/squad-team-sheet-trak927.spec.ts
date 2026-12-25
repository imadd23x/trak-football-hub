import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-927 (Coach reimagined 6/6): Squad › Players as a team sheet. A card per line, Goalkeepers to Attackers, then no
// position yet; four side by side from a laptop up, stacked on a phone. A row is the face, the full name (with every
// squad in view, its squad after it), the player's role or position, and the kit number. Search, the position filter
// and the sort work as before, and a row opens the player. Production build, synthetic backend.
const COACH = '99270000-0000-4000-8000-000000000001'
// [id, name, position, squad, shirt]
const ROSTER = [
  ['u18-1', 'Iker Casillas', 'Goalkeeper', 'U18', 1], ['u18-13', 'Thibaut Courtois', 'Goalkeeper', 'U18', 13],
  ['u18-3', 'Paolo Maldini', 'Defender', 'U18', 3], ['u18-4', 'Sergio Ramos', 'Defender', 'U18', 4],
  ['u18-14', 'Gerard Pique', 'Defender', 'U18', 14], ['u18-15', 'Alessandro Nesta', 'Defender', 'U18', 15],
  ['u18-10', 'Luka Modric', 'Midfielder', 'U18', 10], ['u18-5', 'Sergio Busquets', 'Midfielder', 'U18', 5],
  ['u18-6', 'Xavi Hernandez', 'Midfielder', 'U18', 6], ['u18-7', 'Cristiano Ronaldo', 'Attacker', 'U18', 7],
  ['u18-9', 'Antoine Griezmann', 'Attacker', 'U18', 9], ['u18-22', 'Ricardo Kaka', null, 'U18', 22],
  ['u16-1', 'Alisson Becker', 'Goalkeeper', 'U16', 1], ['u16-4', 'Virgil van Dijk', 'Defender', 'U16', 4],
  ['u16-8', 'Jude Bellingham', 'Midfielder', 'U16', 8], ['u16-9', 'Erling Haaland', 'Attacker', 'U16', 9],
] as const
const PLAYERS = ROSTER.map(([id, player_name, position, age_group, shirt_number]) => ({ id, coach_user_id: COACH, player_name, position, age_group,
  shirt_number, status: 'active', linked_player_id: null, created_at: '2026-09-01T08:00:00Z' }))

async function backend(context: BrowserContext, unexpected: string[], squad: string | null, language: 'en' | 'el') {
  const user = { id: COACH, email: 'coach@e927.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, coach, squad, language]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    // One squad picked, or All (the default).
    if (squad) { localStorage.setItem(`trak:coach-squad:${coach}`, squad); localStorage.setItem(`trak:coach-squad-all:${coach}`, '0') }
    if (language === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-e927-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, COACH, squad, language] as const)
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', headers: { 'content-range': '0-0/1' },
      body: JSON.stringify(single && Array.isArray(rows) ? rows[0] ?? null : rows) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Vicente del Bosque', language }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-927', coach_role: 'Head Coach', team: 'U18' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'squad_grid'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/squad_players') {
      const age = url.searchParams.get('age_group')
      return json(age?.startsWith('eq.') ? PLAYERS.filter(p => `eq.${p.age_group}` === age) : PLAYERS)
    }
    // Ramos has a role; everyone else shows their position.
    if (path === '/rest/v1/squad_player_roles') return json([{ squad_player_id: 'u18-4', role: 'Ball-playing centre back' }])
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
/** The team sheet's cards, by their headings ("Defenders 4"), and the names in one of them. */
const sheet = (page: Page) => page.locator('#root')
const lanes = (page: Page) => sheet(page).locator('section[aria-labelledby^="squad-grid-"]')
const namesIn = (page: Page, lane: RegExp) => sheet(page).getByRole('region', { name: lane }).getByRole('button')
  .evaluateAll(rows => rows.map(row => row.getAttribute('aria-label')!.split(',')[0]))

for (const [width, height, squad, language] of [[390, 844, 'U18', 'en'], [390, 844, 'U18', 'el'], [1440, 900, null, 'en'], [2560, 1440, null, 'en']] as const) {
  test(`TRAK-927 at ${width} px (${squad ?? 'All squads'}, ${language}): a card per line, every player once, search, filter, sort, open`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, squad, language)
    await page.goto('/coach/squad')
    const roster = squad ? PLAYERS.filter(p => p.age_group === squad) : PLAYERS
    await expect(lanes(page)).toHaveCount(5)
    await page.waitForTimeout(400)
    await page.screenshot({ path: info.outputPath(`team-sheet-${width}-${language}.png`), fullPage: true })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    if (language === 'el') { expect(unexpected).toEqual([]); expect(errors).toEqual([]); return }

    // Goalkeepers to Attackers, then no position yet; every player once.
    const counts = squad ? ['Goalkeepers 2', 'Defenders 4', 'Midfielders 3', 'Attackers 2', 'No position yet 1']
      : ['Goalkeepers 3', 'Defenders 5', 'Midfielders 4', 'Attackers 3', 'No position yet 1']
    expect(await lanes(page).evaluateAll(cards => cards.map(card => card.querySelector('h2')!.textContent!.replace(/\s+/g, ' ').trim()))).toEqual(counts)
    const all = await sheet(page).locator('section[aria-labelledby^="squad-grid-"] button').evaluateAll(rows => rows.map(row => row.getAttribute('aria-label')!.split(',')[0]))
    expect(all.sort()).toEqual(roster.map(p => p.player_name).sort())

    // Four cards side by side from a laptop up; stacked on a phone.
    const boxes = await lanes(page).evaluateAll(cards => cards.map(card => { const r = card.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width } }))
    if (width >= 1024) {
      expect(new Set(boxes.slice(0, 4).map(b => Math.round(b.y))).size).toBe(1)
      expect(boxes[1].x).toBeGreaterThan(boxes[0].x + boxes[0].w)
    } else for (let i = 1; i < boxes.length; i++) { expect(Math.round(boxes[i].x)).toBe(Math.round(boxes[0].x)); expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y) }

    // A row: name, role or position, kit number; with every squad in view the squad after the name. No band, no badge.
    const ramos = sheet(page).getByRole('button', { name: 'Sergio Ramos, number 4' })
    await expect(ramos).toHaveText(squad ? 'Sergio RamosBall-playing centre back4' : 'Sergio RamosU18Ball-playing centre back4')
    await expect(sheet(page).getByRole('button', { name: 'Paolo Maldini, number 3' })).toHaveText(squad ? 'Paolo MaldiniDefender3' : 'Paolo MaldiniU18Defender3')

    // By number: with every squad in view, by squad first.
    expect(await namesIn(page, /^Goalkeepers/)).toEqual(squad ? ['Iker Casillas', 'Thibaut Courtois'] : ['Alisson Becker', 'Iker Casillas', 'Thibaut Courtois'])
    expect(await namesIn(page, /^Defenders/)).toEqual([...(squad ? [] : ['Virgil van Dijk']), 'Paolo Maldini', 'Sergio Ramos', 'Gerard Pique', 'Alessandro Nesta'])
    await page.getByRole('combobox', { name: 'Sort players' }).selectOption('name')
    expect(await namesIn(page, /^Defenders/)).toEqual(['Alessandro Nesta', 'Gerard Pique', 'Paolo Maldini', 'Sergio Ramos', ...(squad ? [] : ['Virgil van Dijk'])])

    // Search by name or number; the position filter shows only its card.
    const search = page.getByRole('searchbox', { name: 'Search players' })
    await search.fill('ram')
    await expect(lanes(page)).toHaveCount(1)
    expect(await namesIn(page, /^Defenders 1$/)).toEqual(['Sergio Ramos'])
    await search.fill('9')
    expect(await sheet(page).locator('section[aria-labelledby^="squad-grid-"] button').evaluateAll(rows => rows.map(row => row.getAttribute('aria-label')!.split(',')[0])))
      .toEqual(squad ? ['Antoine Griezmann'] : ['Antoine Griezmann', 'Erling Haaland'])
    await search.fill('')
    await page.getByRole('group', { name: 'Filter by position' }).getByRole('button', { name: 'Midfielders', exact: true }).click()
    await expect(lanes(page)).toHaveCount(1)
    await expect(sheet(page).getByRole('region', { name: squad ? 'Midfielders 3' : 'Midfielders 4' })).toBeVisible()
    await page.screenshot({ path: info.outputPath(`team-sheet-${width}-${language}-midfielders.png`) })
    await page.getByRole('group', { name: 'Filter by position' }).getByRole('button', { name: 'All', exact: true }).click()

    // A tap anywhere on the row opens the player.
    await ramos.click({ position: { x: 20, y: 20 } })
    await expect(page).toHaveURL(/\/coach\/squad\/player\/u18-4$/)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`TRAK-1025 at ${width} px: the players come first, the squad average under them, filtered or not`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, 'U18', 'en')
    await page.goto('/coach/squad')
    await expect(lanes(page)).toHaveCount(5)
    const average = page.getByRole('region', { name: 'Squad average' })
    const search = page.getByRole('searchbox', { name: 'Search players' })
    const top = async (of: typeof search) => (await of.boundingBox())!.y
    const lowest = () => lanes(page).evaluateAll(cards => Math.max(...cards.map(card => card.getBoundingClientRect().bottom)))
    // The search is on the first screen, and the card is under the last player.
    expect(await top(search)).toBeLessThan(height / 3)
    expect(await top(average)).toBeGreaterThan(await lowest())
    await page.getByRole('group', { name: 'Filter by position' }).getByRole('button', { name: 'Goalkeepers', exact: true }).click()
    await expect(lanes(page)).toHaveCount(1)
    expect(await top(average)).toBeGreaterThan(await lowest())
    // Nobody matches: the page says so, with the card still under it.
    await search.fill('zidane')
    await expect(lanes(page)).toHaveCount(0)
    expect(await top(average)).toBeGreaterThan(await top(search))
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
