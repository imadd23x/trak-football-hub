import { test, expect, type BrowserContext, type Page } from '@playwright/test'
import moments from '../src/locales/en/moments.json' with { type: 'json' }
import objectives from '../src/locales/en/objectives.json' with { type: 'json' }

// TRAK-819 (IDP 9/27, index TRAK-810): in a real browser on a phone (390 × 844) and a laptop (1280 × 800), with the
// player look and the idp switch on: Home asks for the self-reflection five days before a report day; Start opens it,
// one question a screen, and Send keeps it; Home then says it's sent. Nothing scrolls sideways on any screen. Production
// build, synthetic intercepted backend that remembers what's sent. Test people are footballers.
// TRAK-832 (IDP 22/27): a player who hasn't answered their coach's three questions on joining: the first Home opens the
// welcome; Later leaves the questions on Home and in From Coach; Start asks them and Send keeps them with no report day.
// TRAK-1045: those questions take the whole screen, open as their own outline, and ask where the player plays when the
// coach hasn't set it.
const PLAYER = '97819000-0000-4000-8000-000000000001'
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
const REPORT_DAY = iso(5)
const objective = (id: string, title: string) => ({ id, slot: 1, title, status: 'open', current: null, supports: null, history: [] })
const PLAN = {
  squad: 'U16', squad_player_id: 'sq-819', coach_name: 'Xabi Alonso', position: 'Midfielder', roles: [], also_plays: [], is_new: false,
  starts_on: iso(-60), ends_on: REPORT_DAY, shared_at: `${iso(-50)}T09:00:00Z`, eval_every: '4w', eval_day: null,
  last_evaluation_on: iso(-23), time_zone: 'UTC', season_objectives: [],
  objectives: [objective('o1', 'Scans before receiving'), objective('o2', 'Holds the line together')],
}

