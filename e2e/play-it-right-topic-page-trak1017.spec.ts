import { readFileSync } from 'node:fs'
import { test, expect, type BrowserContext, type Page } from '@playwright/test'

// TRAK-1017 (Play It Right, new look 6/15, index TRAK-1011): a topic's own page, in a real browser. All 63 topics at
// 360 px and 1,440 px, in English and Greek: nothing is cut or spills sideways, and the idea is said once. On a phone
// the art is over the words and the way back is to Play It Right; on a laptop the art is beside them and the way back is
// in the trail. A finished topic says Done; one this player may not see opens Play It Right. Production build, synthetic
// intercepted backend, footballers.
const PLAYER = '97100000-0000-4000-8000-000000001017'
interface Topic { id: string; name: string; idea: string; good: string[]; care?: string; rounds: { id: string; type: string; title?: string }[] }
const TOPICS = (JSON.parse(readFileSync('src/lib/library/curriculum.json', 'utf8')) as { topics: Topic[] }).topics
const topic = (id: string) => TOPICS.find(t => t.id === id)!
// TRAK-1006: the same topics' words in Greek.
const GREEK = (JSON.parse(readFileSync('src/lib/library/curriculum.el.json', 'utf8')) as { topics: Record<string, Pick<Topic, 'name' | 'idea' | 'good' | 'care'>> }).topics
const PLAY_IT_RIGHT = '/player/development/play-it-right'

interface Who { born?: string; position?: string; played?: string[]; language?: 'en' | 'el' }
async function backend(context: BrowserContext, unexpected: string[], { born = '2009-06-22', position = 'Goalkeeper', played = [], language = 'en' }: Who = {}) {
  const user = { id: PLAYER, email: 'player@pir1017.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(({ session, lang }) => {
    localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session))
    localStorage.setItem('trak.language', lang)
  }, { lang: language, session: { access_token: token, refresh_token: 'synthetic-pir1017-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user } })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Alisson Becker', language }],
    '/rest/v1/squad_players': [{ id: 'sq-1017', coach_user_id: 'coach-1017', age_group: 'U16', status: 'active', position, shirt_number: 1, player_reflections: [{ report_day: null }] }],
    '/rest/v1/player_details': { shirt_number: null, date_of_birth: born },
    '/rest/v1/play_it_right_played': played.map(moment_id => ({ moment_id })),
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Crescent Park', logo_url: null }],
    '/rest/v1/rpc/my_help_contacts': [{ contact_name: 'Eleni Markou', contact_phone: '+30 210 000 0001', helpline_name: 'Children’s Line', helpline_phone: '00001', emergency_phone: '112', ambulance_phone: '112' }],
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
    if (path in rows) return json(rows[path])
    if (path === '/rest/v1/user_seen_marks') return route.fulfill(req.method() === 'GET' ? { contentType: 'application/json', body: '[]' } : { status: 201, body: '' })
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

const at = (page: Page) => new URL(page.url()).pathname
const card = (page: Page, id: string) => page.getByRole('article', { name: topic(id).name, exact: true })
/** To another topic without loading the app again. */
const go = (page: Page, id: string) => page.evaluate(path => { history.pushState(null, '', path); dispatchEvent(new PopStateEvent('popstate')) }, `${PLAY_IT_RIGHT}/topic/${id}`)

