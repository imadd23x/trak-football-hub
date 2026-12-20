import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-884 (Coach mockup 13/13; Imad, 17 Dec: "The skeleton loading needs to fill the entire page and be consistent with
// the content behind it."): a coach page opens as its own outline, the same cards in the same places, filling the page,
// then the content fades in. The season plan is held at the server until the test lets it go: the outline fills the
// screen, its first card is where the plan's first card lands, the title doesn't move, and the blocks shimmer, or stand
// still with reduced motion. A phone, a laptop and a 27-inch, in English and Greek. Production build, synthetic backend.
const coachId = '97884000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
const SQUAD = ['Iker Casillas', 'Paolo Maldini', 'Alessandro Nesta', 'Andrea Pirlo', 'Xavi Hernandez', 'Thierry Henry']

async function open(page: Page, context: BrowserContext, width: number, height: number, language: 'en' | 'el') {
  const unexpected: string[] = []
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  const players: Row[] = SQUAD.map((name, i) => ({
    id: `sq-${i + 1}`, coach_user_id: coachId, player_name: name, position: i ? 'Midfielder' : 'Goalkeeper', age_group: 'U16',
    shirt_number: i + 1, status: 'active', linked_player_id: `child-${i + 1}`, created_at: '2026-10-01T08:00:00Z',
  }))
  const plan: Row = { id: 'plan-1', squad: 'U16', starts_on: '2026-09-01', ends_on: '2027-05-30', eval_every: '4w', shared_eval_every: '4w',
    shared_at: '2026-09-01T08:00:00Z', last_shared_at: '2026-09-01T08:00:00Z', positions_known: 'yes', unshared_parts: [], unshared_players: [] }
  const objectives: Row[] = ['Win it back within 5 seconds', 'Play through the middle', 'Own the set pieces'].map((title, i) => ({
    id: `so-${i + 1}`, plan_id: 'plan-1', place: i + 1, title, looks_like: 'Everyone knows their job.', phase: 'transition', status: 'open',
    created_at: '2026-09-01T08:00:00Z', retired_at: null,
  }))
  const user = { id: coachId, email: 'coach@outline884.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (lang === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-outline884-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-884', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'season_plan'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    // The plan waits until the test has looked at the outline.
    if (path === '/rest/v1/season_plans' && method === 'GET') { await held; return json([plan]) }
    if (path === '/rest/v1/season_objectives' && method === 'GET') return json(objectives)
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  await page.setViewportSize({ width, height })
  await page.goto('/coach/season-plan')
  return { unexpected, release }
}

const WORDS = {
  en: { loading: 'Loading your season plan…', positions: 'Player positions and objectives' },
  el: { loading: 'Φόρτωση του πλάνου σεζόν…', positions: 'Θέσεις και στόχοι παικτών' },
} as const

/** Where the page's first card starts: the first rounded card in the page that isn't inside another. */
const firstCard = (page: Page) => page.evaluate(() => {
  const page = document.querySelector('main') ?? document.body
  const card = [...page.querySelectorAll('[class*="rounded-2xl"]')].find(el => {
    const r = el.getBoundingClientRect()
    return r.width > 120 && r.height > 30 && !el.parentElement?.closest('[class*="rounded-2xl"]')
  })
  return card ? Math.round(card.getBoundingClientRect().top + scrollY) : null
})

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-884: the season plan's outline at ${width} px (${language}) fills the page and lands where the plan does`, async ({ page, context }) => {
    const w = WORDS[language]
    const { unexpected, release } = await open(page, context, width, height, language)

    const outline = page.getByRole('status', { name: w.loading })
    await expect(outline).toBeVisible()
    const bones = outline.locator('.bone')
    expect(await bones.count()).toBeGreaterThan(15)
    // It fills the page: the outline runs past the bottom of the screen, or (TRAK-925, a 27-inch) as far as the plan does.
    const shape = (await outline.boundingBox())!
    // The blocks shimmer.
    expect(await bones.first().evaluate(el => getComputedStyle(el).animationName)).toBe('bone-shimmer')
    const cardBefore = await firstCard(page)
    const titleBefore = (await page.locator('h1').first().boundingBox())!

    release()
    await expect(page.getByRole('heading', { level: 2, name: w.positions, exact: true })).toBeVisible()
    await expect(outline).toHaveCount(0)
    const planEnds = await page.evaluate(() => Math.max(...[...document.querySelectorAll('main section')].map(el => el.getBoundingClientRect().bottom)))
    expect(shape.y + shape.height).toBeGreaterThanOrEqual(Math.min(height, planEnds) - 24)
    // No jump: the plan's first card (the season's) starts where the outline's did, and the title stays put.
    expect(cardBefore).not.toBeNull()
    expect(Math.abs((await firstCard(page))! - cardBefore!)).toBeLessThanOrEqual(12)
    expect(Math.abs((await page.locator('h1').first().boundingBox())!.y - titleBefore.y)).toBeLessThanOrEqual(1)
    expect(unexpected).toEqual([])
  })
}

test('TRAK-884: with reduced motion the outline stands still and the plan arrives without fading', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { release } = await open(page, context, 1440, 900, 'en')
  const outline = page.getByRole('status', { name: WORDS.en.loading })
  await expect(outline).toBeVisible()
  expect(await outline.locator('.bone').first().evaluate(el => getComputedStyle(el).animationName)).toBe('none')
  release()
  await expect(page.getByRole('heading', { level: 2, name: WORDS.en.positions, exact: true })).toBeVisible()
})
