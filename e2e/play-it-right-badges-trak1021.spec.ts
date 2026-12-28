import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1021 (Play It Right, new look 12/15, index TRAK-1011): in a real browser on a phone (390 × 844) and a laptop
// (1440 × 900), in English and Greek: the Play It Right badges on Home and My card, counted from the rounds played and
// the bests beaten. Each earned one waits on Home as "New badge"; one opened before it's earned is still new once it is.
// While Play It Right can't be read its badges aren't there and every other badge is. The end of a lesson shows each one
// the lesson earned. Production build, synthetic intercepted backend. Test people are footballers.
const PLAYER = '10210000-0000-4000-8000-000000000001'
const SEEN = `trak:badges-seen:${PLAYER}`
const ZERO = Object.fromEntries(['about', 'task1', 'apps', 'starts', 'goals', 'assists', 'hat', 'above', 'homeaway', 'tr', 'fullmonth', 'ever',
  'met', 'hw', 'hwweek', 'hwall', 'looks', 'early', 'picks', 'always', 'bday', 'opener', 'moved', 'pos', 'moct', 'mnov', 'mdec'].map(k => [k, 0]))
interface Topic { id: string; area: string; alwaysOpen?: boolean; rounds: { id: string; type: string }[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics
const played = (topics: Topic[]) => topics.flatMap(t => t.rounds.filter(r => r.type !== 'do'))
  .map(r => ({ moment_id: r.id, played_at: '2026-12-20T16:00:00Z' }))
const TACTICAL = played(TOPICS.filter(t => t.area === 'tac'))

interface Setup { rounds?: { moment_id: string; played_at: string }[]; beaten?: string[]; best?: number; off?: boolean; position?: string; language?: string; broken?: boolean; seen?: Record<string, number>; since?: string }
async function backend(context: BrowserContext, unexpected: string[], setup: Setup) {
  const now = { rounds: [] as { moment_id: string; played_at: string }[], beaten: [] as string[], position: 'Attacker', seen: { kickoff: 1 }, asked: [] as string[], since: '2026-10-01T00:00:00Z', ...setup }
  const user = { id: PLAYER, email: 'player@badges1021.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: now.since, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(([session, key, marks]) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    if (!sessionStorage.getItem('seeded')) { localStorage.setItem(key as string, JSON.stringify(marks)); sessionStorage.setItem('seeded', '1') }
  }, [{ access_token: token, refresh_token: 'synthetic-badges1021-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user }, SEEN, now.seen] as const)
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    now.asked.push(path)
    const rows: Record<string, unknown> = {
      '/auth/v1/user': user,
      '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Bukayo Saka', language: now.language ?? null }],
      '/rest/v1/squad_players': [{ id: 'sq-1021', coach_user_id: 'coach-1021', age_group: 'U16', status: 'active', shirt_number: 7, position: now.position,
        player_reflections: [{ report_day: null }] }],
      '/rest/v1/player_details': { shirt_number: null, date_of_birth: '2010-05-15' },
      '/rest/v1/play_it_right_best': now.beaten.length || now.best ? [{ round_id: 'tec019', best: now.best ?? 14, beaten_on: now.beaten }] : [],
      '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
      '/rest/v1/rpc/my_session_is_live': true,
      '/rest/v1/rpc/feature_on': false,
      '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
      '/rest/v1/rpc/my_badge_counts': { ...ZERO, met_objectives: [] },
      '/rest/v1/rpc/my_month_challenges': {},
    }
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame', 'idp', ...(now.off ? [] : ['badges'])].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/play_it_right_played' && req.method() === 'POST') {
      now.rounds = [...now.rounds, { moment_id: req.postDataJSON().moment_id, played_at: new Date().toISOString() }]
      return route.fulfill({ status: 201, body: '' })
    }
    if (path === '/rest/v1/play_it_right_played') return now.broken
      ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Broken on purpose"}' }) : json(now.rounds)
    if (path === '/rest/v1/rpc/save_play_it_right_best') {
      const number = req.postDataJSON().p_best as number
      if (now.best && number > now.best) now.beaten = [...now.beaten, new Date().toISOString().slice(0, 10)]
      return json(now.best = Math.max(now.best ?? 0, number))
    }
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return req.method() === 'GET' ? json([]) : route.fulfill({ status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
  return now
}

const seenHere = (page: Page) => page.evaluate(key => Object.keys(JSON.parse(localStorage.getItem(key) ?? '{}')).sort(), SEEN)
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

const WORDS = {
  en: { badges: 'Badges', fresh: ['First topic', '10 topics', 'New best', 'All Tactical'], isNew: 'New badge', earned: 'Earned', total: '5 of 52',
    tech: /^All Technical\s*0 of 12$/, week5: /^5 full weeks\s*0 of 5$/, tactical: 'All Tactical', how: 'Finish every Tactical topic.' },
  el: { badges: 'Διακριτικά', fresh: ['Πρώτο θέμα', '10 θέματα', 'Νέο καλύτερο', 'Όλη η τακτική'], isNew: 'Νέο διακριτικό', earned: 'Το κέρδισες', total: '5 από 52',
    tech: /^Όλη η τεχνική\s*0 από 12$/, week5: /^5 γεμάτες εβδομάδες\s*0 από 5$/, tactical: 'Όλη η τακτική', how: 'Ολοκλήρωσε όλα τα θέματα τακτικής.' },
} as const

for (const [width, height, device] of [[390, 844, 'phone'], [1440, 900, 'laptop']] as const) for (const language of ['en', 'el'] as const) {
  test(`${device}, ${language}: earned ones wait on Home as new; My card has the set, each opening its sheet`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = [], w = WORDS[language]
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, { rounds: TACTICAL, beaten: ['2026-12-21'], language })
    await page.goto('/player/home')
    const home = page.getByRole('region', { name: w.badges })
    await expect(home.getByRole('button')).toHaveText(w.fresh.map(name => new RegExp(`^${w.isNew}\\s*${name}$`)), { timeout: 15_000 })
    await home.scrollIntoViewIfNeeded()
    await expect(home.locator('[data-pin="drawing"]')).toHaveCount(0)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await page.screenshot({ path: `test-results/trak1021-home-${device}-${language}.png` })

    await page.goto('/player/card')
    const card = page.getByRole('region', { name: w.badges })
    await expect(card).toContainText(w.total, { timeout: 15_000 })
    const set = card.getByRole('heading', { name: 'Play It Right', level: 3 }).locator('..')
    await expect(set.getByRole('button')).toHaveCount(9)
    await expect(set.getByRole('button', { name: `, ${w.earned}` })).toHaveCount(4)
    await expect(set.getByRole('button').filter({ hasText: w.tech })).toBeVisible()
    await expect(set.getByRole('button').filter({ hasText: w.week5 })).toBeVisible()
    await set.scrollIntoViewIfNeeded()
    await expect(set.locator('[data-pin="still"]')).toHaveCount(9, { timeout: 10_000 })
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    await set.screenshot({ path: `test-results/trak1021-set-${device}-${language}.png` })
    await set.getByRole('button', { name: `${w.tactical}, ${w.earned}` }).click()
    const sheet = page.getByRole('dialog', { name: 'Play It Right' })
    await expect(sheet).toContainText(w.how)
    await expect(sheet.locator('[data-pin]')).toHaveAttribute('data-pin', 'turning')
    await page.waitForTimeout(800)
    await page.screenshot({ path: `test-results/trak1021-sheet-${device}-${language}.png` })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('a badge opened before it is earned is still new once it is', async ({ page, context }) => {
  const now = await backend(context, [], {})
  await page.goto('/player/card')
  const card = page.getByRole('region', { name: 'Badges' })
  await card.getByRole('button', { name: /^First topic$/ }).click({ timeout: 15_000 })
  await expect(page.getByRole('dialog', { name: 'Play It Right' })).toContainText('Finish your first topic.')
  expect(await seenHere(page)).toEqual(['kickoff'])
  now.rounds = played(TOPICS.filter(t => t.id === 'tec01'))
  await page.goto('/player/home')
  const fresh = page.getByRole('region', { name: 'Badges' }).getByRole('button', { name: /New badge\s*First topic/ })
  await fresh.click({ timeout: 15_000 })
  expect(await seenHere(page)).toEqual(['kickoff', 'pirfirst'])
})

test('a goalkeeper has Goalkeeping in All Technical', async ({ page, context }) => {
  await backend(context, [], { position: 'Goalkeeper' })
  await page.goto('/player/card')
  await expect(page.getByRole('region', { name: 'Badges' }).getByRole('button').filter({ hasText: /^All Technical\s*0 of 13$/ })).toBeVisible({ timeout: 15_000 })
})

test("while Play It Right can't be read its badges aren't there; the others are", async ({ page, context }) => {
  await backend(context, [], { broken: true })
  await page.goto('/player/card')
  const card = page.getByRole('region', { name: 'Badges' })
  await expect(card).toContainText('1 of 43', { timeout: 30_000 })
  await expect(card.getByRole('button', { name: 'Kick-off, Earned' })).toBeVisible()
  await expect(card.getByRole('button', { name: 'First topic' })).toHaveCount(0)
})

/** Ball control with its last question to go, then its practice, to the end of the lesson. */
const topic = (id: string) => TOPICS.find(t => t.id === id)!
const allButLast = (id: string) => played([topic(id)]).slice(0, -1)
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click()
async function finishBallControl(page: Page, count: number, end = 'Done') {
  await page.goto('/player/development/play-it-right/topic/tec01/play')
  await press(page, 'Ready')
  await press(page, 'Out on your weak side')
  await press(page, 'Next')
  await press(page, 'I counted already')
  await page.getByRole('spinbutton').fill(String(count))
  await press(page, 'Save')
  await press(page, 'Done')
  await expect(page.getByRole('heading', { name: end })).toBeFocused()
}

for (const [width, height, device] of [[360, 640, 'small phone'], [390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${device}: the end of a lesson shows the badges it earned; one opens over it`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, { rounds: allButLast('tec01'), best: 14 })
    await finishBallControl(page, 15)
    const lesson = page.locator('[data-lesson]'), won = lesson.getByRole('button', { name: /^New badge/ })
    await expect(won).toHaveText([/First topic$/, /New best$/])
    await page.waitForTimeout(1600)
    await page.screenshot({ path: `test-results/trak1021-end-${device.replace(' ', '-')}.png` })
    expect(await lesson.locator('[data-lesson-body]').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await won.first().click()
    const sheet = page.getByRole('dialog', { name: 'Play It Right' })
    await expect(sheet).toContainText('Finish your first topic.')
    await expect(sheet.locator('[data-pin]')).toHaveAttribute('data-pin', 'turning')
    await page.waitForTimeout(800)
    // Over the lesson, not under it.
    expect(await sheet.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + 100)) })).toBe(true)
    await page.screenshot({ path: `test-results/trak1021-end-sheet-${device.replace(' ', '-')}.png` })
    // Escape closes the badge and not the lesson; the badge's row has the focus again and stays.
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(won).toHaveCount(2)
    await expect(won.first()).toBeFocused()
    expect(await seenHere(page)).toEqual(['kickoff', 'pirfirst'])
    await press(page, 'Done')
    await expect(lesson).toHaveCount(0)
    await page.goto('/player/home')
    // The one not opened waits on Home.
    await expect(page.getByRole('region', { name: 'Badges' }).getByRole('button')).toHaveText([/^New badge\s*New best$/], { timeout: 15_000 })
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

// Ball control is in the plan's week 7: this account started six weeks ago, and has played that week's other three.
const WEEK_7 = { since: new Date(Date.now() - 42 * 86_400_000).toISOString(), rounds: [...played(['tac04', 'phy04', 'att01'].map(topic)), ...allButLast('tec01')] }
for (const [width, height, device] of [[360, 640, 'small phone'], [390, 844, 'phone'], [1440, 900, 'laptop']] as const) {
  test(`${device}: the lesson that fills the week ends with the week's bar and the Full week badge`, async ({ page, context }) => {
    const unexpected: string[] = []
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, { ...WEEK_7, best: 14 })
    await finishBallControl(page, 14, 'Full week')
    const lesson = page.locator('[data-lesson]')
    await expect(lesson.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '4')
    await expect(lesson.getByRole('button', { name: /^New badge/ })).toHaveText([/Full week$/])
    await page.waitForTimeout(1600)
    await page.screenshot({ path: `test-results/trak1021-full-week-${device.replace(' ', '-')}.png` })
    expect(await lesson.locator('[data-lesson-body]').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await press(page, 'Done')
    await page.goto('/player/card')
    const card = page.getByRole('region', { name: 'Badges' })
    await expect(card.getByRole('button', { name: 'Full week, Earned' })).toBeVisible({ timeout: 15_000 })
    // In its set, and the closest to being earned, so in Next up too.
    await expect(card.getByRole('button').filter({ hasText: /^5 full weeks\s*1 of 5$/ })).toHaveCount(2)
    expect(unexpected).toEqual([])
  })
}

// TRAK-1019: Beat your best plays the practice on its own. With motion reduced nothing rolls, so the badge has the least time to come.
for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`a practice on its own (motion: ${reducedMotion}): the end shows New best the first time, and the next one goes straight back`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.emulateMedia({ reducedMotion })
    await page.setViewportSize({ width: 390, height: 844 })
    await backend(context, unexpected, { best: 14 })
    await page.goto('/player/development/play-it-right/topic/tec01')
    const lesson = page.locator('[data-lesson]'), won = lesson.getByRole('button', { name: /^New badge/ })
    const beat = async (count: number) => {
      await press(page, 'Beat it')
      await press(page, 'I counted already')
      await page.getByRole('spinbutton').fill(String(count))
      await press(page, 'Save')
      await expect(page.getByRole('heading', { name: 'New best' })).toBeVisible()
      await press(page, 'Done')
    }
    await beat(15)
    await expect(won).toHaveText([/New best$/])
    await expect(page.getByRole('heading', { name: 'Done' })).toBeFocused()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: `test-results/trak1019-practice-badge-${reducedMotion}.png` })
    await press(page, 'Done')
    await expect(lesson).toHaveCount(0)
    await beat(16)
    await expect(lesson).toHaveCount(0)
    await expect(page).toHaveURL(/topic\/tec01$/)
    await expect(page.getByRole('region', { name: 'Beat your best' })).toContainText('16')
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('a badge earned before the lesson is not in it, opened or not', async ({ page, context }) => {
  await backend(context, [], { rounds: [...allButLast('tec01'), ...played([topic('tec02')])], best: 14, beaten: ['2026-12-21'] })
  await finishBallControl(page, 15)
  await page.waitForTimeout(1500)
  await expect(page.getByRole('button', { name: /^New badge/ })).toHaveCount(0)
  await page.goto('/player/home')
  await expect(page.getByRole('region', { name: 'Badges' }).getByRole('button')).toHaveCount(2, { timeout: 15_000 })
})

test('with badges off the end has none, and no count is read', async ({ page, context }) => {
  const now = await backend(context, [], { rounds: allButLast('tec01'), best: 14, off: true })
  await finishBallControl(page, 15)
  await page.waitForTimeout(1500)
  await expect(page.getByRole('button', { name: /^New badge/ })).toHaveCount(0)
  expect(now.asked).not.toContain('/rest/v1/rpc/my_badge_counts')
})

test('Ask for help asks for nothing that was played, and counts nothing', async ({ page, context }) => {
  const now = await backend(context, [], {})
  await page.goto('/player/development/play-it-right/topic/att17/play')
  for (const round of topic('att17').rounds) await press(page, round.type === 'do' ? 'Done' : 'I know this')
  await expect(page.getByRole('heading', { name: 'Done' })).toBeFocused()
  expect(now.asked.filter(path => /play_it_right|badge_counts/.test(path))).toEqual([])
})