async function backend(context: BrowserContext, unexpected: string[], { joined = true, plan = PLAN, position = 'Midfielder' }: { joined?: boolean; plan?: typeof PLAN; position?: string | null } = {}) {
  const user = { id: PLAYER, email: 'player@reflect819.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-reflect819-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const sent: { report_day: string | null; sent_at: string }[] = []
  const calls: unknown[] = []
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Pedri González' }],
    '/rest/v1/player_details': { shirt_number: null },
    '/rest/v1/rpc/season_plan_for_player': [plan],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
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
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'idp'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/player_reflections') return json(sent)
    if (path === '/rest/v1/squad_players') return json([{ id: 'sq-819', coach_user_id: 'coach-819', age_group: 'U16', status: 'active', shirt_number: 8,
      position, created_at: '2026-12-14T08:00:00Z', player_reflections: joined ? [{ report_day: null }] : sent.filter(r => r.report_day === null) }])
    if (path === '/rest/v1/rpc/send_reflection') {
      const body = req.postDataJSON()
      calls.push(body)
      sent.push({ report_day: body.p_report_day, sent_at: new Date().toISOString() })
      return json('r-819')
    }
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return calls
}

/** The tile or the choice with these words, as a finger taps it. */
const tap = (page: Page, words: string) => page.locator('label').getByText(words, { exact: true }).click()
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [width, height, name] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${name}: Home asks for the self-reflection, every question one a screen, Send keeps it`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const calls = await backend(context, unexpected)
    await page.goto('/player/home')
    const ask = page.getByRole('region', { name: 'Your self-reflection' })
    await expect(ask).toBeVisible({ timeout: 15_000 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak819-home-${name}.png` })
    await ask.getByRole('button', { name: 'Start' }).click()

    const question = (title: string) => expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
    const next = () => page.getByRole('button', { name: 'Next' }).click()
    await question('Scans before receiving')
    await page.getByRole('radio', { name: /On track/ }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak819-word-${name}.png` })
    await next()
    await question('Holds the line together')
    await page.getByRole('radio', { name: /Not yet/ }).click()
    await next()
    await question('What went best?')
    await page.getByRole('button', { name: 'Long passing' }).click()
    await page.getByRole('button', { name: 'Reading the game' }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(600) // the chips' check settles
    await page.screenshot({ path: `test-results/trak819-best-${name}.png` })
    await next()
    await question('What did you find hard, or stay away from?')
    await page.getByRole('button', { name: 'Going up for headers' }).click()
    // TRAK-1056: any other football skill is searched for, and why is one of seven reasons.
    await page.getByLabel('Add a skill').fill('wijthne')
    await expect(page.getByText('No skill found. Try another word.')).toBeVisible()
    // With the field at the bottom of the screen, what's found still comes clear of the phone's floating bar.
    await page.getByLabel('Add a skill').evaluate(field => field.scrollIntoView({ block: 'end' }))
    await page.getByLabel('Add a skill').fill('throw')
    const last = page.getByRole('status').getByRole('button').last()
    await expect(last).toHaveText(/Throwing the ball out/)
    expect(await last.evaluate(chip => { const at = chip.getBoundingClientRect(); return chip.contains(document.elementFromPoint(at.x + at.width / 2, at.bottom - 2)) })).toBe(true)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `test-results/trak1056-report-search-${name}.png` })
    await page.getByRole('button', { name: 'Throw-ins' }).click()
    await expect(page.getByRole('button', { name: 'Throw-ins' })).toBeFocused()
    await page.getByRole('group', { name: 'Why?' }).getByRole('button', { name: 'My timing' }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `test-results/trak1056-report-why-${name}.png`, fullPage: true })
    await next()
    await question('What do you want to work on next?')
    await page.getByRole('radio', { name: /Wins their headers/ }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await next()
    await question('Send it to Coach Xabi Alonso')
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `test-results/trak819-send-${name}.png` })
    await page.getByRole('button', { name: 'Send to Coach Xabi Alonso' }).click()

    await expect(page).toHaveURL(/\/player\/home$/)
    await expect(page.getByText('Self-reflection sent')).toBeVisible()
    expect(calls).toEqual([{ p_squad_player_id: 'sq-819', p_report_day: REPORT_DAY, p_answers: {
      objectives: [{ objective_id: 'o1', word: 'on_track' }, { objective_id: 'o2', word: 'not_yet' }],
      best: ['Long passing', 'Reading the game'], hard: ['Going up for headers', 'Throw-ins'], next: { title: 'Wins their headers', band: 'physical' }, why: 'My timing',
    } }])
    await page.screenshot({ path: `test-results/trak819-sent-${name}.png` })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-832: before the season starts, so Home asks nothing else.
const JOINING_PLAN = { ...PLAN, starts_on: iso(20), ends_on: iso(200), last_evaluation_on: null, objectives: [] }

for (const [width, height, name] of [[390, 844, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${name}: joining a squad, the welcome once, then the three questions from Home`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const calls = await backend(context, unexpected, { joined: false, plan: JOINING_PLAN })
    await page.goto('/player/home')
    await expect(page.getByRole('heading', { name: 'Welcome to the squad, Pedri.' })).toBeFocused({ timeout: 15_000 })
    // TRAK-1050: what Trak is for, playing on its own, until it's paused.
    const plan = page.locator('[data-sheet="plan"]')
    await expect(plan).toHaveAttribute('data-open', '', { timeout: 10_000 })
    await page.getByRole('button', { name: 'Pause the preview' }).click()
    await page.waitForTimeout(6_000)
    await expect(plan).toHaveAttribute('data-open', '')
    await expect(page.getByRole('button', { name: 'Find my focus' })).toBeInViewport({ ratio: 1 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak832-welcome-${name}.png` })
    await page.getByRole('button', { name: 'Maybe later' }).click()

    await expect(page).toHaveURL(/\/player\/home$/)
    // TRAK-1049: one card asks, with no row of it under From Coach.
    const ask = page.getByRole('region', { name: 'Finish setting up' })
    await expect(ask).toBeVisible()
    await expect(page.getByText('Nothing sent to Coach Xabi Alonso yet.')).toBeVisible()
    await expect(page.getByText('About your game')).toHaveCount(0)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak832-home-${name}.png` })
    // Seen once: Home again stays Home.
    await page.reload()
    await expect(ask).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(/\/player\/home$/)

    await ask.getByRole('button', { name: 'Find my focus' }).click()
    // TRAK-1045: over the whole screen; the way on is in view without scrolling, and the question has the focus.
    const question = (title: string) => expect(page.getByRole('heading', { name: title })).toBeFocused()
    const next = async (shot: string) => {
      await expect(page.getByRole('button', { name: 'Continue' })).toBeInViewport({ ratio: 1 })
      expect(await sideways(page)).toBeLessThanOrEqual(0)
      await page.waitForTimeout(400)
      await page.screenshot({ path: `test-results/trak1045-${shot}-${name}.png` })
      await page.getByRole('button', { name: 'Continue' }).click()
    }
    await question('What are you best at?')
    await tap(page, 'Long passing')
    await next('best')
    await question('What feels tricky?')
    await expect(page.getByRole('radio', { name: 'Long passing' })).toHaveCount(0)
    await page.getByRole('button', { name: 'More skills' }).click()
    await tap(page, 'Going up for headers')
    await next('tricky')
    // TRAK-1049: Later, then a refresh: Continue opens the question they left, with its answers.
    await question('What do you want to work on?')
    await page.getByRole('radio', { name: 'Read the flight of a cross' }).click()
    await page.getByRole('button', { name: 'Later' }).click()
    await expect(ask.getByText('3 of 3 answered')).toBeVisible()
    await page.reload()
    await expect(ask.getByText('3 of 3 answered')).toBeVisible({ timeout: 15_000 })
    await page.screenshot({ path: `test-results/trak1049-home-${name}.png` })
    await ask.getByRole('button', { name: 'Continue' }).click()
    await question('What do you want to work on?')
    await expect(page.getByRole('radio', { name: 'Read the flight of a cross' })).toBeChecked()
    await page.getByRole('radio', { name: 'Read the flight of a cross' }).click()
    await next('idea')
    // TRAK-1048: the idea as a match moment, only for the player.
    await question('Read the flight of a cross')
    await expect(page.getByRole('img', { name: /^Football pitch\. You wear orange/ })).toBeVisible()
    await page.getByRole('button', { name: 'The runner behind me' }).click()
    await expect(page.getByRole('group', { name: 'Nice read.' })).toBeFocused()
    await next('moment')
    await expect(page.getByText('Your match decision stays private.')).toBeVisible()
    // TRAK-1046: the last look; a pencil opens its question and Done comes back.
    await question('Ready to share?')
    await page.getByRole('button', { name: 'Edit: My strengths' }).click()
    await question('What are you best at?')
    await tap(page, 'Tackling')
    await page.getByRole('button', { name: 'Done' }).click()
    await question('Ready to share?')
    await expect(page.getByText('Long passing, Tackling')).toBeVisible()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.waitForTimeout(600)
    await page.screenshot({ path: `test-results/trak832-send-${name}.png` })
    await page.getByRole('button', { name: 'Send to Coach Xabi Alonso' }).click()

    await expect(page).toHaveURL(/\/player\/home$/)
    await expect(page.getByText('Answers sent to Coach Xabi Alonso')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Your season' })).toBeVisible()
    await expect(ask).toHaveCount(0)
    expect(await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('trak:joining:')))).toEqual([])
    expect(calls).toEqual([{ p_squad_player_id: 'sq-819', p_report_day: null, p_answers: {
      objectives: [], best: ['Long passing', 'Tackling'], hard: ['Going up for headers'], next: { title: 'Wins their headers', band: 'physical' },
    } }])
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

