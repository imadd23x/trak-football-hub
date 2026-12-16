import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-735 (Player look 12/15, index TRAK-723): with player_frame on, Profile in a real browser on a
// laptop (1440×900) and a phone (390×844): the shirt badge in kit lettering, the rows with their state, the App's
// theme, and Who sees your Trak with the coach and the parent by name, last; one column at both sizes; nothing scrolls
// sideways. TRAK-765: the rows take in Settings (Notifications, Account, each a page of Profile's own); no Settings row,
// no Sign out button; a player's /settings opens Profile. Production build, synthetic
// intercepted backend.
const PLAYER = '97735000-0000-4000-8000-000000000001'
const PLAN = {
  squad_player_id: 'sq-735', squad: 'U16', coach_name: 'Luis Enrique', time_zone: 'Asia/Dubai', starts_on: '2026-08-01',
  ends_on: '2027-05-31', eval_every: 'month', eval_day: 0, last_evaluation_on: null, position: 'Right wing', also_plays: [], roles: [],
  season_objectives: [], objectives: [], is_new: false, shared_at: '2026-08-01T10:00:00Z',
}

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@profile735.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-profile735-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/squad_players': [{ id: 'sq-735', coach_user_id: 'coach-735', linked_player_id: PLAYER, age_group: 'U16', status: 'active', shirt_number: 10 }],
    '/rest/v1/player_parent_links': [{ parent_user_id: 'parent-735' }],
    '/rest/v1/rpc/my_calendar_link': [{ created_at: '2026-10-02T10:00:00Z', last_fetched_at: null }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/season_plan_for_player': [PLAN],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    // The player's own profile, or the names of his coach and parent.
    if (path === '/rest/v1/profiles') return json((url.searchParams.get('user_id') ?? '').startsWith('in.')
      ? [{ user_id: 'coach-735', full_name: 'Luis Enrique' }, { user_id: 'parent-735', full_name: 'Sheila Ebana' }]
      : [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Lamine Yamal' }])
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

for (const [width, height, label] of [[1440, 900, 'laptop'], [390, 844, 'phone']] as const) {
  test(`Profile in the player look, on a ${label}: you, the rows, the theme and who sees your Trak, in one column; Account is its own page`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/player/profile')
    await expect(page.getByRole('heading', { level: 1, name: 'Profile' })).toBeVisible({ timeout: 15_000 })

    const you = page.getByRole('region', { name: 'You', exact: true })
    await expect(you).toContainText('Lamine Yamal', { timeout: 15_000 })
    await expect(you).toContainText('Right wing, U16')
    await expect(you).toContainText('Crescent Park, Coach Luis Enrique, 2026/27')
    const badge = you.locator('[data-shirt="10"]')
    await expect(badge).toHaveText('10')
    await expect(badge).toHaveCSS('font-family', /Big Shoulders/)
    expect((await badge.boundingBox())!.width).toBe(64)

    const rows = page.getByRole('navigation', { name: 'Profile' }).getByRole('listitem')
    await expect(rows).toHaveText(['CalendarIn your calendar', 'LanguageEnglish', 'NotificationsOn', 'Your parentLinked', 'How Trak works', 'Account'])
    const who = page.getByRole('region', { name: 'Who can see your Trak' })
    // TRAK-756: each with what they see.
    await expect(who.getByRole('listitem')).toHaveText(['YouEverything your coaches share with you',
      'Your coachesWhat they write about you, and your repliesLuis Enrique',
      'Your parentYour reports, objectives, events and attendanceSheila Ebana',
      'Your teammatesThe line-up and what the squad is working on'])
    await expect(page.getByRole('region', { name: 'Parent invitations' })).toHaveCount(0)
    await expect(page.getByRole('radiogroup', { name: 'Application theme' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0)

    // One column, in the phone's order: You, the rows, App, Who sees. Polled: each part loads into place.
    await expect.poll(async () => {
      const boxes = await Promise.all([you, page.getByRole('navigation', { name: 'Profile' }), page.getByRole('region', { name: 'App' }), who]
        .map(part => part.boundingBox()))
      return boxes.every((box, i) => i === 0 || box!.y >= boxes[i - 1]!.y + boxes[i - 1]!.height)
    }).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    // TRAK-765: Account opens its own page under Profile: the top bar names it and leads back to Profile.
    await rows.getByRole('link', { name: /Account/ }).click()
    await expect(page).toHaveURL(/\/player\/profile\/account$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeAttached()
    await expect(page.getByRole('listitem').filter({ hasText: 'This phone' }).getByRole('button', { name: 'Sign out' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Delete my account' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await page.getByRole('link', { name: 'Profile' }).first().click()
    await expect(page).toHaveURL(/\/player\/profile$/)

    // A player's Settings is Profile now.
    await page.goto('/settings#language')
    await expect(page).toHaveURL(/\/player\/profile\/language$/, { timeout: 15_000 })
    await expect(page.getByRole('radio', { name: 'English' })).toHaveAttribute('aria-checked', 'true')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
