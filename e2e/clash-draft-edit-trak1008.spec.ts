import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-1008 (Imad, 23 Dec): a draft match clashes with a training that has already started. Its notice says "Change
// the time to publish it." The draft's card and its pop-up now offer the pencil, and its page lets the time change. A
// started published event stays fixed (TRAK-230). Phone and laptop. Production build, synthetic intercepted backend;
// the browser's clock is Wed 23 Dec 2026, 19:00 in Dubai, two hours after both events started.
const COACH = '97120000-0000-4000-8000-000000001008'
const NOW = '2026-12-23T15:00:00Z'
const base = { coach_user_id: COACH, event_date: '2026-12-23', start_time: '17:00:00', starts_at: '2026-12-23T13:00:00Z',
  ends_at: null, venue: 'Trak Test Pitch', notes: null, source: 'manual', meet_time: null, kit: null, status: 'scheduled',
  cancel_reason: null, series_id: null, family_note: null, organization_id: 'org-1008' }
const TRAINING = { ...base, id: '10080000-0000-4000-8000-000000000001', title: 'Shooting fun', event_type: 'training',
  end_time: '18:00:00', opponent: null, home_away: null, published: true, squad: 'U12' }
const DRAFT = { ...base, id: '10080000-0000-4000-8000-000000000002', title: 'vs Desert Thistle', event_type: 'match',
  end_time: null, opponent: 'Desert Thistle', home_away: 'home', published: false, squad: 'U16' }

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e1008.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.parse('2026-12-24T00:00:00Z') / 1000)
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e1008-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-1008', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/coach_calendar_events' && req.method() === 'GET') {
      const id = url.searchParams.get('id')?.replace(/^eq\./, '')
      return json([TRAINING, DRAFT].filter(row => !id || row.id === id))
    }
    // Nothing else exists. A write would be a bug in a read-only look.
    if (path.startsWith('/rest/v1/') && (req.method() === 'GET' || path.startsWith('/rest/v1/rpc/'))) return json([])
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`${width} px: a clashing draft that has started keeps its pencil; the started training doesn't`, async ({ page, context }, info) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.clock.setFixedTime(new Date(NOW))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)

    await page.goto('/coach/schedule')
    await expect(page.getByText('Clashes with Shooting fun, 17:00–18:00')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Change the time to publish it.')).toBeVisible()
    // The draft: Edit, Delete and Publish. The started training: no Edit (TRAK-230).
    const edit = page.getByRole('button', { name: 'Edit vs Desert Thistle' })
    await expect(edit).toBeVisible()
    await expect(page.getByRole('button', { name: 'Publish vs Desert Thistle' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Delete vs Desert Thistle' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Edit Shooting fun' })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0)
    await info.attach(`events-${width}`, { body: await page.screenshot(), contentType: 'image/png' })

    // Its pop-up has the pencil too.
    await page.getByRole('button', { name: 'vs Desert Thistle', exact: true }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('button', { name: 'Edit event' })).toBeVisible()
    await info.attach(`popup-${width}`, { body: await page.screenshot(), contentType: 'image/png' })
    await page.keyboard.press('Escape')

    // The pencil opens the match's page, where its time has a pencil of its own.
    await edit.click()
    await expect(page).toHaveURL(new RegExp(`/coach/(events|matches)/${DRAFT.id}`))
    await expect(page.getByRole('button', { name: 'Edit When' })).toBeVisible({ timeout: 15_000 })
    await page.getByRole('button', { name: 'Edit When' }).click()
    // A phone's sheet or a laptop's inline editor: the kick-off can be changed and saved.
    await expect(page.getByText('Kickoff', { exact: true }).locator('visible=true').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save', exact: true }).locator('visible=true').first()).toBeEnabled()
    await info.attach(`when-${width}`, { body: await page.screenshot(), contentType: 'image/png' })

    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