for (const [width, height, name] of [[390, 664, 'phone'], [1280, 800, 'laptop']] as const) {
  test(`${name}: the questions on joining open as their outline, and a goalkeeper with no position set gets a goalkeeper's ideas`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    const calls = await backend(context, unexpected, { joined: false, plan: JOINING_PLAN, position: null })
    let release = () => {}
    const held = new Promise<void>(resolve => { release = resolve })
    await context.route('**/rest/v1/squad_players**', async route => { await held; return route.fallback() })
    await page.goto('/player/home/self-reflection?joining')
    const top = async (selector: string) => Math.round((await page.locator(selector).first().boundingBox())!.y)
    const outline = page.locator('[data-lesson-body] .bone.rounded-2xl')
    await expect(outline).toHaveCount(6, { timeout: 15_000 })
    const before = [await top('[data-lesson-body] .bone.rounded-2xl'), await top('[data-lesson-foot] .bone')]
    await page.screenshot({ path: `test-results/trak1045-outline-${name}.png` })
    release()
    const title = (words: string) => expect(page.getByRole('heading', { name: words })).toBeFocused()
    await title('What are you best at?')
    await expect(outline).toHaveCount(0)
    await page.waitForTimeout(400) // it rises in
    const after = [await top('[data-lesson-body] label'), await top('[data-lesson-foot] button')]
    expect(after.map((y, i) => Math.abs(y - before[i])).filter(by => by > 4), `${before} to ${after}`).toEqual([])

    const go = page.getByRole('button', { name: 'Continue' })
    await tap(page, 'Long passing')
    await go.click()
    await title('What feels tricky?')
    await tap(page, 'Using my weaker foot')
    // The reasons it brings are in view, all seven, also on a small phone.
    const reasons = page.getByRole('group', { name: 'What makes it tricky? (optional)' }).locator('label')
    await expect(reasons).toHaveCount(7)
    for (const reason of await reasons.all()) await expect(reason).toBeInViewport({ ratio: 1 })
    await tap(page, 'My timing')
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak1056-reasons-${name}.png` })
    await tap(page, 'My timing') // a second tap takes it off
    await expect(page.getByRole('checkbox', { name: 'My timing' })).not.toBeChecked()
    // TRAK-1056: what's typed only finds football skills, and what's found is in view.
    await page.getByRole('button', { name: 'Add my own' }).click()
    await page.getByLabel('Add a skill').fill('wijthne')
    await expect(page.getByText('No skill found. Try another word.')).toBeInViewport({ ratio: 1 })
    await page.getByLabel('Add a skill').fill('goalie')
    const found = page.getByRole('status').getByRole('button')
    await expect(found).toHaveCount(4)
    for (const skill of await found.all()) await expect(skill).toBeInViewport({ ratio: 1 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak1056-search-${name}.png` })
    await page.getByLabel('Add a skill').fill('nutmeg')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('radio', { name: 'Skill moves' })).toBeChecked()
    await go.click()
    await title('Where do you play?')
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak1045-position-${name}.png` })
    await page.getByRole('radio', { name: 'Goalkeeper' }).click()
    await go.click()
    await title('What do you want to work on?')
    await expect(page.getByText('For goalkeepers')).toHaveCount(4)
    await page.getByRole('radio', { name: 'Take charge on crosses' }).click()
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await go.click()
    await title('Take charge on crosses') // its match moment (TRAK-1048), left unanswered
    await go.click()
    // TRAK-1046: a send that fails says so in view, above the button, and the answers stay.
    await title('Ready to share?')
    await context.route('**/rest/v1/rpc/send_reflection', route => route.fulfill({ status: 500, json: { message: 'down' } }), { times: 1 })
    const send = page.getByRole('button', { name: 'Send to Coach Xabi Alonso' })
    await send.click()
    await expect(page.getByRole('alert')).toHaveText('Your answers didn’t send. Try again.')
    await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 })
    await expect(send).toBeInViewport({ ratio: 1 })
    await expect(page.getByText('Take charge on crosses')).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak1046-failed-${name}.png` })
    await send.click()
    await expect(page.getByText('Your season')).toBeVisible()
    expect(calls).toEqual([{ p_squad_player_id: 'sq-819', p_report_day: null, p_answers: {
      objectives: [], best: ['Long passing'], hard: ['Skill moves'], next: { title: expect.any(String), band: 'technical' },
    } }])
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// TRAK-1048: on the smallest phone both choices of every match moment are on the screen without scrolling, in both languages.
for (const language of ['en', 'el'] as const) {
  test(`small phone, ${language}: both choices of every match moment are in view`, async ({ page, context }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: 375, height: 553 })
    await backend(context, [])
    await context.addInitScript(lang => localStorage.setItem('trak.language', lang), language)
    const short: string[] = []
    for (const key of Object.keys(moments) as (keyof typeof moments)[]) {
      await context.route('**/rest/v1/squad_players**', route => route.fulfill({ contentType: 'application/json', body: JSON.stringify([{
        id: 'sq-819', coach_user_id: 'coach-819', age_group: 'U16', status: 'active', shirt_number: 8, position: 'Midfielder', created_at: '2026-12-14T08:00:00Z',
        player_reflections: [{ report_day: null, next_title: objectives[key], sent_at: '2026-12-29T10:00:00Z' }] }]) }))
      await page.goto('/player/home/self-reflection?moment')
      const choices = page.locator('[data-lesson-body] li button')
      await expect(choices).toHaveCount(2, { timeout: 15_000 })
      const over = await page.evaluate(() => Math.round(document.querySelector('[data-lesson-body] li:last-child button')!.getBoundingClientRect().bottom
        - document.querySelector('[data-lesson-body]')!.getBoundingClientRect().bottom))
      if (over > 0) short.push(`${key} ${over}`)
    }
    expect(short).toEqual([])
  })
}
