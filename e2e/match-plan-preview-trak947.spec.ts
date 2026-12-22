import { test, expect, type BrowserContext, type Locator } from '@playwright/test'

// TRAK-947 (Tarek's live run, 20 Dec; his mockup, 21 Dec): Home › To-do, a shared match plan › Preview plan showed a count
// ("11 starters and 5 on the bench") in a small box squeezed beside the tick. It now opens smoothly under the whole row:
// Starting XI with the formation, the starters by first name under Goalkeeper, Defenders, Midfielders and Forwards, the
// bench with its count, and the match goals numbered; beside the line-up from a tablet up, under it on a phone.
// A phone (390), a tablet (834) and a laptop (1280). Production build, synthetic backend; the clock is fixed at 11:00 in
// Dubai, so the match is today on any machine.
const COACH = '99470000-0000-4000-8000-000000000001'
const NOW = new Date('2026-12-21T07:00:00Z')
const KICK_OFF = new Date('2026-12-21T14:00:00Z')
const MATCH = {
  id: 'm-947', coach_user_id: COACH, squad: 'U16', title: 'League', event_type: 'match', published: true, status: 'scheduled',
  starts_at: KICK_OFF.toISOString(), ends_at: null, event_date: '2026-12-21', start_time: '18:00:00', end_time: null,
  meet_time: null, opponent: 'Parkview Athletic', home_away: 'home', venue: null, kit: null, kit_snapshot: null, family_note: null,
  notes: null, series_id: null, training_themes: [], cancel_reason: null, competition: null,
}
type Placed = { name: string; role: 'starter' | 'bench'; slot?: number }
type Match = { formation: string | null; format: number; goals: string[]; players: Placed[] }

// Test people are named after footballers.
const ELEVEN: Match = {
  formation: '4-3-3', format: 11, goals: ['Press high', 'Switch play fast'],
  players: [...['Gianluigi Buffon', 'Cafu Santos', 'Paolo Maldini', 'Fabio Cannavaro', 'Roberto Carlos', 'Andrea Pirlo', 'Xavi Hernandez',
    'Andres Iniesta', 'Lionel Messi', 'Thierry Henry', 'Ronaldo Nazario'].map((name, i) => ({ name, role: 'starter' as const, slot: i + 1 })),
  ...['Kaka Leite', 'Iker Casillas', 'Clarence Seedorf', 'Carles Puyol'].map(name => ({ name, role: 'bench' as const }))],
}

