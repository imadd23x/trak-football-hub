import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1003 (Play It Right, new look 11/15): in a real browser on a phone (390 × 844) and a laptop (1440 × 900). A coach's
// New task offers All topics, by area and station, and reads a topic whole before sending; the preview is the player's
// homework row. From Create's pop-up on a laptop, All topics opens over it and the pop-up stays. A player sees the topic
// under From Coach on Play It Right, and its page says who from with the line. Nothing scrolls sideways. Production build,
// synthetic intercepted backend. Test people are footballers.
const COACH = '97100300-0000-4000-8000-000000000001'
const PLAYER = '97100300-0000-4000-8000-000000000002'
const LINE = 'You cover Dellas when he steps in.'
const due = new Date(Date.now() + 3 * 86_400_000).toISOString()

async function signIn(context: BrowserContext, id: string) {
  const user = { id, email: `${id.slice(-1)}@e1003.test`, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e1003-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  return user
}

async function backend(context: BrowserContext, who: 'coach' | 'player', unexpected: string[]) {
  const user = await signIn(context, who === 'coach' ? COACH : PLAYER)
  const sent: Record<string, unknown>[] = []
  const rows: Record<string, unknown> = who === 'coach' ? {
    '/rest/v1/profiles': [{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Otto Rehhagel' }],
    '/rest/v1/coach_details': [{ user_id: COACH, organization_id: 'org-1003', coach_role: 'Head Coach', team: 'U16' }],
    '/rest/v1/squad_players': [
      { id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1', age: 15, position: 'Defender' },
      { id: 'sp-2', coach_user_id: COACH, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', linked_player_id: 'u-2', age: 15, position: 'Defender' },
    ],
    '/rest/v1/play_it_right_homework': [{ part: 'phy01', squad_player_id: null }],
  } : {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Angelos Charisteas' }],
    '/rest/v1/squad_players': [{ id: 'sp-1', coach_user_id: COACH, age_group: 'U16', status: 'active', position: 'Defender', player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': [{ date_of_birth: `${new Date().getUTCFullYear() - 15}-01-01` }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/my_tasks': [{ task_id: 't-topic', title: 'Play It Right: First touch', source_type: 'play_it_right', source_id: 'h-1', answer_kind: 'done',
      due_at: due, time_zone: 'UTC', answered: false, outdated: false, updated: false, coach_name: 'Otto Rehhagel', sent_at: '2026-12-28T09:00:00Z' }],
    '/rest/v1/rpc/my_play_it_right_homework': [{ part: 'tec05', moment_ids: ['tec051', 'tec055', 'tec052', 'tec058', 'tec053', 'tec059'], why_line: LINE }],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/send_play_it_right_topic') { sent.push(req.postDataJSON()); return json('task-1') }
    if (path === '/rest/v1/user_seen_marks' || path === '/rest/v1/play_it_right_played') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    if (path in rows) return json(rows[path])
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return sent
}

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/trak1003-${name}.png` })

for (const [width, height, size] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${size}: a coach picks from All topics, reads it whole, previews the player's row and sends it`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const sent = await backend(context, 'coach', unexpected)
    await page.goto('/coach/tasks')
    await page.getByRole('group', { name: 'What' }).getByRole('button', { name: 'Play It Right' }).click()
    await expect(page.getByRole('group', { name: 'This week\'s topics' })).toBeVisible({ timeout: 15_000 })

    await page.getByRole('button', { name: 'All topics' }).click()
    const all = page.getByRole('dialog', { name: 'All topics' })
    await expect(all).toBeVisible()
    await all.getByRole('group', { name: 'Area' }).getByRole('button', { name: 'Physical' }).click()
    await expect(all.getByRole('button', { name: /Already sent$/ })).toBeDisabled()
    await expect(all.getByRole('button', { name: /^Food and drink/ })).toBeEnabled()
    await page.waitForTimeout(500)
    await shot(page, `${size}-all-topics`)
    await all.getByRole('button', { name: /^Strong middle/ }).click()
    await expect(all).toBeHidden()
    const picked = await page.getByRole('radio', { checked: true }).locator('xpath=ancestor::label').textContent()

    await page.getByRole('button', { name: 'Read the topic' }).click()
    const read = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'The rounds' }) })
    await expect(read).toBeVisible()
    await page.waitForTimeout(500)
    await shot(page, `${size}-read-topic`)
    await page.keyboard.press('Escape')
    await expect(read).toBeHidden()

    await page.getByRole('button', { name: /^Due/ }).click()
    await page.getByRole('dialog', { name: 'Due', exact: true }).getByRole('button', { name: 'Done', exact: true }).click()
    const preview = page.getByTestId('task-preview')
    await expect(preview.getByRole('button', { name: /^Play: / })).toBeAttached()
    await preview.scrollIntoViewIfNeeded()
    await shot(page, `${size}-preview`)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Send', exact: true }).click()
    await expect.poll(() => sent.length).toBe(1)
    expect(picked).toContain(sent[0]!.p_topic_name as string)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })

  test(`${size}: a player sees the topic under From Coach, and its page says who from with the line`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, 'player', unexpected)
    await page.goto('/player/development/play-it-right')
    const from = page.getByRole('region', { name: 'From Coach Otto Rehhagel' })
    await expect(from.getByText(LINE)).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(400)
    await shot(page, `${size}-player-from-coach`)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await from.getByRole('link', { name: 'First touch' }).click()
    const card = page.getByRole('article', { name: 'First touch' })
    await expect(card.getByText(LINE)).toBeVisible()
    await expect(card.getByText(/^From Coach Otto Rehhagel, due /)).toBeVisible()
    await page.waitForTimeout(400)
    await shot(page, `${size}-player-topic`)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

for (const [width, height, size] of [[1440, 900, 'laptop']] as const) {
  test(`${size}: from Create, All topics opens over its form, and picking one leaves the form with it selected`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, 'coach', unexpected)
    await page.goto('/coach/schedule')
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'Send a task' }).click()
    const popup = page.getByRole('dialog', { name: 'Send a task' })
    await popup.getByRole('group', { name: 'What' }).getByRole('button', { name: 'Play It Right' }).click()
    await popup.getByRole('button', { name: 'All topics' }).click()
    const all = page.getByRole('dialog', { name: 'All topics' })
    await expect(all).toBeVisible()
    await page.waitForTimeout(500)
    // The pop-up under it is dimmed too: All topics' dimming comes after it, on a level no lower than it.
    expect(await page.evaluate(() => {
      const [under, over] = [...document.querySelectorAll('[data-card]')]
      const level = (el: Element | null | undefined) => Number(getComputedStyle(el!).zIndex)
      const dim = over!.parentElement!.previousElementSibling
      return !!(under!.compareDocumentPosition(dim!) & Node.DOCUMENT_POSITION_FOLLOWING) && level(dim) >= level(under!.parentElement)
    })).toBe(true)
    await shot(page, `${size}-create-all-topics`)
    await all.getByRole('group', { name: 'Area' }).getByRole('button', { name: 'Attitude' }).click()
    await all.getByRole('button', { name: /^Use your mistakes/ }).click()
    await expect(all).toBeHidden()
    await expect(popup).toBeVisible()
    await expect(popup.getByRole('radio', { name: /Use your mistakes/, checked: true })).toBeVisible()
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}
