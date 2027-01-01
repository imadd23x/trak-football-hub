import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test'

// TRAK-880 (Coach mockup 9/13, Imad 17 Dec): "the 'Ask for Got it' needs to say 'Ask for confirmation'. and the 'select
// date' needs to use ui arc's date reel component." Tasks' Due and Announcements' Answer by open Arc's Date reel (day,
// month, year, in that order in English and Greek) with Tomorrow and Done under it, set by keyboard, mouse and touch.
// A day before today springs back to today. The page's clock is fixed on Friday 18 Dec 2026, so the reel opens on
// tomorrow, the 19th. Production build, synthetic intercepted backend; a coach with two squads. Test people are named
// after footballers.
const COACH = '97130000-0000-4000-8000-000000000880'
const NOW = new Date('2026-12-18T10:00:00')

type Posted = { path: string; body: Record<string, unknown> }
async function open(page: Page, context: BrowserContext, path: string, width: number, height: number, language: 'en' | 'el', now = NOW) {
  const posted: Posted[] = [], unexpected: string[] = [], errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const user = { id: COACH, email: 'coach@e880.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: COACH, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, lang]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (lang === 'el') localStorage.setItem('trak.language', 'el')
  }, [{ access_token: token, refresh_token: 'synthetic-e880-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, language] as const)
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
    if (path === '/rest/v1/coach_details') return json([{ user_id: COACH, organization_id: 'org-880', coach_role: 'Head Coach', team: 'U16' }])
    if (path === '/rest/v1/rpc/my_session_is_live') return json(true)
    if (path === '/rest/v1/rpc/feature_on') return json(['events', 'games', 'training', 'tasks', 'announcements'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/squad_players') return json([
      { id: 'sp-1', coach_user_id: COACH, player_name: 'Angelos Charisteas', age_group: 'U16', status: 'active', linked_player_id: 'u-1' },
      { id: 'sp-2', coach_user_id: COACH, player_name: 'Theodoros Zagorakis', age_group: 'U18', status: 'active', linked_player_id: 'u-2' },
    ])
    if (path === '/rest/v1/rpc/coach_squad_players_consent_pending') return json([])
    if (path === '/rest/v1/rpc/create_task' || path === '/rest/v1/rpc/publish_announcement') { posted.push({ path, body: req.postDataJSON() }); return json('ok-1') }
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  await page.clock.setFixedTime(now)
  await page.setViewportSize({ width, height })
  await page.goto(path)
  return { posted, unexpected, errors }
}

const WORDS = {
  en: { newTask: 'New task', newAnnouncement: 'New announcement', due: 'Due', answerBy: 'Answer by', reels: ['Day', 'Month', 'Year'], done: 'Done', tomorrow: 'Tomorrow', what: 'What to do', send: 'Send',
    ask: 'Ask for confirmation', message: 'Message', post: 'Post' },
  el: { newTask: 'Νέα εργασία', newAnnouncement: 'Νέα ανακοίνωση', due: 'Έως', answerBy: 'Απάντηση έως', reels: ['Ημέρα', 'Μήνας', 'Έτος'], done: 'Τέλος', tomorrow: 'Αύριο', what: 'Τι να κάνουν', send: 'Αποστολή',
    ask: 'Ζητήστε επιβεβαίωση', message: 'Μήνυμα', post: 'Δημοσίευση' },
}

/** The date field named `name`: its button is named by the label, then the day it holds. (No \b: Greek isn't \w.) */
const field = (scope: Page | Locator, name: string) => scope.getByRole('button', { name: new RegExp(`^${name}(\\s|$)`) })
/** The open reel, named by its field. */
const reelOf = (page: Page, name: string) => page.getByRole('group', { name, exact: true })
/** The reel's day reel (first in English and Greek). */
const dayShown = (page: Page, name: string) => reelOf(page, name).getByRole('spinbutton').first()

for (const [width, height, language] of [[390, 844, 'en'], [390, 844, 'el'], [1440, 900, 'en'], [1440, 900, 'el'], [2560, 1440, 'en'], [2560, 1440, 'el']] as const) {
  test(`TRAK-880: Due opens the Date reel at ${width} px (${language}): keyboard, a day before today springs back, Tomorrow, Done`, async ({ page, context }, testInfo) => {
    const w = WORDS[language]
    const { posted, unexpected, errors } = await open(page, context, '/coach/tasks', width, height, language)
    const form = page.getByRole('region', { name: w.newTask })
    await form.getByRole('textbox', { name: w.what }).fill('Bring your shin pads')
    await field(form, w.due).click()
    const reel = reelOf(page, w.due)
    // Day, month and year, in that order, opening on tomorrow; the day reel has the keyboard.
    await expect(reel.getByRole('spinbutton')).toHaveCount(3)
    expect(await reel.getByRole('spinbutton').evaluateAll(els => els.map(el => el.getAttribute('aria-label')))).toEqual(w.reels)
    const day = dayShown(page, w.due)
    await expect(day).toHaveAttribute('aria-valuetext', '19')
    await expect(reel.getByRole('spinbutton').nth(2)).toHaveAttribute('aria-valuetext', '2026')
    await expect(day).toBeFocused()
    // All of it on screen.
    const box = (await reel.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y + box.height).toBeLessThanOrEqual(height)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(day).toHaveAttribute('aria-valuetext', '21')
    await page.waitForTimeout(500)
    await page.screenshot({ path: testInfo.outputPath(`880-due-${width}-${language}.png`) })
    await reel.getByRole('button', { name: w.done, exact: true }).click()
    await expect(reel).toHaveCount(0)
    await expect(field(form, w.due)).toContainText('21')

    // Five days back is the 16th, before today: it springs back to today, the 18th. Tomorrow is the 19th.
    await field(form, w.due).click()
    await expect(day).toHaveAttribute('aria-valuetext', '21')
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowUp')
    await expect(day).toHaveAttribute('aria-valuetext', '18')
    await reel.getByRole('button', { name: w.tomorrow, exact: true }).click()
    await expect(day).toHaveAttribute('aria-valuetext', '19')
    await expect(reel.getByRole('button', { name: w.tomorrow, exact: true })).toHaveAttribute('aria-pressed', 'true')
    // Escape keeps what the field had.
    await page.keyboard.press('Escape')
    await expect(reel).toHaveCount(0)
    await expect(field(form, w.due)).toContainText('21')
    await form.getByRole('button', { name: w.send, exact: true }).click()
    await expect.poll(() => posted.find(p => p.path.endsWith('create_task'))?.body.p_due_on).toBe('2026-12-21')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const language of ['en', 'el'] as const) {
  test(`TRAK-880: Announcements say "Ask for confirmation", and Answer by is the Date reel (${language})`, async ({ page, context }, testInfo) => {
    const w = WORDS[language]
    const { posted, unexpected, errors } = await open(page, context, '/coach/announcements', 1440, 900, language)
    const form = page.getByRole('region', { name: w.newAnnouncement })
    await form.getByRole('textbox', { name: w.message }).fill('No training on Friday: the pitch is closed.')
    await form.getByRole('checkbox', { name: w.ask, exact: true }).click()
    await field(form, w.answerBy).click()
    const reel = reelOf(page, w.answerBy)
    await expect(dayShown(page, w.answerBy)).toHaveAttribute('aria-valuetext', '19')
    await page.waitForTimeout(400)
    await page.screenshot({ path: testInfo.outputPath(`880-answer-by-1440-${language}.png`) })
    await reel.getByRole('button', { name: w.done, exact: true }).click()
    await expect(reel).toHaveCount(0)
    await form.getByRole('button', { name: w.post, exact: true }).click()
    await expect.poll(() => posted.find(p => p.path.endsWith('publish_announcement'))?.body.p_got_it_by).toBe('2026-12-19')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('TRAK-880: the Date reel by mouse: drag the day up two rows', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, '/coach/tasks', 1440, 900, 'en')
  const form = page.getByRole('region', { name: 'New task' })
  await field(form, 'Due').click()
  const day = dayShown(page, 'Due')
  await expect(day).toHaveAttribute('aria-valuetext', '19')
  const row = (await day.locator('[data-row]').boundingBox())!.height, box = (await day.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(x, y - (2 * row * i) / 10)
  await page.waitForTimeout(200) // still before letting go: no fling
  await page.mouse.up()
  await expect(day).toHaveAttribute('aria-valuetext', '21')
  await reelOf(page, 'Due').getByRole('button', { name: 'Done', exact: true }).click()
  await expect(field(form, 'Due')).toContainText('21')
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })
  test('TRAK-880: the Date reel by touch: a tap on the row under the lens', async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, '/coach/tasks', 390, 844, 'el')
    const form = page.getByRole('region', { name: 'Νέα εργασία' })
    await field(form, 'Έως').tap()
    const day = dayShown(page, 'Έως')
    await expect(day).toHaveAttribute('aria-valuetext', '19')
    const row = (await day.locator('[data-row]').boundingBox())!.height, box = (await day.boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2 + row)
    await expect(day).toHaveAttribute('aria-valuetext', '20')
    await reelOf(page, 'Έως').getByRole('button', { name: 'Τέλος', exact: true }).tap()
    await expect(field(form, 'Έως')).toContainText('20')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
})

// Live check, 18 Dec: from a field in the middle of a phone screen the reel opened down behind the floating tab bar,
// Done and all. Now it opens where it fits, clear of the bar, and Done can be pressed.
for (const [path, region, name, tick] of [['/coach/tasks', 'New task', 'Due', null], ['/coach/announcements', 'New announcement', 'Answer by', 'Ask for confirmation']] as const) {
  test(`TRAK-880: on a phone, ${name} opened mid-screen keeps Done clear of the tab bar`, async ({ page, context }, testInfo) => {
    const { unexpected, errors } = await open(page, context, path, 390, 844, 'en')
    const form = page.getByRole('region', { name: region })
    if (tick) await form.getByRole('checkbox', { name: tick, exact: true }).click()
    const trigger = field(form, name)
    // As on live, where the page goes on below the form: the field's foot 440 px down the screen.
    await trigger.evaluate(el => { document.body.style.paddingBottom = '1000px'; window.scrollBy(0, el.getBoundingClientRect().bottom - 440) })
    expect(Math.round((await trigger.boundingBox())!.y + (await trigger.boundingBox())!.height)).toBe(440)
    await trigger.click()
    const reel = reelOf(page, name), done = reel.getByRole('button', { name: 'Done', exact: true })
    await expect(done).toBeVisible()
    await page.waitForTimeout(800) // opened, fitted and scrolled into view
    await page.screenshot({ path: testInfo.outputPath(`880-mid-${name.replace(' ', '-')}-390.png`) })
    const barTop = (await page.locator('[data-floating-bar]').boundingBox())!.y
    expect((await reel.boundingBox())!.y + (await reel.boundingBox())!.height).toBeLessThanOrEqual(barTop)
    const box = (await done.boundingBox())!
    expect(await done.evaluate((el, [x, y]) => document.elementFromPoint(x, y)?.closest('button') === el, [box.x + box.width / 2, box.y + box.height / 2])).toBe(true)
    await done.click()
    await expect(reel).toHaveCount(0)
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-1095: on 29 December, January is next January. It was January 2026, over long ago, so the reel sprang back to today.
const NEW_YEAR = new Date('2026-12-29T10:00:00')
const shows = (page: Page, name: string, ...parts: string[]) => expect.poll(() => reelOf(page, name).getByRole('spinbutton').evaluateAll(els => els.map(el => el.getAttribute('aria-valuetext')))).toEqual(parts)

test('TRAK-1095: in December, Due turned to January is next January, and back in December it is this one', async ({ page, context }, testInfo) => {
  const { posted, unexpected, errors } = await open(page, context, '/coach/tasks', 390, 844, 'en', NEW_YEAR)
  const form = page.getByRole('region', { name: 'New task' })
  await form.getByRole('textbox', { name: 'What to do' }).fill('Bring your shin pads')
  await field(form, 'Due').click()
  await shows(page, 'Due', '30', 'December', '2026')
  await reelOf(page, 'Due').getByRole('spinbutton', { name: 'Month' }).focus()
  await page.keyboard.press('ArrowDown')
  await shows(page, 'Due', '30', 'January', '2027')
  await page.keyboard.press('ArrowUp')
  await shows(page, 'Due', '30', 'December', '2026')
  await page.keyboard.press('ArrowDown')
  await shows(page, 'Due', '30', 'January', '2027')
  await page.waitForTimeout(500)
  await page.screenshot({ path: testInfo.outputPath('1095-january-390.png') })
  await reelOf(page, 'Due').getByRole('button', { name: 'Done', exact: true }).click()
  await form.getByRole('button', { name: 'Send', exact: true }).click()
  await expect.poll(() => posted.find(p => p.path.endsWith('create_task'))?.body.p_due_on).toBe('2027-01-30')
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

test('TRAK-1095: by mouse on a laptop, Answer by dragged one month on is next January', async ({ page, context }) => {
  const { unexpected, errors } = await open(page, context, '/coach/announcements', 1440, 900, 'en', NEW_YEAR)
  const form = page.getByRole('region', { name: 'New announcement' })
  await form.getByRole('checkbox', { name: 'Ask for confirmation', exact: true }).click()
  await field(form, 'Answer by').click()
  await shows(page, 'Answer by', '30', 'December', '2026')
  const month = reelOf(page, 'Answer by').getByRole('spinbutton', { name: 'Month' })
  await page.waitForTimeout(500) // the pop-up has opened
  const row = (await month.locator('[data-row]').boundingBox())!.height, box = (await month.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) await page.mouse.move(x, y - (row * i) / 10)
  await page.waitForTimeout(200) // still before letting go: no fling
  await page.mouse.up()
  await shows(page, 'Answer by', '30', 'January', '2027')
  expect(unexpected).toEqual([])
  expect(errors).toEqual([])
})

test.describe('on a touch screen, at the new year', () => {
  test.use({ hasTouch: true })
  test('TRAK-1095: a tap on the month under the lens is next January, in Greek', async ({ page, context }) => {
    const { unexpected, errors } = await open(page, context, '/coach/tasks', 390, 844, 'el', NEW_YEAR)
    await field(page.getByRole('region', { name: 'Νέα εργασία' }), 'Έως').tap()
    await expect(dayShown(page, 'Έως')).toHaveAttribute('aria-valuetext', '30')
    await page.waitForTimeout(500) // the pop-up has opened
    const month = reelOf(page, 'Έως').getByRole('spinbutton', { name: 'Μήνας' })
    const row = (await month.locator('[data-row]').boundingBox())!.height, box = (await month.boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2 + row)
    await expect(month).toHaveAttribute('aria-valuenow', '0')
    await expect(reelOf(page, 'Έως').getByRole('spinbutton', { name: 'Έτος' })).toHaveAttribute('aria-valuetext', '2027')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
})
