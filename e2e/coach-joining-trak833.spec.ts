import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-833 (IDP 23/27, index TRAK-810): in a real browser on a laptop and a phone, with the season plan and idp on, a
// draft plan's set-up says "2 of 3 told you about their game" and Remind reaches the one who hasn't answered (a player
// with no account and one waiting for consent aren't asked). In step 3 Pedri's sheet offers his choice first, and "Add
// each player's choice" fills only free places: Pedri's second, not Gavi's (two already), not Rodri's (no answer).
// Production build, synthetic intercepted backend. Test people are footballers.
const coachId = '97833000-0000-4000-8000-000000000001'
type Row = Record<string, unknown>

async function backend(context: BrowserContext, unexpected: string[]) {
  const players: Row[] = [['pedri', 'Pedri González', 'Midfielder', true], ['gavi', 'Gavi Páez', 'Midfielder', true],
    ['rodri', 'Rodri Hernández', 'Midfielder', true], ['fermin', 'Fermín López', 'Midfielder', false], ['lamine', 'Lamine Yamal', 'Attacker', true]]
    .map(([id, name, position, linked], i) => ({ id, coach_user_id: coachId, player_name: name, position, age_group: 'U16', shirt_number: i + 6,
      status: 'active', linked_player_id: linked ? `child-${id}` : null, created_at: '2026-12-01T08:00:00Z' }))
  const answered = (id: string, next: string) => ({ squad_player_id: id, objectives: [], best: ['Long passing'], hard: ['Going up for headers'],
    hard_why: null, next_title: next, next_band: 'physical', next_position: null, sent_at: '2026-12-10T08:00:00Z' })
  const joining = [answered('pedri', 'Wins their headers'), answered('gavi', 'Plays forward first time')]
  const objective = (id: string, title: string, slot: number) => ({ id: `${id}-${slot}`, squad_player_id: id, title, source: 'library',
    season_objective_id: null, created_at: '2026-12-01T08:00:00Z', status: null, retired_at: null })
  let held: Row[] = [objective('pedri', 'Scans before receiving', 1), objective('gavi', 'Scans before receiving', 1), objective('gavi', 'Breaks lines with a pass', 2)]
  const saves: Row[] = [], reminded: Row[] = []
  const user = { id: coachId, email: 'coach@joining833.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coachId, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-joining833-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname, method = req.method()
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: coachId, id: coachId, role: 'coach', full_name: 'Luis de la Fuente' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coachId, organization_id: 'org-833', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/organizations') return json([{ id: 'org-833', name: 'Crescent Park', time_zone: 'Asia/Dubai' }])
    if (path === '/rest/v1/squad_players') return json(players)
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['season_plan', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json(['lamine'])
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    if (path === '/rest/v1/season_plans' && method === 'GET')
      return json([{ id: 'plan-1', squad: 'U16', starts_on: null, ends_on: null, shared_at: null, positions_known: 'yes' }])
    if (path === '/rest/v1/player_objectives' && method === 'GET') return json(held)
    if (path === '/rest/v1/player_reflections') return json(url.searchParams.get('report_day') === 'is.null' ? joining : [])
    if (path === '/rest/v1/rpc/remind_reflections') { reminded.push(req.postDataJSON()); return json(1) }
    if (path === '/rest/v1/rpc/save_player_objectives') {
      const body = req.postDataJSON(), id = body.p_squad_player_id
      saves.push(body)
      held = [...held.filter(o => o.squad_player_id !== id), ...body.p_objectives.map((o: Row, i: number) =>
        ({ ...o, id: `${id}-s${saves.length}-${i}`, squad_player_id: id, created_at: '2026-12-15T10:00:00Z', status: null, retired_at: null }))]
      return route.fulfill({ status: 204, body: '' })
    }
    if (path.startsWith('/rest/v1/') && (method === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(method === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${method} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return { saves, reminded }
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, name] of [[1280, 800, 'laptop'], [390, 844, 'phone']] as const) {
  test(`${name}: the set-up shows who has answered, reminds the rest, and adds each player's choice where there's room`, async ({ context, page }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const { saves, reminded } = await backend(context, unexpected)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/season-plan')

    const count = page.getByRole('region', { name: '2 of 3 told you about their game' })
    await expect(count).toBeVisible({ timeout: 15_000 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak833-setup-${name}.png` })
    await count.getByRole('button', { name: 'Remind 1' }).click()
    await expect(count.getByText('Reminded')).toBeVisible()
    expect(reminded).toEqual([{ p_squad: 'U16', p_report_day: null }])

    await page.goto('/coach/season-plan/objectives')
    await expect(page.getByRole('region', { name: '2 of 3 told you about their game' })).toBeVisible({ timeout: 15_000 })
    const addAll = page.getByRole('button', { name: 'Add each player’s choice (1)' })
    await expect(addAll).toBeVisible()
    await page.getByRole('button', { name: /^Pedri González/ }).click()
    const cards = page.getByRole('dialog').getByRole('group', { name: 'Objectives for Pedri' }).getByRole('button')
    await expect(cards.first()).toHaveText('Wins their headersPedri’s choice')
    await expect(cards.first()).toHaveAttribute('aria-pressed', 'false')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak833-sheet-${name}.png` })
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()

    await page.screenshot({ path: `test-results/trak833-objectives-${name}.png`, fullPage: true })
    await addAll.click()
    await expect(addAll).toBeHidden()
    expect(saves).toEqual([{ p_squad_player_id: 'pedri', p_objectives: [
      { title: 'Scans before receiving', source: 'library', season_objective_id: null },
      { title: 'Wins their headers', source: 'own', season_objective_id: null }] }])
    await expect(page.getByRole('button', { name: /^Pedri González/ })).toContainText('Scans before receiving · Wins their headers')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-852 (fault F7): in Greek on a phone the set-up ran 36 px off the screen. Four "N εβδομάδες" chips need more room
// than their card has, and the page grew to hold them. TRAK-881: a Select now, its five options in full Greek.
test('the set-up in Greek on a phone fits the screen', async ({ context, page }) => {
  await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
  await backend(context, [])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/coach/season-plan')
  await expect(page.getByRole('combobox', { name: 'Ημέρα αναφοράς κάθε' })).toContainText('εβδομάδες', { timeout: 15_000 })
  expect(await sideways(page)).toBeLessThanOrEqual(0)
})
