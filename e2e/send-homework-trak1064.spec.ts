import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-1064: on a coach's New task form, Send homework sits on one line with What to do, on a narrow phone (360 px), a
// phone and a laptop, in English and Greek; it swaps in the topics and Write a task brings the words back. The same in
// Create's pop-up on a laptop. Nothing scrolls sideways. Production build, synthetic intercepted backend. Test people
// are footballers.
const COACH = '97106400-0000-4000-8000-000000000001'

async function signIn(context: BrowserContext, id: string) {
  const user = { id, email: `${id.slice(-1)}@e1064.test`, email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: id, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e1064-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  return user
}

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = await signIn(context, COACH)
  const sent: Record<string, unknown>[] = []
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Otto Rehhagel' }],
    '/rest/v1/coach_details': [{ user_id: COACH, organization_id: 'org-1064', coach_role: 'Head Coach', team: 'U16' }],
    '/rest/v1/squad_players': [
      { id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1', age: 15, position: 'Defender' },
      { id: 'sp-2', coach_user_id: COACH, player_name: 'Traianos Dellas', age_group: 'U16', status: 'active', linked_player_id: 'u-2', age: 15, position: 'Defender' },
    ],
    '/rest/v1/play_it_right_homework': [{ part: 'phy01', squad_player_id: null }],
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


const WORDS = {
  en: { form: 'New task', what: 'What to do', homework: 'Send homework', task: 'Write a task', topics: "This week's topics", answer: 'They answer' },
  el: { form: 'Νέα εργασία', what: 'Τι να κάνουν', homework: 'Άσκηση για το σπίτι', task: 'Γράψτε εργασία', topics: 'Θέματα της εβδομάδας', answer: 'Απαντούν' },
}

/** The label and the button share one line, and neither wraps. */
async function oneLine(form: Locator, label: string, button: string) {
  const words = (await form.getByText(label, { exact: true }).first().boundingBox())!, small = (await form.getByRole('button', { name: button }).boundingBox())!
  expect(words.height).toBeLessThanOrEqual(21)
  expect(small.height).toBeLessThanOrEqual(45)
  expect(Math.abs(words.y + words.height / 2 - small.y - small.height / 2)).toBeLessThanOrEqual(2)
  expect(words.x + words.width).toBeLessThanOrEqual(small.x)
}

async function swap(page: Page, form: Locator, w: typeof WORDS.en) {
  await oneLine(form, w.what, w.homework)
  await form.getByRole('textbox', { name: w.what }).fill('Bring your shin pads')
  const before = (await form.getByRole('button', { name: w.homework }).boundingBox())!
  await form.getByRole('button', { name: w.homework }).click()
  await expect(form.getByRole('group', { name: w.topics })).toBeVisible({ timeout: 15_000 })
  await expect(form.getByRole('group', { name: w.answer })).toHaveCount(0)
  await oneLine(form, w.topics, w.task)
  // In the same place: the same line, at the same right edge.
  const after = (await form.getByRole('button', { name: w.task }).boundingBox())!
  expect(Math.abs(after.x + after.width - before.x - before.width)).toBeLessThanOrEqual(1)
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  await form.getByRole('button', { name: w.task }).click()
  await expect(form.getByRole('textbox', { name: w.what })).toHaveValue('Bring your shin pads')
  await expect(form.getByRole('group', { name: w.answer })).toBeVisible()
  expect(await sideways(page)).toBeLessThanOrEqual(0)
}

for (const [width, height, language] of [[360, 740, 'en'], [360, 740, 'el'], [393, 852, 'en'], [393, 852, 'el'], [1440, 900, 'en'], [1440, 900, 'el']] as const) {
  test(`Tasks, ${width} px (${language}): Send homework and back`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/coach/tasks')
    await swap(page, page.getByRole('region', { name: WORDS[language].form }), WORDS[language])
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  })
}

test('Create, on a laptop: Send homework and back in the pop-up, and homework is sent', async ({ page, context }) => {
  const unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewportSize({ width: 1440, height: 900 })
  const sent = await backend(context, unexpected)
  await page.goto('/coach/schedule')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('menu', { name: 'Create' }).getByRole('menuitem', { name: 'Send a task' }).click()
  const popup = page.getByRole('dialog', { name: 'Send a task' })
  await expect(popup.getByRole('textbox', { name: 'What to do' })).toBeVisible()
  await page.waitForTimeout(500)
  await swap(page, popup, WORDS.en)
  await popup.getByRole('button', { name: 'Send homework' }).click()
  await popup.getByRole('button', { name: /^Due/ }).click()
  await page.getByRole('dialog', { name: 'Due', exact: true }).getByRole('button', { name: 'Done', exact: true }).click()
  await popup.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => sent.length).toBe(1)
  expect(errors).toEqual([])
  expect(unexpected).toEqual([])
})
