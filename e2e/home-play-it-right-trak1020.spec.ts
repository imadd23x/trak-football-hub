import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1020 (Play It Right, new look 10/15, index TRAK-1011): this week's next topic on Home, in a real browser. At 360,
// 390, 1,024, 1,440 and 2,560 px, in English and Greek: nothing is cut, and when the content arrives, after the rest of
// Home, nothing under it moves. The week finished, homework waiting, and the one main button. Production build, synthetic
// intercepted backend, footballers.
const PLAYER = '97100000-0000-4000-8000-000000001020'
interface Topic { id: string; rounds: { id: string; type: string }[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics
const ALL = TOPICS.flatMap(t => t.rounds.filter(r => r.type !== 'do').map(r => r.id))
const day = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA') }
const HOMEWORK = { task_id: 't-1020', title: 'Technical', source_type: 'play_it_right', source_id: null, answer_kind: 'done', coach_name: 'Xabi Alonso',
  sent_at: new Date(Date.now() - 3600_000).toISOString(), due_at: `${day(4)}T12:00:00Z`, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false }

interface Who { language?: 'en' | 'el'; played?: string[]; tasks?: unknown[]; hold?: Promise<void> }
async function backend(context: BrowserContext, unexpected: string[], { language = 'en', played = [], tasks = [], hold }: Who = {}) {
  const user = { id: PLAYER, email: 'player@pir1020.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: new Date().toISOString(), aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(({ session, lang }) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    localStorage.setItem('trak.language', lang)
  }, { lang: language, session: { access_token: token, refresh_token: 'synthetic-pir1020-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user } })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Alexia Putellas', language }],
    '/rest/v1/squad_players': [{ id: 'sq-1020', coach_user_id: 'coach-1020', age_group: 'U16', status: 'active', position: 'Midfielder', shirt_number: 11, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null, date_of_birth: '2009-06-22' },
    '/rest/v1/rpc/child_events': [{ id: 'ev-match', event_type: 'match', title: null, event_date: day(4), start_time: '16:00:00', status: 'scheduled', sequence: 1, opponent: 'Palm City', home_away: 'away', venue: 'Pitch 1' }],
    '/rest/v1/rpc/my_tasks': tasks,
    '/rest/v1/rpc/child_training_attendance': [{ attended: 24, total: 26 }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
  }
  const site = new URL(test.info().project.use.baseURL!).origin
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname
    if (url.origin === site) return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/play_it_right_played') { await hold; return json(played.map(moment_id => ({ moment_id, played_at: new Date().toISOString() }))) }
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const card = (page: Page) => page.locator('[data-home-play]')
const season = (page: Page) => page.locator('[data-home] > section').last()
/** What is wrong with the card as it is now, in words. */
const wrongs = (page: Page) => card(page).evaluate(el => {
  const wrong: string[] = []
  if (document.documentElement.scrollWidth > innerWidth) wrong.push('scrolls sideways')
  for (const part of el.querySelectorAll('h2, h3, p, a, button, canvas')) {
    const r = part.getBoundingClientRect(), room = el.getBoundingClientRect()
    if (r.left < room.left || r.right > room.right + 0.5 || part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline') wrong.push(`${part.textContent || part.tagName} is cut`)
  }
  if (el.querySelector('button')!.getBoundingClientRect().height < 44) wrong.push('the button is small')
  return wrong
})

for (const language of ['en', 'el'] as const) for (const [width, height] of [[360, 640], [390, 844], [1024, 768], [1440, 900], [2560, 1440]])
  test(`${language}, ${width} px: the next topic comes in after Home, and nothing moves`, async ({ page, context }) => {
    const unexpected: string[] = []
    let answer = () => {}
    await backend(context, unexpected, { language, hold: new Promise(done => { answer = done }) })
    await page.setViewportSize({ width, height })
    await page.goto('/player/home')
    // The rest of Home is there; the card is still its space.
    await expect(season(page)).toBeVisible({ timeout: 15_000 })
    await expect(card(page).getByRole('heading', { level: 3 })).toHaveCount(0)
    await page.waitForTimeout(400)
    const before = [await card(page).boundingBox(), await season(page).boundingBox()]
    answer()
    await expect(card(page).getByRole('heading', { level: 3 })).toBeVisible()
    await page.waitForTimeout(300)
    expect([await card(page).boundingBox(), await season(page).boundingBox()]).toEqual(before)
    expect(await wrongs(page)).toEqual([])
    await card(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath(`home-${language}-${width}.png`) })
    expect(unexpected).toEqual([])
  })

for (const [width, height] of [[390, 844], [1440, 900]])
  test(`${width} px: the week finished is as tall as a week that isn't, and leads to the pitch`, async ({ page, context }) => {
    const unexpected: string[] = []
    let answer = () => {}
    await backend(context, unexpected, { played: ALL, hold: new Promise(done => { answer = done }) })
    await page.setViewportSize({ width, height })
    await page.goto('/player/home')
    await expect(season(page)).toBeVisible({ timeout: 15_000 })
    await page.waitForTimeout(400)
    const before = await season(page).boundingBox()
    answer()
    await expect(card(page).getByRole('heading', { name: 'All 4 topics done' })).toBeVisible()
    await page.waitForTimeout(300)
    expect(await season(page).boundingBox()).toEqual(before)
    expect(await wrongs(page)).toEqual([])
    await card(page).scrollIntoViewIfNeeded()
    await page.screenshot({ path: test.info().outputPath(`finished-${width}.png`) })
    await card(page).getByRole('button', { name: 'Open the pitch' }).click()
    await expect(page).toHaveURL(/\/player\/development\/play-it-right$/)
    expect(unexpected).toEqual([])
  })

test('one main button: Play is it when nothing asks; with homework waiting the homework\'s is, and the card sits under it', async ({ page, context }) => {
  const unexpected: string[] = [], tasks: unknown[] = []
  await backend(context, unexpected, { tasks })
  await page.setViewportSize({ width: 390, height: 844 })
  const colour = (name: RegExp) => page.getByRole('button', { name }).evaluate(el => getComputedStyle(el).backgroundColor)
  await page.goto('/player/home')
  await expect(card(page).getByRole('button', { name: /^Play/ })).toBeVisible({ timeout: 15_000 })
  const main = await colour(/^Play: /)
  expect(main).toBe('rgb(255, 107, 53)')
  tasks.push(HOMEWORK)
  await page.goto('/player/home')
  await expect(card(page).getByRole('button', { name: /^Play/ })).toBeVisible({ timeout: 15_000 })
  expect(await card(page).getByRole('button').evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(main)
  const coach = page.locator('[data-from-coach]')
  expect(await coach.getByRole('button').last().evaluate(el => getComputedStyle(el).backgroundColor)).toBe(main)
  const [from, play] = [await coach.boundingBox(), await card(page).boundingBox()]
  expect(Math.round(play!.y - from!.y - from!.height)).toBe(24)
  await card(page).scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath('homework.png') })
  // Play starts it over Home, and × comes back to Home.
  await card(page).getByRole('button', { name: /^Play/ }).click()
  await expect(page).toHaveURL(/\/topic\/\w+\/play$/)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page).toHaveURL(/\/player\/home$/)
  expect(unexpected).toEqual([])
})