/** What is wrong with the page as it is now, in words. */
const wrongs = (page: Page, idea: string) => page.evaluate(said => {
  const wrong: string[] = [], main = document.querySelector('article')!.closest('.arc')!
  if (document.documentElement.scrollWidth > innerWidth) wrong.push('scrolls sideways')
  for (const el of main.querySelectorAll('h2, p, li, li span, button, a')) {
    if (el.classList.contains('sr-only')) continue
    const r = el.getBoundingClientRect()
    if (r.left < 0 || r.right > innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') wrong.push(`${el.textContent} is cut`)
  }
  const words = (s: string) => s.toLowerCase().replace(/[^\p{L}' ]/gu, '').trim()
  if (words(document.querySelector('article')!.textContent!).split(words(said)).length !== 2) wrong.push('the idea is said twice')
  return wrong
}, idea)

for (const [size, width, height] of [['phone', 360, 640], ['laptop', 1440, 900]] as const) for (const language of ['en', 'el'] as const) {
  test(`${size}, ${language}: every topic has its page, with nothing cut`, async ({ page, context }) => {
    test.setTimeout(90_000)
    const unexpected: string[] = [], errors: string[] = [], wrong: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await backend(context, unexpected, { language })
    expect(TOPICS).toHaveLength(63)
    await page.goto(`${PLAY_IT_RIGHT}/topic/${TOPICS[0].id}`)
    for (const { id, ...english } of TOPICS) {
      const { name, idea, good, care } = language === 'en' ? english : GREEK[id]
      if (id !== TOPICS[0].id) await go(page, id)
      await expect(page.getByRole('article', { name, exact: true })).toBeVisible({ timeout: 15_000 })
      wrong.push(...(await wrongs(page, idea)).map(w => `${id}: ${w}`))
      const list = page.getByRole('region', { name: language === 'en' ? 'What good looks like' : 'Πώς μοιάζει το σωστό' }).getByRole('listitem')
      if (await list.count() !== good.length) wrong.push(`${id}: ${await list.count()} points, not ${good.length}`)
      if (care && !await page.getByText(care, { exact: true }).isVisible()) wrong.push(`${id}: no care line`)
    }
    expect(wrong).toEqual([])
    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}

test('a phone: the art is over the words, Play is on the first screen, and the way back is to Play It Right', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected)
  await page.goto(`${PLAY_IT_RIGHT}/topic/tec13`)
  const art = page.getByRole('img', { name: /^A player practising/ }), name = page.getByRole('heading', { name: topic('tec13').name, level: 2 })
  await expect(name).toBeVisible({ timeout: 15_000 })
  expect((await art.boundingBox())!.y + (await art.boundingBox())!.height).toBeLessThanOrEqual((await name.boundingBox())!.y)
  const play = (await page.getByRole('button', { name: 'Play', exact: true }).boundingBox())!, menu = (await page.locator('[data-floating-bar]').boundingBox())!
  expect(play.y + play.height).toBeLessThan(menu.y)
  await expect(page.getByRole('tab', { name: 'Objectives' })).toHaveCount(0)
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/trak1017-phone.png', fullPage: true })
  const back = page.getByRole('link', { name: 'Play It Right', exact: true })
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await back.click()
  await expect.poll(() => at(page)).toBe(PLAY_IT_RIGHT)
  expect(unexpected).toEqual([])
})

for (const [width, height, name] of [[1024, 768, 'small-laptop'], [1440, 900, 'laptop'], [2560, 1440, '27in']] as const) {
  test(`${name}: the art is beside the words, and the trail leads back`, async ({ page, context }) => {
    const unexpected: string[] = []
    await page.setViewportSize({ width, height })
    await backend(context, unexpected, { played: topic('tec05').rounds.map(r => r.id) })
    await page.goto(`${PLAY_IT_RIGHT}/topic/tec05`)
    const title = page.getByRole('heading', { name: 'First touch', level: 2 })
    await expect(title).toBeVisible({ timeout: 15_000 })
    const art = (await page.getByRole('img', { name: /^A player practising/ }).boundingBox())!, words = (await title.boundingBox())!, whole = (await card(page, 'tec05').boundingBox())!
    expect(art.x + art.width).toBeLessThan(words.x)
    expect(Math.abs(art.height - whole.height)).toBeLessThanOrEqual(2)
    await expect(card(page, 'tec05').getByText('Done', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Play again' })).toBeVisible()
    await page.waitForTimeout(400)
    await page.screenshot({ path: `test-results/trak1017-${name}.png` })
    const trail = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect(trail.getByRole('link', { name: 'Development' })).toHaveAttribute('href', '/player/development')
    await expect(trail.getByText('First touch')).toBeVisible()
    await trail.getByRole('link', { name: 'Play It Right' }).click()
    await expect.poll(() => at(page)).toBe(PLAY_IT_RIGHT)
    expect(unexpected).toEqual([])
  })
}

test('Ask for help: who to call comes straight after its card, and never Done', async ({ page, context }) => {
  const unexpected: string[] = []
  await page.setViewportSize({ width: 390, height: 844 })
  await backend(context, unexpected, { played: topic('att17').rounds.map(r => r.id) })
  await page.goto(`${PLAY_IT_RIGHT}/topic/att17`)
  await expect(card(page, 'att17')).toBeVisible({ timeout: 15_000 })
  const call = page.getByRole('region', { name: 'Who to call' })
  await expect(call.getByRole('link')).toHaveCount(3)
  expect((await call.boundingBox())!.y).toBeLessThan((await page.getByRole('region', { name: 'What good looks like' }).boundingBox())!.y)
  await expect(page.getByText('Done', { exact: true })).toHaveCount(0)
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'test-results/trak1017-ask-for-help.png', fullPage: true })
  expect(unexpected).toEqual([])
})

test('a topic above their age, or Goalkeeping for an outfield player, opens Play It Right', async ({ page, context }) => {
  const unexpected: string[] = [], born = `${new Date().getUTCFullYear() - 11}-01-01`
  await backend(context, unexpected, { born, position: 'Midfielder' })
  for (const path of ['tec11', 'tec11/play', 'tec13', 'tec13/play', 'tec99']) {
    await page.goto(`${PLAY_IT_RIGHT}/topic/${path}`)
    await expect.poll(() => at(page), { timeout: 15_000 }).toBe(PLAY_IT_RIGHT)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await page.goto(`${PLAY_IT_RIGHT}/topic/tec05`)
  await expect(card(page, 'tec05')).toBeVisible()
  expect(unexpected).toEqual([])
})