async function backend(context: BrowserContext, unexpected: string[], match: Match) {
  const user = { id: COACH, email: 'coach@e947.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(NOW.getTime() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e947-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const roster = match.players.map((player, i) => ({ id: `sp-${i + 1}`, coach_user_id: COACH, player_name: player.name, age_group: 'U16',
    status: 'active', created_at: '2026-10-01T08:00:00Z', shirt_number: null, position: null }))
  const lineUp = match.players.map((player, i) => ({ squad_player_id: `sp-${i + 1}`, role: player.role, slot: player.slot ?? null,
    job: null, note: null, context: null, expectation: null, context_custom: null }))
  const plan = { event_id: MATCH.id, formation: match.formation, format: match.format, goals: match.goals.map(title => ({ title })),
    updated_at: '2026-12-20T18:00:00Z' }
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-947', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/coach_calendar_events') return json(url.searchParams.get('event_type') === 'eq.training' ? [] : [MATCH])
    if (path === '/rest/v1/squad_players') return json(roster)
    if (path === '/rest/v1/game_plans') return json([plan])
    if (path === '/rest/v1/game_shares') return json([{ event_id: MATCH.id, shared_at: '2026-12-20T18:05:00Z' }])
    if (path === '/rest/v1/game_plan_players') return json(lineUp)
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Layout only: every other read is empty, and nothing is saved.
    if (path.startsWith('/rest/v1/') && (req.method() === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** Each line of the line-up: its word, then its names (or the words in their place). */
const linesIn = (box: Locator) => box.locator('dl > div').evaluateAll(rows => rows.map(row => {
  const names = [...row.querySelectorAll('li')].map(li => li.textContent)
  return [row.querySelector('dt')?.textContent, ...(names.length ? names : [row.querySelector('dd')?.textContent])].join(' | ')
}))
const rectOf = (locator: Locator) => locator.evaluate(el => { const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, width, height } })
const noSideScroll = async (locator: Locator) => expect(await locator.page().evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

for (const [width, height, label] of [[390, 844, 'phone'], [834, 1112, 'tablet'], [1280, 800, 'laptop']] as const) {
  test(`${label}: Preview plan opens under the row: Starting XI by line, the bench with its count, the goals numbered; Hide plan closes it`, async ({ browser, baseURL }, info) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, timezoneId: 'Asia/Dubai', serviceWorkers: 'block' })
    const page = await context.newPage()
    try {
      await page.clock.setFixedTime(NOW)
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await backend(context, unexpected, ELEVEN)
      await page.goto('/coach/home')

      const row = page.locator('li').filter({ hasText: 'Match plan for Parkview Athletic' })
      const toggle = row.getByRole('button', { name: 'Preview plan' })
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await info.attach(`${label}-closed`, { body: await row.screenshot(), contentType: 'image/png' })
      await toggle.click()
      const box = row.getByRole('group', { name: 'The plan' })
      await expect(box.getByRole('heading', { name: 'Starting XI' })).toBeVisible()
      await expect(box.getByText('Formation 4-3-3', { exact: true })).toBeVisible()
      await expect(box.getByText('Formation', { exact: true })).toHaveClass(/sr-only/)
      expect(await linesIn(box)).toEqual(['Goalkeeper | Gianluigi', 'Defenders | Cafu | Paolo | Fabio | Roberto',
        'Midfielders | Andrea | Xavi | Andres', 'Forwards | Lionel | Thierry | Ronaldo'])
      const bench = box.locator('section').filter({ has: page.getByRole('heading', { name: /^Bench/ }) })
      await expect(bench.getByRole('heading')).toHaveText(/^Bench\s*4 players$/)
      await expect(bench.getByRole('listitem')).toHaveText(['Carles', 'Clarence', 'Iker', 'Kaka'])
      const goals = box.locator('section').filter({ has: page.getByRole('heading', { name: 'Match goals' }) })
      await expect(goals.getByRole('listitem')).toHaveText([/^1\s*Press high$/, /^2\s*Switch play fast$/])
      await expect(box.getByText(/starters and/)).toHaveCount(0)
      const shut = row.getByRole('button', { name: 'Hide plan' })
      await expect(shut).toHaveAttribute('aria-expanded', 'true')
      // The chevron turns over (a rotation of 180°) rather than swapping for another arrow.
      await expect(shut.locator('span[aria-hidden]')).toHaveCSS('transform', /^matrix\(-1, /)

      // Under the whole row, as wide as it; the bench beside the line-up from a tablet up, under it on a phone.
      const [boxAt, rowAt, startAt, benchAt] = await Promise.all([rectOf(box), rectOf(row), rectOf(box.getByRole('heading', { name: 'Starting XI' })), rectOf(bench)])
      expect(boxAt.width).toBeGreaterThanOrEqual(rowAt.width - 48)
      if (width < 768) expect(benchAt.y).toBeGreaterThan(startAt.y + 150)
      else { expect(benchAt.x).toBeGreaterThan(startAt.x + boxAt.width / 2); expect(Math.abs(benchAt.y - startAt.y)).toBeLessThan(12) }
      await noSideScroll(row)
      await page.waitForTimeout(600)
      await row.scrollIntoViewIfNeeded()
      await info.attach(`${label}-open`, { body: await row.screenshot(), contentType: 'image/png' })

      await shut.click()
      await expect(box).toHaveCount(0)
      await expect(row.getByRole('button', { name: 'Preview plan' })).toHaveAttribute('aria-expanded', 'false')
      expect(errors).toEqual([])
      expect(unexpected).toEqual([])
    } finally { await context.close() }
  })
}

