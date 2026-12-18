import { test, expect, type BrowserContext, type Locator } from '@playwright/test'

// TRAK-879 (Coach mockup 8/13, Imad 17 Dec): "the 'squad' and 'they answer' buttons are off, there is too much space to
// the right and they are bunched up in the left." On the New task form both now fill the row, in equal parts, at
// 390, 1,440 and 2,560 px, in English and Greek. Imad, 18 Dec: the New announcement form's Squad too. Production build, synthetic intercepted backend; a coach with two
// squads, so Squad shows. Test people are named after footballers.
const COACH = '97130000-0000-4000-8000-000000000879'

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: COACH, email: 'coach@e879.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-e879-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.hostname === '127.0.0.1') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Otto Rehhagel' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-879', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([
      { id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH, player_name: 'Theodoros Zagorakis', age_group: 'U18', status: 'active', linked_player_id: 'u-2' },
    ])
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

/** The control's buttons share its row: equal widths, the first at its left and the last at its right (its 3 px inset). */
async function fillsTheRow(control: Locator, count: number) {
  const buttons = control.getByRole('button')
  await expect(buttons).toHaveCount(count)
  const [row, ...boxes] = await Promise.all([control, ...Array.from({ length: count }, (_, i) => buttons.nth(i))].map(async el => (await el.boundingBox())!))
  for (const box of boxes) expect(Math.abs(box.width - boxes[0].width)).toBeLessThanOrEqual(1)
  expect(boxes[0].x - row.x).toBeLessThanOrEqual(5)
  expect(row.x + row.width - (boxes[count - 1].x + boxes[count - 1].width)).toBeLessThanOrEqual(5)
  return row
}

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-879: on the New task form Squad and They answer fill the row in equal parts at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    const w = language === 'el' ? { newTask: 'Νέα εργασία', squad: 'Ομάδα', answer: 'Απαντούν', review: 'Έτοιμο για έλεγχο' }
      : { newTask: 'New task', squad: 'Squad', answer: 'They answer', review: 'Ready for review' }
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/coach/tasks')
    const form = page.getByRole('region', { name: w.newTask })
    await expect(form).toBeVisible()
    const squad = form.getByRole('group', { name: w.squad }), answer = form.getByRole('group', { name: w.answer })
    await expect(squad.getByRole('button', { name: 'U18' })).toBeVisible()
    // As wide as the form's other fields: To is the list under Squad.
    const to = (await form.getByRole('combobox').first().boundingBox())!
    for (const row of [await fillsTheRow(squad, 2), await fillsTheRow(answer, 3)]) {
      expect(Math.abs(row.x - to.x)).toBeLessThanOrEqual(1)
      expect(Math.abs(row.width - to.width)).toBeLessThanOrEqual(1)
    }
    // Every word whole: nothing scrolls inside the switch.
    expect(await answer.locator(':scope > div').evaluate(track => track.scrollWidth - track.clientWidth)).toBeLessThanOrEqual(0)
    await answer.getByRole('button', { name: w.review }).click()
    await expect(answer.getByRole('button', { name: w.review })).toHaveAttribute('aria-pressed', 'true')
    await squad.getByRole('button', { name: 'U18' }).click()
    await expect(squad.getByRole('button', { name: 'U18' })).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(400)
    await form.screenshot({ path: testInfo.outputPath(`879-form-${width}-${language}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-879: on the New announcement form Squad fills the row in equal parts at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    const w = language === 'el' ? { form: 'Νέα ανακοίνωση', squad: 'Ομάδα' } : { form: 'New announcement', squad: 'Squad' }
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    if (language === 'el') await context.addInitScript(() => localStorage.setItem('trak.language', 'el'))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/coach/announcements')
    const form = page.getByRole('region', { name: w.form })
    await expect(form).toBeVisible()
    const squad = form.getByRole('group', { name: w.squad })
    await expect(squad.getByRole('button', { name: 'U18' })).toBeVisible()
    // As wide as the message under it.
    const row = await fillsTheRow(squad, 2), message = (await form.getByRole('textbox').first().boundingBox())!
    expect(Math.abs(row.x - message.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(row.width - message.width)).toBeLessThanOrEqual(1)
    await squad.getByRole('button', { name: 'U18' }).click()
    await expect(squad.getByRole('button', { name: 'U18' })).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(400)
    await form.screenshot({ path: testInfo.outputPath(`879-announcement-${width}-${language}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
