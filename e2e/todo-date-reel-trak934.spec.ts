import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-934 (Imad, 19 Dec): "when i add a To-do through the home tab, the 'Select date' needs to be a date reel like ui
// arc's." Choosing Select a date opens Arc's Date reel at once (day, month, year, Tomorrow and Done under it), as Tasks'
// Due (TRAK-880). A day before today springs back to today; Escape keeps the day the field had; Add saves the day picked.
// The page's clock is fixed on Friday 18 Dec 2026, so the field starts on Sunday the 20th. A phone (390) in English and
// Greek, a laptop (1440) and a 27" screen (2560). Production build, synthetic backend. Test people are named after
// footballers.
const COACH = '99340000-0000-4000-8000-000000000001'
const NOW = new Date('2026-12-18T10:00:00')

async function backend(context: BrowserContext, language: 'en' | 'el') {
  const saved: Record<string, unknown>[] = [], unexpected: string[] = []
  const user = { id: COACH, email: 'coach@e934.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (lang === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-e934-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (rows: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(rows), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/profiles') return json([{ user_id: COACH, id: COACH, role: 'coach', full_name: 'Fernando Santos' }])
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-934', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/coach_todos' && req.method() === 'POST') { saved.push(req.postDataJSON()); return route.fulfill({ status: 201, body: '' }) }
    // Layout only: every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return { saved, unexpected }
}

const WORDS = {
  en: { add: 'Add a to-do', what: 'What do you need to do?', pick: 'Select a date', date: 'Date', reels: ['Day', 'Month', 'Year'],
    tomorrow: 'Tomorrow', done: 'Done', save: 'Add' },
  el: { add: 'Πρόσθεσε εκκρεμότητα', what: 'Τι πρέπει να κάνεις;', pick: 'Διάλεξε ημερομηνία', date: 'Ημερομηνία',
    reels: ['Ημέρα', 'Μήνας', 'Έτος'], tomorrow: 'Αύριο', done: 'Τέλος', save: 'Προσθήκη' },
}
/** The date field: its button is named by the label, then the day it holds. (No \b: Greek isn't \w.) */
const field = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}(\\s|$)`) })

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [2560, 1440, 'en']] as const) {
  test(`TRAK-934: a to-do's Select a date opens the Date reel at ${width} px (${language})`, async ({ page, context }, testInfo) => {
    const w = WORDS[language], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const { saved, unexpected } = await backend(context, language)
    await page.clock.setFixedTime(NOW)
    await page.setViewportSize({ width, height })
    await page.goto('/coach/home')
    await page.getByRole('button', { name: w.add, exact: true }).click()
    const form = page.getByRole('form', { name: w.add })
    await form.getByRole('textbox', { name: w.what }).fill('Book the minibus for Saturday')
    // No browser date box: choosing Select a date opens the reel at once, on the day the field starts on.
    await form.getByRole('button', { name: w.pick, exact: true }).click()
    await expect(form.locator('input[type="date"]')).toHaveCount(0)
    const reel = page.getByRole('group', { name: w.date, exact: true })
    await expect(reel.getByRole('spinbutton')).toHaveCount(3)
    expect(await reel.getByRole('spinbutton').evaluateAll(els => els.map(el => el.getAttribute('aria-label')))).toEqual(w.reels)
    const day = reel.getByRole('spinbutton').first()
    await expect(day).toHaveAttribute('aria-valuetext', '20')
    await expect(reel.getByRole('spinbutton').nth(2)).toHaveAttribute('aria-valuetext', '2026')
    await expect(day).toBeFocused()
    await expect(reel.getByRole('button', { name: w.tomorrow, exact: true })).toBeVisible()
    // All of it on screen.
    const box = (await reel.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(height)
    // Nothing covers or cuts off Done (the to-do list's rounded edge clipped it at first).
    const done = reel.getByRole('button', { name: w.done, exact: true }), doneBox = (await done.boundingBox())!
    for (const y of [doneBox.y + 2, doneBox.y + doneBox.height / 2, doneBox.y + doneBox.height - 2])
      expect(await done.evaluate((el, [x, y]) => document.elementFromPoint(x, y)?.closest('button') === el, [doneBox.x + doneBox.width / 2, y])).toBe(true)
    await page.keyboard.press('ArrowDown')
    await expect(day).toHaveAttribute('aria-valuetext', '21')
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`934-reel-${width}-${language}.png`) })
    await reel.getByRole('button', { name: w.done, exact: true }).click()
    await expect(reel).toHaveCount(0)
    await expect(field(page, w.date)).toContainText('21')

    // Five days back is the 16th, before today: it springs back to today, the 18th. Escape keeps the 21st.
    await field(page, w.date).click()
    await expect(day).toHaveAttribute('aria-valuetext', '21')
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp')
    await expect(day).toHaveAttribute('aria-valuetext', '18')
    await page.keyboard.press('Escape')
    await expect(reel).toHaveCount(0)
    await expect(field(page, w.date)).toContainText('21')
    await page.screenshot({ path: testInfo.outputPath(`934-picked-${width}-${language}.png`) })

    await form.getByRole('button', { name: w.save, exact: true }).click()
    await expect.poll(() => saved[0]).toEqual({ title: 'Book the minibus for Saturday', due_on: '2026-12-21', urgent: false })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