test('opening animates: the box grows and its parts fade in one after another; with reduced motion it is there at once', async ({ browser, baseURL }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const context = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Dubai', serviceWorkers: 'block', reducedMotion })
    const page = await context.newPage()
    try {
      await page.clock.setFixedTime(NOW)
      await backend(context, [], ELEVEN)
      await page.goto('/coach/home')
      const row = page.locator('li').filter({ hasText: 'Match plan for Parkview Athletic' })
      const box = row.getByRole('group', { name: 'The plan' })
      // Opened and closed once, so the plan is already read and the box opens straight onto it.
      await row.getByRole('button', { name: 'Preview plan' }).click()
      await expect(box).toBeVisible()
      await row.getByRole('button', { name: 'Hide plan' }).click()
      await expect(box).toHaveCount(0)
      // The box's height each frame from the click on, then each part's fade.
      const watching = page.evaluate(() => new Promise<{ heights: number[]; delays: number[]; names: string[] }>(done => {
        const heights: number[] = []
        const tick = () => {
          const group = document.querySelector('[role=group][aria-label="The plan"]')
          heights.push(group?.parentElement?.getBoundingClientRect().height ?? 0)
          if (heights.length < 40) return void requestAnimationFrame(tick)
          const parts = [...group!.querySelectorAll('dl > div, section')]
          done({ heights, delays: parts.map(part => parseFloat(getComputedStyle(part).animationDelay)), names: parts.map(part => getComputedStyle(part).animationName) })
        }
        requestAnimationFrame(tick)
      }))
      await row.getByRole('button', { name: 'Preview plan' }).click()
      const seen = await watching
      const end = seen.heights.at(-1)!
      expect(end).toBeGreaterThan(100)
      if (reducedMotion === 'reduce') {
        expect(seen.heights.filter(h => h > 0 && h < end - 1)).toEqual([])
        expect(new Set(seen.names)).toEqual(new Set(['none']))
      } else {
        // Some frames part-way open, and each part a step after the one before.
        expect(seen.heights.some(h => h > 1 && h < end - 1)).toBe(true)
        expect(seen.delays).toEqual([...seen.delays].sort((a, b) => a - b))
        expect(new Set(seen.delays).size).toBe(seen.delays.length)
        expect(seen.names.every(name => name !== 'none')).toBe(true)
      }
    } finally { await context.close() }
  }
})

// In Greek, a 7-a-side 2-3-1 with no keeper chosen yet, two players with the same first name, one very long name, a
// starter without a place, no bench and no goals.
const SEVEN: Match = {
  formation: '2-3-1', format: 7, goals: [],
  players: [
    { name: 'Γιώργος Παπαδόπουλος', role: 'starter', slot: 2 }, { name: 'Γιώργος Νικολάου', role: 'starter', slot: 3 },
    { name: 'Παναγιώτης-Κωνσταντίνος-Αλέξανδρος-Χαράλαμπος Χριστοδουλόπουλος', role: 'starter', slot: 4 },
    { name: 'Ελένη Δημητρίου', role: 'starter', slot: 7 }, { name: 'Σοφία Καρρά', role: 'starter' },
  ],
}
for (const [width, height, label] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${label}, Greek: another format and an incomplete line-up: every line shown, an empty one says so, long names wrap`, async ({ browser, baseURL }, info) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height }, timezoneId: 'Asia/Dubai', serviceWorkers: 'block' })
    await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    const page = await context.newPage()
    try {
      await page.clock.setFixedTime(NOW)
      const unexpected: string[] = [], errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await backend(context, unexpected, SEVEN)
      await page.goto('/coach/home')

      const row = page.locator('li').filter({ hasText: 'Parkview Athletic' })
      await row.getByRole('button', { name: 'Δες το πλάνο' }).click()
      const box = row.getByRole('group', { name: 'Το πλάνο' })
      await expect(box.getByRole('heading', { name: 'Βασική σύνθεση' })).toBeVisible()
      await expect(box.getByText('Σύστημα 2-3-1', { exact: true })).toBeVisible()
      expect(await linesIn(box)).toEqual(['Τερματοφύλακας | Δεν επιλέχθηκε κανένας', 'Αμυντικοί | Γιώργος Π. | Γιώργος Ν.',
        'Μέσοι | Παναγιώτης-Κωνσταντίνος-Αλέξανδρος-Χαράλαμπος', 'Επιθετικοί | Ελένη'])
      await expect(box.getByText('Σοφία')).toHaveCount(0)
      await expect(box.getByRole('heading')).toHaveCount(1)
      const [boxAt, longAt] = await Promise.all([rectOf(box), rectOf(box.getByText(/^Παναγιώτης/))])
      expect(longAt.x + longAt.width).toBeLessThanOrEqual(boxAt.x + boxAt.width)
      await noSideScroll(row)
      await page.waitForTimeout(600)
      await row.scrollIntoViewIfNeeded()
      await info.attach(`${label}-greek-seven`, { body: await row.screenshot(), contentType: 'image/png' })
      expect(errors).toEqual([])
      expect(unexpected).toEqual([])
    } finally { await context.close() }
  })
}
