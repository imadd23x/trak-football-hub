import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-745 (Awards 2/5, index TRAK-743): with the academy's awards switch on, Create › Give an award, in a real browser on
// a laptop (1280 × 800, in Create's pop-up) and a phone (390 × 844, grown out of the "+"): select the squad, the player
// and the award, say why, Give award: sent once, "Award given", closed. Player of the match isn't offered. Nothing
// scrolls sideways. Production build, synthetic intercepted backend. Test people are named after footballers.
const COACH = '97450000-0000-4000-8000-000000000001'

async function backend(context: BrowserContext, given: Record<string, unknown>[], unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e745.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e745-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Alex Ferguson' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-745', coach_role: 'Head Coach', team: 'U18' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements', 'awards'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([
      { id: 'sp-1', coach_user_id: COACH, player_name: 'Iker Casillas', age_group: 'U18', status: 'active', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH, player_name: 'Carles Puyol', age_group: 'U18', status: 'active', linked_player_id: 'u-2' },
      { id: 'sp-3', coach_user_id: COACH, player_name: 'Xavi Hernández', age_group: 'U16', status: 'active', linked_player_id: 'u-3' },
    ])
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/recognition_awards' && req.method() === 'POST') { given.push(req.postDataJSON()); return route.fulfill({ status: 201, body: '' }) }
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/') && (req.method() === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, label] of [[1280, 800, 'laptop'], [390, 844, 'phone']] as const) {
  test(`${label}: Create › Give an award gives one, says "Award given" and closes`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = [], given: Record<string, unknown>[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, given, unexpected)
    await page.goto('/coach/schedule')
    const menuName = 'Create'
    await page.getByRole('button', { name: menuName, exact: true }).click()
    await page.getByRole('menu', { name: menuName }).getByRole('menuitem', { name: 'Give an award' }).click()
    // The laptop's in Create's pop-up (TRAK-711); the phone's grows out of the "+" as Send a task does.
    const form = label === 'laptop' ? page.getByRole('dialog', { name: 'Give an award' }) : page.locator('[data-face="award"]')
    await expect(form).toBeVisible()
    if (label === 'laptop') await expect(form).toHaveAttribute('data-card', '')
    else await expect(page.locator('[data-card]')).toHaveCount(0)

    await form.getByRole('group', { name: 'Squad' }).getByRole('button', { name: 'U18' }).click()
    await form.getByRole('combobox', { name: 'Player' }).click()
    await expect(page.getByRole('option')).toHaveText(['Iker Casillas', 'Carles Puyol'])
    await page.getByRole('option', { name: 'Iker Casillas' }).click()
    await form.getByRole('combobox', { name: 'Award' }).click()
    await expect(page.getByRole('option')).toHaveText(['Player of the Week', 'Player of the Month', 'Player of the Season', 'Most Improved', 'Top Scorer'])
    await page.getByRole('option', { name: 'Player of the Month' }).click()
    await form.getByRole('textbox', { name: 'Why it was given' }).fill('Three clean sheets in a row')
    await page.waitForTimeout(500) // the list's close and the face's growth
    expect(await noSidewaysScroll(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak745-give-award-${label}.png` })

    await form.getByRole('button', { name: 'Give award', exact: true }).click()
    await expect(page.getByText('Award given')).toBeVisible()
    await expect(form).toBeHidden()
    expect(given).toEqual([{ coach_user_id: COACH, coach_name_snapshot: 'Alex Ferguson', squad_player_id: 'sp-1',
      award_type: 'player_of_month', awarded_for: 'Three clean sheets in a row', note: null }])
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
