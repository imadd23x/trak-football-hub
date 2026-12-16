import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-731 (Player look 8/15, index TRAK-723): with player_frame on, Development › Objectives in a real
// browser on a phone (390×844) and a laptop (1440×900): the two tabs, Yours (a card with four answers, its path, Next
// and Part of; one with none), The squad with its "looks like" lines, Done this season; a card opens its pop-up. One
// column at both sizes (TRAK-752). Production build, synthetic intercepted backend.
// Footballers' names.
const PLAYER = '97731000-0000-4000-8000-000000000001'
const ORIGIN = 'http://127.0.0.1:4189'
const SEASON = [{
  squad_player_id: 'sq-731', squad: 'U16', coach_name: 'Xabi Alonso', time_zone: 'Europe/London', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: '2026-11-28', position: 'Attacker', also_plays: [], roles: [],
  season_objectives: [{ id: 'so-1', place: 1, title: 'Play out from the back', looks_like: 'We build from the keeper, on the floor.' },
    { id: 'so-2', place: 2, title: 'Press as a team', looks_like: 'Nobody presses alone. The nearest three go together.' }],
  objectives: [
    { id: 'po-scan', slot: 1, title: 'Scan before you receive', status: 'open', current: 'on_track', supports: 'Play out from the back',
      shared_at: '2026-10-01T08:00:00Z', history: [{ due_on: '2026-10-31', status: 'not_yet' }, { due_on: '2026-11-14', status: 'some_progress' },
        { due_on: '2026-11-22', status: 'some_progress' }, { due_on: '2026-11-28', status: 'on_track' }] },
    { id: 'po-weak', slot: 2, title: 'Weak-foot passing', status: 'open', current: 'some_progress', supports: 'Play out from the back',
      shared_at: '2026-11-01T08:00:00Z', history: [{ due_on: '2026-11-22', status: 'not_yet' }, { due_on: '2026-11-28', status: 'some_progress' }] },
    { id: 'po-new', slot: 3, title: 'Attack the far post', status: 'open', current: null, supports: null, shared_at: '2026-12-01T08:00:00Z', history: [] },
    { id: 'po-met', slot: 4, title: 'Runs in behind', status: 'met', current: 'met', supports: 'Press as a team',
      shared_at: '2026-09-01T08:00:00Z', history: [{ due_on: '2026-10-25', status: 'on_track' }, { due_on: '2026-11-29', status: 'met' }] },
  ],
  is_new: false, shared_at: '2026-08-01T10:00:00Z',
}]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@objectives731.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-objectives731-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const features = ['events', 'family_look', 'player_frame', 'games']
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }],
    '/rest/v1/squad_players': [{ id: 'sq-731', coach_user_id: 'coach-731', age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/rpc/season_plan_for_player': SEASON,
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null, age: 16, consent_age: 14 },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === ORIGIN) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    // One row asked for (maybeSingle, single) comes back as an object.
    const one = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json',
      body: JSON.stringify(one && Array.isArray(body) ? body[0] ?? null : body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(features.includes(req.postDataJSON()?.p_feature))
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

async function open(page: Page, context: BrowserContext, width: number, height: number) {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width, height })
  // Sections grow with a spring as their reads answer, clipping while they move: still, for the pictures.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await backend(context, unexpected)
  await page.goto('/player/development/objectives')
  return { unexpected, errors }
}

for (const [width, height, label] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${label}: Yours as cards with their paths and answers, The squad, Done this season; a card opens its pop-up`, async ({ page, context }, info) => {
    const { unexpected, errors } = await open(page, context, width, height)
    const scan = page.getByRole('article', { name: 'Scan before you receive' })
    await expect(scan).toBeVisible({ timeout: 15_000 })
    await expect(page.getByRole('radio', { name: 'Objectives' }).or(page.getByRole('tab', { name: 'Objectives' }))).toBeVisible()
    await expect(scan.getByRole('img', { name: /On track, step 3 of 4\. Next: Met$/ })).toBeAttached()
    await expect(scan.getByRole('listitem')).toHaveCount(4)
    await expect(scan).toContainText('Part of: Play out from the back')
    const none = page.getByRole('article', { name: 'Attack the far post' })
    await expect(none.getByRole('img', { name: 'Attack the far post: Not rated yet' })).toBeAttached()
    await expect(page.getByRole('region', { name: 'The squad', exact: true })).toContainText('Nobody presses alone.')
    await expect(page.getByRole('region', { name: 'Done this season', exact: true })).toContainText('Met on Sun 29 Nov')

    // One column: The squad sits under Yours at both sizes.
    const [yours, squad] = [await page.getByRole('region', { name: 'Yours', exact: true }).boundingBox(), await page.getByRole('region', { name: 'The squad', exact: true }).boundingBox()]
    expect(squad!.y).toBeGreaterThan(yours!.y + yours!.height - 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: info.outputPath(`objectives-look-on-${label}.png`), fullPage: true })

    await scan.getByRole('link').click()
    await expect(page).toHaveURL(/\/player\/development\/objectives\/po-scan$/)
    await expect(page.getByRole('dialog').getByRole('img', { name: /^Scan before you receive: On track/ })).toBeAttached()
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

}
