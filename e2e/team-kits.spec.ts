import { test, expect } from '@playwright/test'

// Actual app routes against a synthetic intercepted backend. Database permissions
// are separately exercised by supabase/tests/team_kits.sql, never a shared project.
test('coach saves squad kits, publishes a kit event and reopens its announcement', async ({ page, context }, testInfo) => {
  const coach = '98203000-0000-4000-8000-000000000010'
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai' }).format(new Date())
  const user = { id: coach, email: 'coach@kits.invalid', email_confirmed_at: `${day}T00:00:00Z`, created_at: `${day}T00:00:00Z`,
    aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  // The page's clock is fixed at 08:00 UTC below. The session must outlive that
  // clock, not the real one: run before 07:00 UTC, an hour from now had already
  // expired at 08:00 and the app refreshed its token in a loop.
  const clockAt = new Date(`${day}T08:00:00Z`)
  const exp = Math.floor(Math.max(Date.now(), clockAt.getTime()) / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: coach, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  let kits: Record<string, unknown> | null = null
  let event: Record<string, unknown> | null = null
  const errors: string[] = [], unexpected: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(request.url()); return route.abort() }
    const json = (value: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(value) })
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/profiles') return json([{ id: coach, user_id: coach, role: 'coach', full_name: 'Synthetic Coach' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: coach, organization_id: 'org-203' }])
    // TRAK-196: Home's quiet line names the academy.
    if (path === '/rest/v1/organizations') return json([{ id: 'org-203', name: 'Synthetic Academy' }])
    if (path === '/rest/v1/squad_players') return json([
      { id: 'sp-203', coach_user_id: coach, player_name: 'Synthetic Player', status: 'active', age_group: 'U14', linked_player_id: null },
    ])
    if (path === '/rest/v1/coach_team_kits') {
      if (request.method() === 'POST') { kits = request.postDataJSON(); return json({ kits: kits?.kits }) }
      return json(kits ? [kits] : [])
    }
    if (path === '/rest/v1/coach_calendar_events') {
      if (request.method() === 'POST') {
        const body = request.postDataJSON()
        event = { ...(Array.isArray(body) ? body[0] : body), id: 'event-203', status: 'scheduled', sequence: 0 }
      } else if (request.method() === 'PATCH') event = { ...event, ...request.postDataJSON() }
      return json(event ? [event] : [])
    }
    if (path === '/rest/v1/rpc/my_session_is_live' || path === '/rest/v1/rpc/feature_on') return json(true)
    // TRAK-350: the season plan's switch is on here, so Home asks for the squad's plan; there is none.
    if (path === '/rest/v1/season_plans') return json([])
    // TRAK-355: who the coach is watching; no one.
    if (path === '/rest/v1/player_watches') return json([])
    if (path === '/rest/v1/rpc/coach_squad_player_consent_required') return json(false)
    // TRAK-312: the whole roster in one check; the ids still waiting.
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    // TRAK-262: notification_settings is coach Home's Needs you switch (no row: on).
    if (['coach_sessions', 'coach_assessments', 'event_absences', 'session_attendance', 'coach_shared_feedback', 'matches', 'recognition_awards', 'notification_settings',
      // TRAK-286: no game plan, shared or not.
      'game_plans', 'game_plan_players', 'game_shares', 'game_evaluations', 'game_evaluation_players', 'game_evaluation_notes', 'game_review_for_family', 'game_review_for_player', 'training_plans', 'training_plan_practices', 'training_notes',
      // TRAK-617: the players' avatars, read where their faces show (the event sheet's Attending); none set.
      'squad_player_profiles'].some(t => path === `/rest/v1/${t}`)) return json([])
    if (path === '/rest/v1/telemetry_events') return json(null)
    // TRAK-261: the coach's notification switches (the bell's "Can't make it"); no row means on.
    if (path === '/rest/v1/notification_settings') return json([])
    // TRAK-135 (#369): Publish asks the server to send the families' emails, fire-and-forget,
    // so whether it lands before the test ends is timing; expect it either way.
    if (path === '/functions/v1/send-event-emails') return json({ accepted: true })
    if (path.startsWith('/rest/v1/rpc/')) return json([])
    // TRAK-741: what the person has already seen, saved on their account; none here.
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(request.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    unexpected.push(`${request.method()} ${path}`)
    return route.fulfill({ status: 500, body: 'Unmocked request blocked' })
  })
  await page.clock.setFixedTime(clockAt)
  await page.goto('/coach/schedule')
  // TRAK-689: New event is the "+"'s short form; More details opens the match's own page, where Kit is a group of its own.
  await page.getByRole('button', { name: 'Create' }).click()
  await page.getByRole('menuitem', { name: 'New event' }).click()
  const form = page.getByRole('dialog', { name: 'New event' })
  await form.getByRole('button', { name: 'Match', exact: true }).click()
  await form.getByLabel('Opponent').fill('Synthetic United')
  await form.getByRole('button', { name: /^Kickoff\b/ }).click()
  await page.getByRole('option', { name: '16:00', exact: true }).click()
  await form.getByRole('button', { name: 'More details' }).click()
  await expect(page).toHaveURL(/\/coach\/matches\/event-203/)
  await page.getByRole('button', { name: 'Edit Kit', exact: true }).click()
  const kit = page.getByRole('dialog', { name: 'Kit' })
  await kit.getByRole('button', { name: 'Set up team kits' }).click()
  await kit.getByLabel('Start with a color set').selectOption('burgundy-gold')
  await kit.getByLabel('Home shirt style').selectOption('stripes')
  await kit.getByRole('button', { name: 'Save team kits', exact: true }).click()
  await kit.getByRole('button', { name: 'Edit team kits' }).waitFor()
  await page.screenshot({ path: testInfo.outputPath('kit-selection.png'), fullPage: true })
  await kit.getByRole('radio', { name: /^Away/ }).click()
  await expect(kit.getByRole('heading', { name: 'Away kit' })).toBeVisible()
  await kit.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(kit).not.toBeVisible()
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect.poll(() => event).toMatchObject({ published: true, kit_snapshot: { version: 1, slot: 'away', design: { shirt: '#F5F3EC' } } })
  // TRAK-653: reopened from the match's card on Events. Home's week, where it used to be reopened, is gone (TRAK-611).
  await page.goto('/coach/schedule')
  await page.getByRole('button', { name: String(event?.title ?? 'League'), exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'vs Synthetic United' })
  await expect(sheet.getByRole('heading', { name: 'Away kit' })).toBeVisible()
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(sheet.getByRole('img', { name: /Away kit:/ })).toBeVisible()
    await expect.poll(async () => (await sheet.boundingBox())?.y ?? 1000).toBeLessThan(100)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`announcement-${width}.png`), fullPage: true })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await sheet.locator('.trak-kit-animated > g').evaluateAll(parts => parts.every(part => getComputedStyle(part).animationName === 'none'))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(sheet).not.toBeVisible()
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
