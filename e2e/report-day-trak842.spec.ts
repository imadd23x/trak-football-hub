import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-842 (coach fixes 3/6, index TRAK-839): the report day page, reworked. In a real browser on a phone, a small laptop,
// a laptop and a 27-inch screen, with the season plan and idp on: one header line with the period and the missed date;
// the summary row; one row a player, To do until Done; TRAK-905: a player on his own screen on every size, with every
// player along the top, the four rating bands two by two where there's room; Done makes the player Ready and opens the
// next; the arrows, the arrow keys and a face move between them; Reports is the list. Production build, synthetic
// intercepted backend. Test people are footballers.
const coachId = '97842000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
const DAY = 86_400_000
const dayFromNow = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(Date.now() + n * DAY))
const SQUAD = [
  ['pedri', 'Pedri González', 'Midfielder'], ['gavi', 'Gavi Páez', 'Midfielder'], ['yamal', 'Lamine Yamal', 'Forward'],
  ['cubarsi', 'Pau Cubarsí', 'Defender'], ['balde', 'Alejandro Balde', 'Defender'], ['olmo', 'Dani Olmo', 'Midfielder'],
  ['fermin', 'Fermín López', 'Midfielder'], ['garcia', 'Iñaki Peña', 'Goalkeeper'],
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const players: Row[] = SQUAD.map(([id, name, position], i) => ({ id, coach_user_id: coachId, player_name: name, position, age_group: 'U16',
    shirt_number: i + 2, status: 'active', linked_player_id: `child-${id}`, created_at: '2026-08-01T08:00:00Z' }))
  const shared = new Date(Date.now() - 90 * DAY).toISOString()
  const plan: Row = { id: 'plan-1', squad: 'U16', starts_on: dayFromNow(-120), ends_on: dayFromNow(200), shared_at: shared, last_shared_at: shared,
    positions_known: 'yes', watch_rule: 't2', unshared_parts: [], unshared_players: [], eval_every: '4w' }
  // Last time's ratings for all but the goalkeeper, who joined since.
  const assessments = players.filter(p => p.id !== 'garcia').map((p, i) => ({ squad_player_id: p.id, coach_rating: 6, created_at: `${dayFromNow(-40)}T10:00:00Z`,
    published_at: `${dayFromNow(-40)}T10:00:00Z`, technical: 5 + (i % 3), tactical: 6, physical: 4 + (i % 4), attitude: 7, work_rate: null, coachability: null, scale: 'bands' }))
  const reflection = (id: string) => ({ squad_player_id: id, objectives: [], best: ['Long passing'], hard: ['Going up for headers'], hard_why: null,
    next_title: null, next_band: null, next_position: null, sent_at: new Date(Date.now() - 2 * DAY).toISOString() })
  const user = { id: coachId, email: 'coach@reportday842.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-reportday842-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Hansi Flick' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-842', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-842', name: 'Crescent Park', time_zone: 'Asia/Dubai' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['season_plan', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/season_plans' && method === 'GET') return json([plan])
    if (path === '/rest/v1/coach_assessments' && method === 'GET') return json(assessments)
    if (path === '/rest/v1/player_reflections') return json([reflection('gavi'), reflection('yamal')])
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
/** How many rating bands sit side by side: sliders sharing the first one's top. */
const bandColumns = (page: Page) => page.evaluate(() => {
  const tops = [...document.querySelectorAll('[aria-labelledby="evaluation-ratings"] [role="slider"]')].map(slider => slider.getBoundingClientRect().top)
  return tops.filter(top => Math.abs(top - tops[0]) < 2).length
})

for (const [width, height, name] of [[390, 844, 'phone'], [1024, 768, 'small-laptop'], [1440, 900, 'laptop'], [2560, 1440, '27-inch']] as const) {
  test(`${name} (${width} px): the list says who is ready and who is left, and Done moves on`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await backend(context, unexpected)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/evaluation')

    const list = page.getByRole('list', { name: 'Players' })
    await expect(list.getByRole('listitem')).toHaveCount(8, { timeout: 15_000 })
    // One header line: the squad and the period, and the missed date beside it; no helper line.
    await expect(page.getByText(/^U16, Report period /)).toBeVisible()
    await expect(page.getByText(/^Due since \w{3} \d+ \w{3}$/)).toBeVisible()
    // TRAK-969 (Mist everywhere, Imad 22 Dec): a needs pill, the yellow bar its mark, the words pine, never amber.
    const due = page.getByText(/^Due since \w{3} \d+ \w{3}$/)
    expect(await due.evaluate(el => { const pill = el.closest('[data-status]')!
      return [pill.getAttribute('data-status'), getComputedStyle(pill.querySelector('[data-mark="bar"]')!).backgroundColor, getComputedStyle(el).color] }))
      .toEqual(['needs', 'rgb(234, 179, 8)', 'rgb(20, 61, 48)'])
    await expect(page.getByText(/only you see them/)).toHaveCount(0)
    // TRAK-906: one card says where the day stands and holds the next button; no Send until one is ready.
    const summary = page.getByRole('region', { name: 'Report day' })
    await expect(summary.getByText('0 of 8 ready to send')).toHaveCount(1)
    await expect(summary.getByRole('button', { name: 'Start with Pedri González' })).toBeVisible()
    await expect(summary.getByRole('button', { name: /^Send/ })).toHaveCount(0)
    await expect(summary.getByText(/^2 of 8 self-reflections in/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'To do 8' })).toBeVisible()
    await expect(list.getByText('To do')).toHaveCount(8)
    // Two columns where there's room.
    const [one, two] = await Promise.all([0, 1].map(i => list.getByRole('listitem').nth(i).boundingBox()))
    expect(one!.y === two!.y).toBe(width >= 1024)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `test-results/trak842-list-${name}.png`, fullPage: true })

    // TRAK-905: a player opens on his own screen on every size, at his own address, with every player along the top.
    const pedri = page.getByRole('heading', { name: 'Pedri González' })
    await expect(pedri).toHaveCount(0)
    await list.getByRole('button', { name: /^Pedri González/ }).click()
    await expect(pedri).toBeVisible()
    await expect(page).toHaveURL(/\/coach\/evaluation\/[^/]+$/)
    const faces = page.getByRole('list', { name: 'Players' })
    await expect(faces.getByRole('button')).toHaveCount(8)
    await expect(faces.getByRole('button', { name: 'Pedri González, To do' })).toHaveAttribute('aria-current', 'true')
    // TRAK-907: one sheet, a row per band on every size.
    expect(await bandColumns(page)).toBe(1)
    await expect(page.getByText('Last time 5 (Steady)')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `test-results/trak842-player-${name}.png`, fullPage: true })

    // Done opens the next still to do; Pedri's face says he is ready.
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Gavi Páez' })).toBeVisible()
    await expect(faces.getByRole('button', { name: 'Pedri González, Ready' })).toBeVisible()
    // The arrow keys and the arrows move between them; a face jumps.
    await page.keyboard.press('ArrowLeft')
    await expect(pedri).toBeVisible()
    await page.getByRole('button', { name: 'Next player' }).click()
    await expect(page.getByRole('heading', { name: 'Gavi Páez' })).toBeVisible()
    await faces.getByRole('button', { name: 'Pedri González, Ready' }).click()
    await expect(pedri).toBeVisible()
    await page.waitForTimeout(300)
    await page.screenshot({ path: `test-results/trak842-done-${name}.png`, fullPage: true })

    // Back is the list, which counts him ready.
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click()
    await expect(summary.getByText('1 of 8 ready to send')).toHaveCount(1)
    await expect(summary.getByRole('button', { name: 'Continue with Gavi Páez' })).toBeVisible()
    const row = list.getByRole('button', { name: /^Pedri González/ })
    await expect(row).toContainText('Ready')
    await expect(row).toContainText('Steady')
    // Send asks first, naming who it goes to; Cancel sends nothing.
    await summary.getByRole('button', { name: 'Send 1 ready report' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText('Send 1 report to the player and parents?')).toBeVisible()
    await expect(dialog.getByText('Pedri González')).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak906-send-${name}.png` })
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    // The chips filter the players.
    await page.getByRole('button', { name: 'Ready 1' }).click()
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await page.getByRole('button', { name: 'All 8' }).click()
    await expect(list.getByRole('listitem')).toHaveCount(8)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
