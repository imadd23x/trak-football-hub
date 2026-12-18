import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-821 (IDP 11/27, index TRAK-810): in a real browser on a laptop and a phone, with the season plan and idp on: report
// day shows "1 of 2 self-reflections" and Remind reaches the one who hasn't sent; Pedri's page shows his self-reflection,
// Add makes his choice an objective, and his word on an objective waits for the coach's. Gavi hasn't sent: Not in yet.
// Production build, synthetic intercepted backend. Test people are footballers.
const coachId = '97821000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>
const DAY = 86_400_000
const dayFromNow = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date(Date.now() + n * DAY))

async function backend(context: BrowserContext, unexpected: string[]) {
  const players: Row[] = [['pedri', 'Pedri González', 'Midfielder'], ['gavi', 'Gavi Páez', 'Midfielder']]
    .map(([id, name, position], i) => ({ id, coach_user_id: coachId, player_name: name, position, age_group: 'U16', shirt_number: i + 8,
      status: 'active', linked_player_id: `child-${id}`, created_at: '2026-08-01T08:00:00Z' }))
  const shared = new Date(Date.now() - 90 * DAY).toISOString()
  const plan: Row = { id: 'plan-1', squad: 'U16', starts_on: dayFromNow(-120), ends_on: dayFromNow(200), shared_at: shared, last_shared_at: shared,
    positions_known: 'yes', watch_rule: 't2', unshared_parts: [], unshared_players: [], eval_every: '4w' }
  const reflection = { squad_player_id: 'pedri', objectives: [{ objective_id: 'o1', word: 'some_progress' }], best: ['Long passing', 'Reading the game'],
    hard: ['Going up for headers'], hard_why: 'Taller players', next_title: 'Wins their headers', next_band: 'physical', next_position: null,
    sent_at: new Date(Date.now() - 2 * DAY).toISOString() }
  const objectives = [{ id: 'o1', squad_player_id: 'pedri', title: 'Scans before receiving', source: 'library', season_objective_id: null,
    created_at: '2026-09-01T08:00:00Z', status: 'open', retired_at: null }]
  const published: Row[] = [], reminded: Row[] = []
  const user = { id: coachId, email: 'coach@reflections821.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-reflections821-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Xabi Alonso' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-821', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-821', name: 'Crescent Park', time_zone: 'Asia/Dubai' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['season_plan', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/season_plans' && method === 'GET') return json([plan])
    if (path === '/rest/v1/player_objectives' && method === 'GET') return json(objectives)
    if (path === '/rest/v1/player_reflections') return json([reflection])
    if (path === '/rest/v1/rpc/remind_reflections') { reminded.push(req.postDataJSON()); return json(1) }
    if (path === '/rest/v1/rpc/publish_evaluation_with_objectives') {
      const args = req.postDataJSON()
      published.push(args)
      return json({ evaluation_id: 'ev-1', due_on: args.p_due_on,
        assessments: (args.p_players as Row[]).map((p, i) => ({ squad_player_id: p.squad_player_id, assessment_id: `as-${i}` })) })
    }
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return { published, reminded }
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, name] of [[1280, 800, 'laptop'], [390, 844, 'phone']] as const) {
  test(`${name}: report day reads the self-reflections, reminds, and adds the player's choice`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const { published, reminded } = await backend(context, unexpected)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/evaluation')

    // TRAK-906: how many are in, in the day's card, with Remind beside it.
    await expect(page.getByRole('region', { name: 'Report day' }).getByText(/^1 of 2 self-reflections in/)).toBeVisible({ timeout: 15_000 })
    const list = page.getByRole('list', { name: 'Players' })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak821-day-${name}.png` })
    await page.getByRole('button', { name: 'Remind 1' }).click()
    await expect(page.getByText('Reminded')).toBeVisible()
    expect(reminded).toHaveLength(1)

    await list.getByRole('button', { name: /^Pedri González/ }).click()
    const theirs = page.getByRole('region', { name: "Pedri's self-reflection" })
    await expect(theirs).toBeVisible()
    await expect(theirs.getByText('Taller players')).toBeVisible()
    await expect(page.getByText("Pedri's word shows once you set yours")).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak821-player-${name}.png`, fullPage: true })
    await theirs.getByRole('button', { name: 'Add' }).click()
    await expect(theirs.getByText('Added')).toBeVisible()
    await page.getByRole('group', { name: 'Progress on Scans before receiving' }).getByRole('button', { name: 'On track' }).click()
    if (name === 'laptop') {
      // TRAK-852 (fault F2): the four answers spread across their track, not bunched at its left.
      const answers = page.getByRole('group', { name: 'Progress on Scans before receiving' })
      const track = (await answers.boundingBox())!, last = (await answers.getByRole('button', { name: 'Met', exact: true }).boundingBox())!
      expect(track.x + track.width - (last.x + last.width)).toBeLessThan(12)
    }
    await expect(page.getByText('Talk about this first')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `test-results/trak821-objectives-${name}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Done', exact: true }).click()
    // TRAK-905: Done opens the next still to do; Reports is the list.
    await page.getByRole('link', { name: 'Reports', exact: true }).first().click()
    // TRAK-906: Send asks first, in a pop-up.
    await page.getByRole('button', { name: 'Send 1 ready report' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Send 1 report' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect.poll(() => published.length).toBe(1)
    expect(published[0].p_objectives).toEqual([{ squad_player_id: 'pedri', progress: [{ player_objective_id: 'o1', status: 'on_track' }], add: ['Wins their headers'] }])

    await list.getByRole('button', { name: /^Gavi Páez/ }).click()
    // Gavi hasn't sent one: no card on his page.
    await expect(page.getByRole('heading', { name: 'Gavi Páez' })).toBeVisible()
    await expect(page.getByRole('region', { name: "Gavi's self-reflection" })).toHaveCount(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
